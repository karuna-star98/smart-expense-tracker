import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { config } from "../config";
import { AppError } from "../utils";

export function notFound(_req: Request, _res: Response, next: NextFunction) {
  next(new AppError(404, "Route not found", "not_found"));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: "Validation failed", code: "validation", details: err.flatten() });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") return res.status(409).json({ error: "Already exists", code: "conflict" });
    if (err.code === "P2025") return res.status(404).json({ error: "Not found", code: "not_found" });
    if (err.code === "P2003") return res.status(400).json({ error: "Invalid reference", code: "bad_reference" });
  }
  const e = err as { type?: string; status?: number; code?: string; message?: string };
  if (e?.type === "entity.parse.failed") return res.status(400).json({ error: "Malformed JSON body", code: "bad_json" });
  if (e?.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "File too large", code: "file_too_large" });

  console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: config.isProd ? "Internal server error" : e?.message || "Internal server error", code: "internal" });
}
