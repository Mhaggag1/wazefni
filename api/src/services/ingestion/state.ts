import { prisma } from '../../db';

/**
 * حالة السحب المجدول + القفل اللي بيمنع تشغيلين في نفس الوقت.
 *
 * ليه في الداتابيز مش في الذاكرة؟ لأن السحب المجدول بيشتغل في فنكشن منفصلة
 * (Netlify) وكل تشغيل بيبدأ من الصفر. عشان نقدر نقول "وصلنا لفين" و"محدش
 * تاني شغال دلوقتي" لازم الحالتين يكونوا محفوظين في مكان مشترك.
 */

const LEASE_KEY = 'ingest';
const STATE_ID = 'singleton';

export interface IngestCursor {
  /** ترتيب المصدر اللي وقفنا عنده في قائمة المصادر */
  source: number;
  /** عدد الوظائف اللي خلّصناها من المصدر ده في الدورة الحالية */
  job: number;
  /** بداية الدورة الحالية (بترجع null لما الدورة تخلص) */
  cycleStartedAt: Date | null;
}

/**
 * بيحاول ياخد القفل. بيرجع true لو معانا، false لو حد تاني شغال.
 *
 * الخطوتين (تحديث القفل المنتهي، وبعده الإنشاء لو مش موجود) مقصودين بالترتيب
 * ده: التحديث شرطه إن القفل منتهي، فاللي بياخده واحد بس حتى لو اتنين وصلوا
 * في نفس اللحظة — والتاني بياخد unique violation على الإنشاء ويرجع false.
 */
export async function acquireIngestLease(holder: string, minutes: number): Promise<boolean> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + minutes * 60_000);

  const taken = await prisma.ingestLease.updateMany({
    where: { key: LEASE_KEY, expiresAt: { lt: now } },
    data: { holder, acquiredAt: now, expiresAt },
  });
  if (taken.count === 1) return true;

  const existing = await prisma.ingestLease.findUnique({ where: { key: LEASE_KEY } });
  if (existing) return false;

  try {
    await prisma.ingestLease.create({
      data: { key: LEASE_KEY, holder, acquiredAt: now, expiresAt },
    });
    return true;
  } catch {
    // حد تاني سبقنا في نفس اللحظة
    return false;
  }
}

/** بيسيب القفل — بس لو إحنا اللي ماسكينه */
export async function releaseIngestLease(holder: string): Promise<void> {
  await prisma.ingestLease.deleteMany({ where: { key: LEASE_KEY, holder } });
}

export async function readIngestCursor(): Promise<IngestCursor> {
  const row = await prisma.ingestState.findUnique({ where: { id: STATE_ID } });
  if (row) {
    return { source: row.cursorSource, job: row.cursorJob, cycleStartedAt: row.cycleStartedAt };
  }

  try {
    await prisma.ingestState.create({ data: { id: STATE_ID } });
  } catch {
    // اتعملت في نفس اللحظة — مش مشكلة، هنقراها في التشغيل اللي بعده
  }
  return { source: 0, job: 0, cycleStartedAt: null };
}

export async function writeIngestCursor(cursor: IngestCursor): Promise<void> {
  const data = {
    cursorSource: cursor.source,
    cursorJob: cursor.job,
    cycleStartedAt: cursor.cycleStartedAt,
    lastRunAt: new Date(),
  };

  await prisma.ingestState.upsert({
    where: { id: STATE_ID },
    update: data,
    create: { id: STATE_ID, ...data },
  });
}
