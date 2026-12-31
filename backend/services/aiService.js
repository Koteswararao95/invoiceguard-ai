function extractJson(text) {
  if (!text) throw new Error('AI returned an empty response.');
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('AI response is not valid JSON.');
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch (error) {
    throw new Error('AI response contains malformed JSON.');
  }
}

function normalizeExtraction(raw) {
  const value = (key) => raw?.[key] === undefined ? null : raw[key];
  const number = (key) => {
    const rawValue = value(key);
    if (rawValue === null || rawValue === '' || typeof rawValue === 'boolean') return null;
    const parsed = Number(String(rawValue).replace(/[^0-9.-]/g, ''));
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  };
  const supplier = raw?.supplier || {};
  const invoice = raw?.invoice || {};
  const amounts = raw?.amounts || {};
  return {
    supplier: {
      name: valueField(supplier.name),
      address: valueField(supplier.address),
      taxId: valueField(supplier.taxId)
    },
    invoice: {
      number: valueField(invoice.number),
      date: valueField(invoice.date),
      dueDate: valueField(invoice.dueDate),
      purchaseOrderNumber: valueField(invoice.purchaseOrderNumber)
    },
    amounts: {
      subtotal: numberField(amounts.subtotal),
      tax: numberField(amounts.tax),
      additionalCharges: numberField(amounts.additionalCharges),
      discounts: numberField(amounts.discounts),
      total: numberField(amounts.total),
      currency: valueField(amounts.currency)?.toUpperCase() || null
    }
  };
}

function valueField(value) {
  if (value === undefined || value === null || value === '') return null;
  return String(value).trim();
}
function numberField(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

async function requestWithTimeout(url, options, timeoutMs = 45000) {
  const maxAttempts = 3;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      if (!response.ok) {
        const detail = await response.text();
        const error = new Error(`AI provider returned ${response.status}: ${detail.slice(0, 300)}`);
        error.status = response.status;
        if (![429, 500, 502, 503, 504].includes(response.status) || attempt === maxAttempts - 1) {
          throw error;
        }
        const retryAfter = Number(response.headers?.get('retry-after'));
        const delay = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 5000)
          : 1000 * (attempt + 1);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      return await response.json();
    } catch (error) {
      if (error.name === 'AbortError') throw new Error(`AI provider request timed out after ${Math.ceil(timeoutMs / 1000)} seconds.`);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('AI provider request failed after multiple attempts.');
}

function generateWithGemini(model, prompt, timeoutMs) {
  return requestWithTimeout(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      generationConfig: {
        responseMimeType: 'application/json',
        maxOutputTokens: 1024,
        thinkingConfig: { thinkingLevel: 'LOW' }
      },
      contents: [{ parts: [{ text: prompt }] }]
    })
  }, timeoutMs);
}

async function extractInvoiceText(text) {
  const configuredTimeout = Number(process.env.AI_TIMEOUT_MS);
  const timeoutMs = Number.isInteger(configuredTimeout) && configuredTimeout >= 10000 && configuredTimeout <= 180000
    ? configuredTimeout
    : 120000;
  const primaryModelTimeout = Math.min(timeoutMs, 45000);
  const fallbackModelTimeout = Math.min(timeoutMs, 30000);
  const prompt = `Extract invoice data from the following document text. Never invent missing values. Return only JSON with this exact shape:
{"supplier":{"name":null,"address":null,"taxId":null},"invoice":{"number":null,"date":null,"dueDate":null,"purchaseOrderNumber":null},"amounts":{"subtotal":null,"tax":null,"additionalCharges":null,"discounts":null,"total":null,"currency":null}}
Dates should be ISO YYYY-MM-DD. Currency should be a three-letter code. Amounts should be numbers. Use null for missing values.

Document text:
${text.slice(0, 30000)}`;

  let responseJson;
  if ((process.env.AI_PROVIDER || 'gemini').toLowerCase() === 'openai') {
    if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not configured.');
    responseJson = await requestWithTimeout('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: 'Return accurate structured invoice JSON. Do not invent values.' }, { role: 'user', content: prompt }]
      })
    }, timeoutMs);
    return normalizeExtraction(extractJson(responseJson.choices?.[0]?.message?.content));
  }

  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not configured.');
  const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.6-flash';
  try {
    responseJson = await generateWithGemini(model, prompt, primaryModelTimeout);
  } catch (error) {
    const timedOut = error.message.includes('request timed out');
    if ((![429, 503].includes(error.status) && !timedOut) || fallbackModel === model) throw error;
    console.warn(`Gemini model ${model} is unavailable; trying ${fallbackModel}.`);
    try {
      responseJson = await generateWithGemini(fallbackModel, prompt, fallbackModelTimeout);
    } catch (fallbackError) {
      throw new Error(`Gemini fallback model ${fallbackModel} failed: ${fallbackError.message}`);
    }
  }
  const content = responseJson.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('');
  return normalizeExtraction(extractJson(content));
}

module.exports = { extractJson, normalizeExtraction, extractInvoiceText, requestWithTimeout };

