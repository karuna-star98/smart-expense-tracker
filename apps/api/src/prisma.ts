import { PrismaClient } from "@prisma/client";

// Single shared client (avoids exhausting connections with many `new PrismaClient()`).
export const prisma = new PrismaClient();
