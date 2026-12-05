import cron from "node-cron";
import { config } from "./config";
import { prisma } from "./prisma";
import { evaluateAllBudgets, runDueRecurring } from "./services/recurring";

/**
 * Background jobs:
 *  - hourly: post due recurring transactions (also back-fills anything missed while offline)
 *  - CRON_SCHEDULE (default daily 06:00): evaluate every budget and create threshold notifications
 */
export function startWorker() {
  const recurring = async () => {
    try {
      const r = await runDueRecurring();
      if (r.posted) console.log(`[worker] posted ${r.posted} recurring transaction(s) from ${r.rules} rule(s)`);
    } catch (e) { console.error("[worker] recurring failed", e); }
  };
  const budgets = async () => {
    try {
      const n = await evaluateAllBudgets();
      if (n) console.log(`[worker] created ${n} budget notification(s)`);
    } catch (e) { console.error("[worker] budget evaluation failed", e); }
  };
  const tasks = [cron.schedule("0 * * * *", recurring), cron.schedule(config.cronSchedule, budgets)];
  void recurring();
  void budgets();
  console.log(`[worker] started (recurring hourly, budgets "${config.cronSchedule}")`);
  return () => tasks.forEach((t) => t.stop());
}

if (require.main === module) {
  const stop = startWorker();
  const shutdown = async () => { stop(); await prisma.$disconnect(); process.exit(0); };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
