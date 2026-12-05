import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { AppError, asyncHandler } from "../utils";

const r = Router();

r.get("/", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const limit = z.coerce.number().int().min(1).max(100).default(30).parse(req.query.limit);
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: limit, select: { id: true, type: true, title: true, message: true, read: true, createdAt: true } }),
    prisma.notification.count({ where: { userId, read: false } }),
  ]);
  res.json({ unread, items });
}));

r.post("/read-all", asyncHandler(async (req, res) => {
  const { count } = await prisma.notification.updateMany({ where: { userId: req.user!.id, read: false }, data: { read: true } });
  res.json({ updated: count });
}));

r.post("/:id/read", asyncHandler(async (req, res) => {
  const { count } = await prisma.notification.updateMany({ where: { id: req.params.id, userId: req.user!.id }, data: { read: true } });
  if (!count) throw new AppError(404, "Notification not found", "not_found");
  res.json({ ok: true });
}));

r.delete("/:id", asyncHandler(async (req, res) => {
  const { count } = await prisma.notification.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
  if (!count) throw new AppError(404, "Notification not found", "not_found");
  res.status(204).end();
}));

export default r;
