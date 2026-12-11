import type { Canvas, SKRSContext2D } from '@napi-rs/canvas';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * صورة المشاركة لكل وظيفة (Open Graph).
 *
 * بتترسم وقت الطلب مش وقت البيلد: البيلد بيعمل HTML ثابت لآلاف الصفحات،
 * وتوليد صورة PNG لكل واحدة فيهم بيطوّل البيلد ويكلّف تخزين، وأي وظيفة جديدة
 * تنزل بعد آخر نشر بتفضل من غير صورة لحد النشر اللي بعده. الرسم وقت الطلب
 * بياخد ~20ms، وبيتكاش في الذاكرة، والكارد بيبقى محدّث على طول.
 *
 * لو مكتبة الرسم مش متاحة على السيرفر، بترجّع null والراوت بيرجع لصورة الموقع
 * الافتراضية بدل ما المشاركة تتكسر.
 */

export interface OgJob {
  slug: string;
  title: string;
  city: string | null;
  country: string | null;
  isRemote: boolean;
  employmentType: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  salaryPeriod: string | null;
  companyName: string;
}

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** خط عربي + خط لاتيني: عناوين الوظايف في السوق مختلطة، والخط العربي لوحده
 *  مفيهوش حروف لاتينية، فبنسجّل الاتنين ونستخدم الاتنين في نفس الـ font stack. */
const FONT_FILES: Array<[file: string, family: string]> = [
  ['NotoSansArabic-Bold.ttf', 'WazefniArabicBold'],
  ['NotoSansArabic-Regular.ttf', 'WazefniArabicRegular'],
  ['NotoSans-Bold.ttf', 'WazefniLatinBold'],
  ['NotoSans-Regular.ttf', 'WazefniLatinRegular'],
];

const FONT_BOLD = 'WazefniArabicBold, WazefniLatinBold';
const FONT_REGULAR = 'WazefniArabicRegular, WazefniLatinRegular';

/** لون الهوية، نفس توكنز الموقع */
const COLORS = {
  bg: '#ffffff',
  ink: '#001e00',
  ink2: '#21321f',
  muted: '#5e6d55',
  faint: '#8a9a8a',
  brand: '#14a800',
  brandSoft: '#e9f5e4',
  line: '#e4ebe4',
};

const EMPLOYMENT_LABELS: Record<string, string> = {
  'full-time': 'دوام كامل',
  'part-time': 'دوام جزئي',
  contract: 'عقد',
  internship: 'تدريب',
  freelance: 'عمل حر',
  temporary: 'مؤقت',
};

const CURRENCY_LABELS: Record<string, string> = {
  EGP: 'ج.م',
  SAR: 'ر.س',
  AED: 'د.إ',
  USD: '$',
  EUR: '€',
  GBP: '£',
  KWD: 'د.ك',
  QAR: 'ر.ق',
  BHD: 'د.ب',
  OMR: 'ر.ع',
  JOD: 'د.أ',
};

type CanvasModule = typeof import('@napi-rs/canvas');

let canvasModule: CanvasModule | null | undefined;
let fontsRegistered = false;

/** مسارات محتملة لمجلد الخطوط، حسب من وين السيرفر بيتشغّل. */
function fontDirs(): string[] {
  const candidates = [
    process.env.OG_FONT_DIR,
    join(__dirname, '..', '..', 'assets', 'fonts'), // dist/src/services → api/assets/fonts
    join(__dirname, '..', '..', '..', 'assets', 'fonts'),
    join(process.cwd(), 'assets', 'fonts'),
    join(process.cwd(), 'api', 'assets', 'fonts'),
  ];
  return candidates.filter((dir): dir is string => !!dir);
}

async function loadCanvas(): Promise<CanvasModule | null> {
  if (canvasModule !== undefined) return canvasModule;
  try {
    canvasModule = await import('@napi-rs/canvas');
  } catch (error) {
    console.warn('[og] مكتبة رسم الصور مش متاحة:', (error as Error).message);
    canvasModule = null;
  }
  return canvasModule;
}

function registerFonts(canvas: CanvasModule): void {
  if (fontsRegistered) return;
  fontsRegistered = true;

  const dir = fontDirs().find((candidate) => existsSync(join(candidate, FONT_FILES[0][0])));
  if (!dir) {
    console.warn('[og] مجلد الخطوط مش موجود، الصور هتطلع بخط النظام');
    return;
  }

  for (const [file, family] of FONT_FILES) {
    const path = join(dir, file);
    if (existsSync(path)) canvas.GlobalFonts.registerFromPath(path, family);
  }
}

function digits(value: number): string {
  return new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(value);
}

/**
 * المرتب بصيغة "من كذا إلى كذا" مش "كذا - كذا": الشرطة بين رقمين في نص عربي
 * بتتقلب بصريًا (bidi)، فالنطاق بيطلع مقريء بالمقلوب. الصيغة دي مفهومة على طول.
 */
function salaryLabel(job: OgJob): string | null {
  if (!job.salaryMin && !job.salaryMax) return null;
  const symbol = CURRENCY_LABELS[(job.currency ?? 'EGP').toUpperCase()] ?? job.currency ?? '';
  const min = job.salaryMin ? digits(job.salaryMin) : null;
  const max = job.salaryMax ? digits(job.salaryMax) : null;
  const period = job.salaryPeriod === 'year' ? 'سنويًا' : job.salaryPeriod === 'month' ? 'شهريًا' : '';
  const range = min && max ? `من ${min} إلى ${max}` : (min ?? max)!;
  return `${range} ${symbol} ${period}`.replace(/\s+/g, ' ').trim();
}

function metaLine(job: OgJob): string {
  const parts: string[] = [];
  const place = job.isRemote ? 'عن بُعد' : (job.city ?? job.country ?? null);
  if (place) parts.push(place);
  const employment = EMPLOYMENT_LABELS[job.employmentType ?? ''];
  if (employment) parts.push(employment);
  const salary = salaryLabel(job);
  if (salary) parts.push(salary);
  return parts.join(' · ');
}

/** نسبة الحروف العربية، بتحدد اتجاه النص (مشكلة العلامات في نص لاتيني داخل فقرة عربية). */
function arabicRatio(text: string): number {
  const letters = [...text].filter((char) => /\p{L}/u.test(char));
  if (!letters.length) return 0;
  const arabic = letters.filter((char) => /[\u0600-\u06FF]/.test(char)).length;
  return arabic / letters.length;
}

function applyFont(ctx: SKRSContext2D, weight: 'bold' | 'regular', size: number, text: string): void {
  const family = weight === 'bold' ? FONT_BOLD : FONT_REGULAR;
  ctx.font = `${weight === 'bold' ? 700 : 400} ${size}px ${family}`;
  ctx.direction = arabicRatio(text) >= 0.3 ? 'rtl' : 'ltr';
  ctx.textAlign = 'right';
}

interface Wrapped {
  lines: string[];
  truncated: boolean;
}

function wrap(ctx: SKRSContext2D, text: string, maxWidth: number, maxLines: number): Wrapped {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let index = 0;

  while (index < words.length && lines.length < maxLines) {
    let line = words[index];
    index += 1;
    while (index < words.length) {
      const candidate = `${line} ${words[index]}`;
      if (ctx.measureText(candidate).width > maxWidth) break;
      line = candidate;
      index += 1;
    }
    lines.push(line);
  }

  let truncated = index < words.length;
  if (truncated && lines.length) {
    let last = lines[lines.length - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) {
      const parts = last.split(' ');
      parts.pop();
      last = parts.join(' ');
    }
    lines[lines.length - 1] = last ? `${last}…` : '…';
    truncated = true;
  }

  return { lines, truncated };
}

function drawRoundedRect(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

const TITLE_SIZES = [68, 62, 56, 50, 46, 42];
/** المسافة بين آخر سطر في العنوان والشركة */
const COMPANY_GAP = 52;
/** المسافة بين الشركة وسطر المكان/الدوام/المرتب */
const META_GAP = 44;
const MAX_TITLE_LINES = 3;

function draw(canvas: Canvas, job: OgJob, siteHost: string): Buffer {
  const ctx = canvas.getContext('2d');
  const right = OG_WIDTH - 72;
  const maxTextWidth = OG_WIDTH - 200;

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);

  // شريط الهوية على اليمين
  ctx.fillStyle = COLORS.brand;
  ctx.fillRect(OG_WIDTH - 12, 0, 12, OG_HEIGHT);

  ctx.textBaseline = 'alphabetic';

  // الهيدر
  applyFont(ctx, 'bold', 44, 'وظّفني');
  ctx.fillStyle = COLORS.brand;
  ctx.fillText('وظّفني', right, 92);

  applyFont(ctx, 'regular', 26, 'وظائف مصر والخليج');
  ctx.fillStyle = COLORS.faint;
  ctx.fillText('وظائف مصر والخليج', right, 136);

  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(72, 172);
  ctx.lineTo(right, 172);
  ctx.stroke();

  const meta = metaLine(job);
  const blockTop = 202;
  const blockBottom = 456;
  const available = blockBottom - blockTop;

  // أكبر حجم يدخل العنوان في ٣ سطور من غير قطع، والكتلة كلها (العنوان + الشركة
  // + سطر التفاصيل) تفضل فوق الفوتر
  let titleSize = TITLE_SIZES[TITLE_SIZES.length - 1];
  let title = wrap(ctx, job.title, maxTextWidth, MAX_TITLE_LINES);
  for (const size of TITLE_SIZES) {
    applyFont(ctx, 'bold', size, job.title);
    const attempt = wrap(ctx, job.title, maxTextWidth, MAX_TITLE_LINES);
    const height = size * 0.78 + (attempt.lines.length - 1) * size * 1.3 + COMPANY_GAP + (meta ? META_GAP : 0);
    titleSize = size;
    title = attempt;
    if (!attempt.truncated && height <= available) break;
  }

  const lineHeight = titleSize * 1.3;
  const blockHeight =
    titleSize * 0.78 + (title.lines.length - 1) * lineHeight + COMPANY_GAP + (meta ? META_GAP : 0);
  const titleTop = blockTop + Math.max(0, (available - blockHeight) / 2);

  applyFont(ctx, 'bold', titleSize, job.title);
  ctx.fillStyle = COLORS.ink;
  let baseline = titleTop + titleSize;
  for (const line of title.lines) {
    ctx.fillText(line, right, baseline);
    baseline += lineHeight;
  }

  const companyBaseline = baseline - lineHeight + COMPANY_GAP;
  applyFont(ctx, 'regular', 38, job.companyName);
  ctx.fillStyle = COLORS.ink2;
  ctx.fillText(wrap(ctx, job.companyName, maxTextWidth, 1).lines[0] ?? '', right, companyBaseline);

  if (meta) {
    applyFont(ctx, 'regular', 30, meta);
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(
      wrap(ctx, meta, maxTextWidth, 1).lines[0] ?? '',
      right,
      companyBaseline + META_GAP,
    );
  }

  // الفوتر: زر + الدومين
  ctx.fillStyle = COLORS.brandSoft;
  drawRoundedRect(ctx, right - 264, OG_HEIGHT - 118, 264, 56, 28);
  ctx.fill();

  applyFont(ctx, 'bold', 26, 'قدّم من صفحة الوظيفة');
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.brand;
  ctx.fillText('قدّم من صفحة الوظيفة', right - 132, OG_HEIGHT - 81);

  ctx.textAlign = 'left';
  ctx.direction = 'ltr';
  ctx.fillStyle = COLORS.faint;
  ctx.font = `400 26px ${FONT_REGULAR}`;
  ctx.fillText(siteHost, 72, OG_HEIGHT - 80);

  return canvas.toBuffer('image/png');
}

export async function renderJobCard(job: OgJob, siteHost: string): Promise<Buffer | null> {
  const canvas = await loadCanvas();
  if (!canvas) return null;
  registerFonts(canvas);
  return draw(canvas.createCanvas(OG_WIDTH, OG_HEIGHT), job, siteHost);
}
