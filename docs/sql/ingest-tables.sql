-- جداول حالة السحب المطلوبة للـ ingest — إضافية بالكامل.
--
-- مولّدة بـ: npx prisma migrate diff --from-url <Neon> \
--            --to-schema-datamodel prisma/schema.postgres.prisma --script
-- وبعدين اتشال منها كل حاجة بتلمس جداول موجودة (شوف docs/INGEST-OPERATIONS.md).
--
-- آمنة تتشغّل على داتابيز فيها بيانات: ٣ CREATE TABLE + ١ CREATE INDEX،
-- مفيش DROP ولا ALTER على أي جدول موجود.
-- CreateTable
CREATE TABLE "IngestState" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "cursorSource" INTEGER NOT NULL DEFAULT 0,
    "cursorJob" INTEGER NOT NULL DEFAULT 0,
    "cycleStartedAt" TIMESTAMP(3),
    "lastRunAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IngestState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IngestLease" (
    "key" TEXT NOT NULL,
    "holder" TEXT NOT NULL,
    "acquiredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IngestLease_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "IngestRun" (
    "id" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "ok" BOOLEAN NOT NULL DEFAULT false,
    "created" INTEGER NOT NULL DEFAULT 0,
    "updated" INTEGER NOT NULL DEFAULT 0,
    "duplicates" INTEGER NOT NULL DEFAULT 0,
    "errors" INTEGER NOT NULL DEFAULT 0,
    "detail" TEXT,
    "error" TEXT,
    "trigger" TEXT NOT NULL DEFAULT 'cron',

    CONSTRAINT "IngestRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IngestRun_startedAt_idx" ON "IngestRun"("startedAt");
