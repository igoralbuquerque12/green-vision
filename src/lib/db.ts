import "server-only";
import { PrismaClient } from "@prisma/client";

// Uma única conexão reaproveitada (evita abrir várias em desenvolvimento).
const globalParaPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalParaPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalParaPrisma.prisma = prisma;
