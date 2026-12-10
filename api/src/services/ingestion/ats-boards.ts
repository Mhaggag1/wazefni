/**
 * قائمة الـ boards اللي بنسحب منها.
 *
 * المصادر دي عامة ومتاحة للقراءة (public job board APIs) وبتخص الشركات نفسها،
 * فمفيش scraping ولا كسر لشروط استخدام.
 *
 * تقدر تغيّر القائمة من غير كود عن طريق ATS_BOARDS في .env:
 *   ATS_BOARDS="greenhouse:careem,lever:Yassir,ashby:qlub,workable:salla"
 */

export type AtsProvider = 'greenhouse' | 'lever' | 'ashby' | 'workable';

export interface AtsBoard {
  provider: AtsProvider;
  /** اسم الشركة في الـ board (الجزء اللي في الرابط) */
  token: string;
  /** الاسم اللي بيظهر للمستخدم */
  company: string;
}

/**
 * القائمة الافتراضية: شركات ليها مكاتب في مصر والخليج الأول،
 * وبعدها شركات بتوظّف ريموت من أي مكان في العالم (عشان ميزة الريموت).
 */
export const DEFAULT_ATS_BOARDS: AtsBoard[] = [
  // مصر والخليج
  { provider: 'greenhouse', token: 'careem', company: 'Careem' },
  { provider: 'greenhouse', token: 'tamara', company: 'Tamara' },
  { provider: 'lever', token: 'Yassir', company: 'Yassir' },
  { provider: 'lever', token: 'strategicgears', company: 'Strategic Gears' },
  { provider: 'lever', token: 'aleph', company: 'Aleph' },
  { provider: 'ashby', token: 'qlub', company: 'Qlub' },
  { provider: 'ashby', token: 'thndr', company: 'Thndr' },
  { provider: 'ashby', token: 'LeanTech', company: 'Lean Technologies' },
  { provider: 'ashby', token: 'echeloncareers', company: 'Echelon' },
  { provider: 'workable', token: 'salla', company: 'Salla' },
  { provider: 'workable', token: 'foodics', company: 'Foodics' },
  { provider: 'ashby', token: 'rain', company: 'Rain' },
  { provider: 'workable', token: 'hudabeauty', company: 'Huda Beauty' },
  { provider: 'lever', token: 'aldar', company: 'Aldar Properties' },
  { provider: 'greenhouse', token: 'jumia', company: 'Jumia' },
  { provider: 'greenhouse', token: 'deliveroo', company: 'Deliveroo' },
  { provider: 'lever', token: 'trendyol', company: 'Trendyol' },

  // ريموت عالمي
  { provider: 'greenhouse', token: 'canonical', company: 'Canonical' },
  { provider: 'greenhouse', token: 'gitlab', company: 'GitLab' },
  { provider: 'lever', token: 'weloglobal', company: 'Welo Global' },
];

const PROVIDERS: AtsProvider[] = ['greenhouse', 'lever', 'ashby', 'workable'];

function parseBoards(value: string): AtsBoard[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const [provider, token, company] = item.split(':').map((part) => part.trim());
      if (!PROVIDERS.includes(provider as AtsProvider) || !token) {
        console.warn(`[ingest:ats] board مش مفهوم: ${item}`);
        return null;
      }
      return { provider: provider as AtsProvider, token, company: company || token };
    })
    .filter((board): board is AtsBoard => board !== null);
}

export function atsBoards(provider: AtsProvider): AtsBoard[] {
  const override = process.env.ATS_BOARDS?.trim();
  const boards = override ? parseBoards(override) : DEFAULT_ATS_BOARDS;
  return boards.filter((board) => board.provider === provider);
}
