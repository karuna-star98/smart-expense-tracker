import { suggestCategory } from "../categorize";

/** Pluggable OCR provider. Swap MockOcrProvider for Tesseract / Google Vision / AWS Textract. */
export interface OcrProvider {
  extract(file: { buffer: Buffer; mimetype: string; originalname: string }): Promise<string[]>;
}

export class MockOcrProvider implements OcrProvider {
  async extract(): Promise<string[]> {
    // stub: pretend OCR found these lines
    return ["Café Latte - 180.00 INR", "GST - 9.00 INR", "Total - 189.00 INR"];
  }
}

export function getOcrProvider(): OcrProvider {
  return new MockOcrProvider();
}

export interface ParsedReceipt {
  merchant: string | null;
  items: Array<{ name: string; amount: number }>;
  tax: number;
  total: number;
  currency: string | null;
  suggestedCategory: string | null;
}

const LINE = /^(.*?)\s*[-–:]\s*(-?[\d.,]+)\s*([A-Za-z]{3})?\s*$/;

export function parseReceiptLines(lines: string[]): ParsedReceipt {
  const items: ParsedReceipt["items"] = [];
  let tax = 0;
  let total: number | null = null;
  let currency: string | null = null;
  for (const raw of lines) {
    const m = raw.match(LINE);
    if (!m) continue;
    const label = m[1].trim();
    const value = parseFloat(m[2].replace(/,/g, ""));
    if (!Number.isFinite(value)) continue;
    if (m[3]) currency = m[3].toUpperCase();
    if (/^(grand\s*)?total|amount due|net payable/i.test(label)) total = value;
    else if (/gst|vat|tax|cgst|sgst/i.test(label)) tax += value;
    else items.push({ name: label, amount: value });
  }
  const computed = items.reduce((a, i) => a + i.amount, 0) + tax;
  const merchant = items[0]?.name ?? null;
  return {
    merchant,
    items,
    tax,
    total: total ?? Math.round(computed * 100) / 100,
    currency,
    suggestedCategory: merchant ? suggestCategory(merchant) : null,
  };
}
