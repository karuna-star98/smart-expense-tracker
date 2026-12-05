import { z } from "zod";

const bool = z
  .string()
  .optional()
  .transform((v) => (v === undefined ? undefined : ["1", "true", "yes"].includes(v.toLowerCase())));

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(3001),
  DATABASE_URL: z.string().default("postgresql://postgres:postgres@localhost:5432/expenses"),
  JWT_SECRET: z.string().optional(),
  JWT_EXPIRES_IN: z.string().default("7d"),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  FX_PROVIDER: z.enum(["static", "live"]).default("static"),
  RUN_WORKER: bool,
  CRON_SCHEDULE: z.string().default("0 6 * * *"),
  OCR_PROVIDER: z.enum(["mock"]).default("mock"),
  RATE_LIMIT_MAX: z.coerce.number().default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().default(20),
});

const env = schema.parse(process.env);

const DEV_SECRET = "dev-secret-change-me-please-0123456789";
if (env.NODE_ENV === "production" && (!env.JWT_SECRET || env.JWT_SECRET.length < 24)) {
  throw new Error("JWT_SECRET must be set (>= 24 chars) in production");
}

export const config = {
  env: env.NODE_ENV,
  isProd: env.NODE_ENV === "production",
  isTest: env.NODE_ENV === "test",
  port: env.PORT,
  databaseUrl: env.DATABASE_URL,
  jwtSecret: env.JWT_SECRET || DEV_SECRET,
  jwtExpiresIn: env.JWT_EXPIRES_IN,
  corsOrigins: env.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
  fxProvider: env.FX_PROVIDER,
  runWorker: env.RUN_WORKER ?? env.NODE_ENV === "development",
  cronSchedule: env.CRON_SCHEDULE,
  ocrProvider: env.OCR_PROVIDER,
  rateLimitMax: env.RATE_LIMIT_MAX,
  authRateLimitMax: env.AUTH_RATE_LIMIT_MAX,
};
