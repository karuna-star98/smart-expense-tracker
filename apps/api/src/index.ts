import app from "./server";
import { config } from "./config";
import { prisma } from "./prisma";
import { startWorker } from "./worker";

const server = app.listen(config.port, () => {
  console.log(`API listening on :${config.port} (${config.env})`);
});

const stopWorker = config.runWorker ? startWorker() : () => undefined;

async function shutdown(signal: string) {
  console.log(`${signal} received, shutting down`);
  stopWorker();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
