import type { NextFunction, Request, RequestHandler, Response } from "express";

export class AppError extends Error {
  constructor(public status: number, message: string, public code?: string, public details?: unknown) {
    super(message);
  }
}

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const num = (d: unknown) => (d === null || d === undefined ? 0 : Number(d));

export const startOfUTCDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
export const addDaysUTC = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
