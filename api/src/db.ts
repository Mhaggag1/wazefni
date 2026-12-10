// لازم يتعمل import قبل PrismaClient: env.ts بيحمّل .env وبيضمن إن DATABASE_URL موجود
import './env';
import { PrismaClient } from '@prisma/client';

// في التطوير، tsx watch يعيد تحميل الملفات — نمنع تكدس اتصالات Prisma
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'production' ? ['error'] : ['warn', 'error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
