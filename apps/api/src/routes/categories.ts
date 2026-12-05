import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { AppError, asyncHandler } from "../utils";

const r = Router();

const schema = z.object({
  name: z.string().trim().min(1).max(50),
  type: z.enum(["EXPENSE", "INCOME"]),
  icon: z.string().max(8).optional().nullable(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #E4572E").optional().nullable(),
});

r.get("/", asyncHandler(async (req, res) => {
  const type = z.enum(["EXPENSE", "INCOME"]).optional().parse(req.query.type);
  const items = await prisma.category.findMany({
    where: { userId: req.user!.id, ...(type ? { type } : {}) },
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });
  res.json(items);
}));

r.post("/", asyncHandler(async (req, res) => {
  const body = schema.parse(req.body);
  const cat = await prisma.category.create({ data: { ...body, userId: req.user!.id } });
  res.status(201).json(cat);
}));

r.patch("/:id", asyncHandler(async (req, res) => {
  const body = schema.partial().parse(req.body);
  const { count } = await prisma.category.updateMany({ where: { id: req.params.id, userId: req.user!.id }, data: body });
  if (!count) throw new AppError(404, "Category not found", "not_found");
  res.json(await prisma.category.findUnique({ where: { id: req.params.id } }));
}));

r.delete("/:id", asyncHandler(async (req, res) => {
  const { count } = await prisma.category.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
  if (!count) throw new AppError(404, "Category not found", "not_found");
  res.status(204).end();
}));

export default r;
