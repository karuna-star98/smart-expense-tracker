import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { prisma } from "../prisma";
import { AppError, asyncHandler, round2 } from "../utils";
import { detectDelimiter, detectMapping, normalizeRows, parseCsv, type CsvMapping } from "../lib/csv";
import { currencyCode, getRates } from "../lib/currency";
import { getOcrProvider, parseReceiptLines } from "../lib/receipt";
import { Categorizer } from "../services/categorizer";
import { assertAccount, fingerprint, getUserBase, toBase } from "../services/transactions";
import { evaluateBudgetsForUser } from "../services/alerts";

const r = Router();

const csvUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
const imgUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, /^(image\/(png|jpe?g|webp|heic)|application\/pdf)$/.test(file.mimetype)),
});

const MAX_ROWS = 5000;

function readCsv(file: Express.Multer.File | undefined) {
  if (!file) throw new AppError(400, "Upload a CSV file in the `file` field", "no_file");
  const text = file.buffer.toString("utf8");
  const delimiter = detectDelimiter(text);
  const rows = parseCsv(text, delimiter);
  if (rows.length < 2) throw new AppError(400, "CSV needs a header row and at least one data row", "empty_csv");
  if (rows.length - 1 > MAX_ROWS) throw new AppError(400, `Too many rows (max ${MAX_ROWS} per import)`, "too_many_rows");
  const headers = rows[0].map((h) => h.trim());
  return { headers, rows: rows.slice(1), delimiter };
}

const mappingSchema = z.object({
  date: z.string().min(1),
  description: z.string().optional(),
  amount: z.string().optional(),
  debit: z.string().optional(),
  credit: z.string().optional(),
  type: z.string().optional(),
  currency: z.string().optional(),
  category: z.string().optional(),
});
const optionsSchema = z.object({
  dateFormat: z.enum(["auto", "DMY", "MDY", "YMD"]).default("auto"),
  signConvention: z.enum(["auto", "negativeIsExpense", "positiveIsExpense"]).default("auto"),
  accountId: z.string().optional(),
  currency: z.string().length(3).transform(currencyCode).optional(),
});

/** Step 1: inspect headers, auto-detect the column mapping and preview the first rows. */
r.post("/csv/preview", csvUpload.single("file"), asyncHandler(async (req, res) => {
  const { headers, rows, delimiter } = readCsv(req.file);
  const base = await getUserBase(req.user!.id);
  const suggested = detectMapping(headers);
  let preview = null;
  if (suggested.date && (suggested.amount || suggested.debit || suggested.credit)) {
    try {
      const n = normalizeRows(headers, rows, suggested as CsvMapping, { defaultCurrency: base });
      preview = {
        assumedAllExpenses: n.assumedAllExpenses,
        validRows: n.records.length,
        invalidRows: n.errors.length,
        sample: n.records.slice(0, 5).map((x) => ({ ...x, date: x.date.toISOString() })),
      };
    } catch { /* mapping incomplete: UI will ask the user */ }
  }
  res.json({ headers, delimiter, totalRows: rows.length, sampleRows: rows.slice(0, 5), suggestedMapping: suggested, preview });
}));

/** Step 2: import with the (confirmed) mapping. With no mapping supplied the columns are auto-detected. */
r.post("/csv", csvUpload.single("file"), asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const { headers, rows } = readCsv(req.file);
  const opts = optionsSchema.parse(req.body);
  let mapping: CsvMapping;
  if (req.body.mapping) {
    let parsed: unknown;
    try { parsed = typeof req.body.mapping === "string" ? JSON.parse(req.body.mapping) : req.body.mapping; } catch { throw new AppError(400, "mapping must be valid JSON", "bad_mapping"); }
    mapping = mappingSchema.parse(parsed);
  } else {
    const d = detectMapping(headers);
    if (!d.date || !(d.amount || d.debit || d.credit)) throw new AppError(400, "Could not detect date/amount columns. Provide a `mapping`.", "bad_mapping", { headers });
    mapping = d as CsvMapping;
  }
  for (const v of Object.values(mapping)) if (v && !headers.includes(v)) throw new AppError(400, `Column "${v}" not found in file`, "bad_mapping", { headers });
  await assertAccount(userId, opts.accountId);

  const [base, rates, categorizer] = await Promise.all([getUserBase(userId), getRates(), Categorizer.forUser(userId)]);
  const defaultCurrency = opts.currency ?? base;
  let norm;
  try { norm = normalizeRows(headers, rows, mapping, { dateFormat: opts.dateFormat, signConvention: opts.signConvention, defaultCurrency }); }
  catch (e) { throw new AppError(400, (e as Error).message, "bad_mapping"); }

  const seen = new Map<string, number>();
  const failed = [...norm.errors];
  let autoCount = 0;
  const data = [];
  for (const rec of norm.records) {
    try {
      const { amountBase, fxRate } = toBase(rec.amount, rec.currency, base, rates);
      const type = rec.amount < 0 ? "EXPENSE" : "INCOME";
      let cat = rec.category ? categorizer.byName(rec.category, type) : null;
      let auto = false;
      if (!cat) {
        const s = categorizer.suggest(rec.description, type);
        if (s) { cat = { id: s.categoryId, name: s.categoryName, type: s.type }; auto = true; }
      }
      if (auto) autoCount++;
      const key = [rec.date.toISOString().slice(0, 10), rec.amount.toFixed(2), rec.currency, rec.description.toLowerCase().replace(/\s+/g, " ")].join("|");
      const occurrence = (seen.get(key) ?? 0) + 1;
      seen.set(key, occurrence);
      data.push({
        userId,
        amount: round2(rec.amount),
        currency: rec.currency,
        amountBase,
        fxRate,
        description: rec.description || null,
        categoryId: cat?.id ?? null,
        accountId: opts.accountId ?? null,
        date: rec.date,
        source: "csv",
        autoCategorized: auto,
        fingerprint: fingerprint([userId, "csv", key, occurrence]),
      });
    } catch (e) {
      failed.push({ row: rec.row, reason: (e as Error).message });
    }
  }

  let imported = 0;
  for (let i = 0; i < data.length; i += 500) {
    const res2 = await prisma.transaction.createMany({ data: data.slice(i, i + 500), skipDuplicates: true });
    imported += res2.count;
  }
  if (imported) evaluateBudgetsForUser(userId).catch(() => undefined);
  res.status(201).json({
    total: rows.length,
    imported,
    duplicates: data.length - imported,
    failed: failed.length,
    errors: failed.slice(0, 50),
    autoCategorized: autoCount,
    assumedAllExpenses: norm.assumedAllExpenses,
  });
}));

/** Receipt OCR (provider is pluggable; default is a mock) -> raw lines + parsed totals. */
r.post("/ocr", imgUpload.single("image"), asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError(400, "Upload a receipt image (png/jpg/webp/pdf) in the `image` field", "no_file");
  const lines = await getOcrProvider().extract({ buffer: req.file.buffer, mimetype: req.file.mimetype, originalname: req.file.originalname });
  const parsed = parseReceiptLines(lines);
  const categorizer = await Categorizer.forUser(req.user!.id);
  const suggestion = categorizer.suggest(parsed.merchant, "EXPENSE");
  res.json({ lines, parsed: { ...parsed, categoryId: suggestion?.categoryId ?? null } });
}));

export default r;
