const { extractJson, normalizeExtraction } = require('../services/aiService');

test('parses valid JSON extraction', () => {
  const data = extractJson('```json\n{"supplier":{"name":"Acme"},"amounts":{"total":120}}\n```');
  expect(data.supplier.name).toBe('Acme');
});

test('maps missing fields to null', () => {
  const data = normalizeExtraction({ supplier: {}, invoice: {}, amounts: {} });
  expect(data.supplier.name).toBeNull();
  expect(data.invoice.number).toBeNull();
  expect(data.amounts.total).toBeNull();
});

test('rejects malformed AI response', () => {
  expect(() => extractJson('{not valid')).toThrow('AI response is not valid JSON');
});

test('uses low Gemini thinking for invoice extraction', async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;
  const previousProvider = process.env.AI_PROVIDER;
  const previousFetch = global.fetch;
  let requestBody;
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'gemini-3.8-flash';
  process.env.AI_PROVIDER = 'gemini';
  global.fetch = async (url, options) => {
    requestBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                supplier: {},
                invoice: {},
                amounts: {}
              })
            }]
          }
        }]
      })
    };
  };

  try {
    await require('../services/aiService').extractInvoiceText('Invoice text');
    expect(requestBody.generationConfig.thinkingConfig.thinkingLevel).toBe('LOW');
    expect(requestBody.generationConfig.maxOutputTokens).toBe(1024);
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
    if (previousProvider === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previousProvider;
  }
});

test('retries a transient provider 503', async () => {
  const { requestWithTimeout } = require('../services/aiService');
  const previousFetch = global.fetch;
  let attempts = 0;
  global.fetch = async () => {
    attempts += 1;
    if (attempts === 1) {
      return {
        ok: false,
        status: 503,
        headers: { get: () => null },
        text: async () => 'temporarily unavailable'
      };
    }
    return { ok: true, json: async () => ({ ok: true }) };
  };
  try {
    await expect(requestWithTimeout('https://example.test', {}, 5000)).resolves.toEqual({ ok: true });
    expect(attempts).toBe(2);
  } finally {
    global.fetch = previousFetch;
  }
});

test('uses fallback Gemini model after primary model overload', async () => {
  const { extractInvoiceText } = require('../services/aiService');
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;
  const previousFallback = process.env.GEMINI_FALLBACK_MODEL;
  const previousProvider = process.env.AI_PROVIDER;
  const previousFetch = global.fetch;
  const counts = { primary: 0, fallback: 0 };
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'gemini-primary-test';
  process.env.GEMINI_FALLBACK_MODEL = 'gemini-fallback-test';
  process.env.AI_PROVIDER = 'gemini';
  global.fetch = async (url) => {
    if (url.includes('/models/gemini-primary-test:')) {
      counts.primary += 1;
      return {
        ok: false,
        status: 503,
        headers: { get: () => null },
        text: async () => 'temporarily unavailable'
      };
    }
    counts.fallback += 1;
    return {
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({ supplier: {}, invoice: {}, amounts: {} })
            }]
          }
        }]
      })
    };
  };
  try {
    await extractInvoiceText('Invoice text');
    expect(counts).toEqual({ primary: 3, fallback: 1 });
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
    if (previousFallback === undefined) delete process.env.GEMINI_FALLBACK_MODEL;
    else process.env.GEMINI_FALLBACK_MODEL = previousFallback;
    if (previousProvider === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previousProvider;
  }
});

test('uses fallback Gemini model after primary model timeout', async () => {
  const { extractInvoiceText } = require('../services/aiService');
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;
  const previousFallback = process.env.GEMINI_FALLBACK_MODEL;
  const previousProvider = process.env.AI_PROVIDER;
  const previousFetch = global.fetch;
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'gemini-primary-test';
  process.env.GEMINI_FALLBACK_MODEL = 'gemini-fallback-test';
  process.env.AI_PROVIDER = 'gemini';
  global.fetch = async (url) => {
    if (url.includes('/models/gemini-primary-test:')) {
      const error = new Error('simulated timeout');
      error.name = 'AbortError';
      throw error;
    }
    return {
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({ supplier: {}, invoice: {}, amounts: {} })
            }]
          }
        }]
      })
    };
  };
  try {
    await expect(extractInvoiceText('Invoice text')).resolves.toHaveProperty('supplier');
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
    if (previousFallback === undefined) delete process.env.GEMINI_FALLBACK_MODEL;
    else process.env.GEMINI_FALLBACK_MODEL = previousFallback;
    if (previousProvider === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previousProvider;
  }
});
