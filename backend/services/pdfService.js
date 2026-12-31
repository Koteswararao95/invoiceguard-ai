const fs = require('fs');
const pdfParse = require('pdf-parse');
const { execFile } = require('child_process');
const path = require('path');
const os = require('os');
const { createWorker } = require('tesseract.js');

async function extractText(filePath) {
  const data = await pdfParse(fs.readFileSync(filePath));
  return (data.text || '').trim();
}

async function ocrPdf(filePath) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceguard-'));
  try {
    await new Promise((resolve, reject) => {
      execFile('pdftoppm', ['-jpeg', '-r', '150', filePath, path.join(tempDir, 'page')], (error) => {
        if (error) reject(new Error('OCR conversion failed. Install Poppler/pdftoppm and ensure it is in PATH.'));
        else resolve();
      });
    });
    const worker = await createWorker('eng');
    let text = '';
    const images = fs.readdirSync(tempDir).filter((name) => /\.(jpg|jpeg|png)$/i.test(name)).sort();
    for (const image of images) {
      const result = await worker.recognize(path.join(tempDir, image));
      text += `\n${result.data.text}`;
    }
    await worker.terminate();
    fs.rmSync(tempDir, { recursive: true, force: true });
    if (!text.trim()) throw new Error('OCR produced no readable text.');
    return text.trim();
  } catch (error) {
    fs.rmSync(tempDir, { recursive: true, force: true });
    throw error;
  }
}

async function extractPdf(filePath) {
  let text;
  try {
    text = await extractText(filePath);
  } catch (error) {
    throw new Error(`PDF text extraction failed: ${error.message}`);
  }
  if (text.length < 100) {
    try {
      text = await ocrPdf(filePath);
      return { text, method: 'ocr' };
    } catch (error) {
      return { text: '', method: 'failed', error: error.message };
    }
  }
  return { text, method: 'text' };
}

module.exports = { extractText, ocrPdf, extractPdf };
