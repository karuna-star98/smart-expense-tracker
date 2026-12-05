import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { rateLimit } from "express-rate-limit";
import { randomUUID } from "crypto";
import { config } from "./config";
import { prisma } from "./prisma";
import { buildRoutes } from "./routes";
import { errorHandler, notFound } from "./middleware/error";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use((req, res, next) => {
  const id = (req.headers["x-request-id"] as string) || randomUUID();
  res.setHeader("X-Request-Id", id);
  next();
});
app.use(helmet());
app.use(
  cors({
    origin(origin, cb) {
      if (!origin || config.corsOrigins.includes(origin)) return cb(null, true);
      cb(new Error("Origin not allowed by CORS"));
    },
    credentials: false,
  }),
);
if (!config.isTest) app.use(morgan(config.isProd ? "combined" : "dev"));
app.use(express.json({ limit: "1mb" }));

const limiter = (max: number) =>
  rateLimit({ windowMs: 15 * 60 * 1000, limit: max, standardHeaders: "draft-7", legacyHeaders: false, skip: () => config.isTest, message: { error: "Too many requests, slow down", code: "rate_limited" } });
app.use(limiter(config.rateLimitMax));

app.get("/health", (_req, res) => res.json({ ok: true, uptime: Math.round(process.uptime()) }));
app.get("/health/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, db: "up" });
  } catch {
    res.status(503).json({ ok: false, db: "down" });
  }
});

app.use(buildRoutes(limiter(config.authRateLimitMax)));
app.use(notFound);
app.use(errorHandler);

export default app;
