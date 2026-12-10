import { normalizeText } from '../../lib/text';

export interface CategoryDef {
  name: string;
  slug: string;
  icon: string;
  keywords: string[];
}

/**
 * التصنيفات — بتُستخدم في الـ SEO (صفحات /وظائف/تسويق مثلًا)
 * والترتيب بيأثر في الـ matching: أول تطابق قوي بيكسب.
 */
export const CATEGORIES: CategoryDef[] = [
  {
    name: 'برمجة وتقنية',
    slug: 'programming',
    icon: '💻',
    keywords: [
      'developer', 'engineer software', 'software', 'frontend', 'backend', 'full stack', 'fullstack',
      'devops', 'qa', 'quality assurance', 'data analyst', 'data scientist', 'mobile', 'flutter',
      'android', 'ios', 'web', 'programmer', 'it support', 'sysadmin',
      'مطور', 'مبرمج', 'برمجة', 'مهندس برمجيات', 'تقنية معلومات', 'دعم فني', 'بيانات',
    ],
  },
  {
    name: 'تسويق ومحتوى',
    slug: 'marketing',
    icon: '📈',
    keywords: [
      'marketing', 'seo', 'content', 'copywriter', 'social media', 'digital marketing', 'brand',
      'media buyer', 'growth', 'تسويق', 'محتوى', 'سوشيال ميديا', 'كتابة محتوى', 'إعلانات',
    ],
  },
  {
    name: 'مبيعات',
    slug: 'sales',
    icon: '🤝',
    keywords: [
      'sales', 'account manager', 'business development', 'bd', 'telesales', 'retail',
      'مبيعات', 'مندوب', 'تنمية أعمال', 'تلي سيلز', 'بيع',
    ],
  },
  {
    name: 'محاسبة ومالية',
    slug: 'finance',
    icon: '💰',
    keywords: [
      'accountant', 'accounting', 'finance', 'financial', 'audit', 'auditor', 'tax', 'bookkeeper',
      'محاسب', 'محاسبة', 'مالية', 'مراجع', 'ضرائب', 'خزينة',
    ],
  },
  {
    name: 'هندسة',
    slug: 'engineering',
    icon: '🏗️',
    keywords: [
      'civil', 'mechanical', 'electrical', 'structural', 'site engineer', 'architect',
      'مهندس مدني', 'مدني', 'ميكانيكا', 'كهرباء', 'إنشاءات', 'معماري',
    ],
  },
  {
    name: 'تصميم',
    slug: 'design',
    icon: '🎨',
    keywords: [
      'designer', 'ui', 'ux', 'graphic', 'visual', 'motion', 'illustrator',
      'مصمم', 'تصميم', 'جرافيك', 'واجهات',
    ],
  },
  {
    name: 'تعليم وتدريب',
    slug: 'education',
    icon: '📚',
    keywords: [
      'teacher', 'instructor', 'tutor', 'trainer', 'education', 'school',
      'معلم', 'مدرس', 'مدرب', 'تدريب', 'تعليم',
    ],
  },
  {
    name: 'صحة وطبي',
    slug: 'health',
    icon: '🩺',
    keywords: [
      'nurse', 'doctor', 'pharmacist', 'medical', 'clinic', 'dentist', 'lab',
      'ممرض', 'طبيب', 'صيدلي', 'طبي', 'عيادة', 'تمريض',
    ],
  },
  {
    name: 'إدارة وموارد بشرية',
    slug: 'management',
    icon: '📋',
    keywords: [
      'manager', 'hr', 'human resources', 'recruiter', 'operations', 'project manager',
      'مدير', 'موارد بشرية', 'توظيف', 'عمليات', 'إدارة مشاريع',
    ],
  },
  {
    name: 'خدمة عملاء',
    slug: 'support',
    icon: '🎧',
    keywords: [
      'customer service', 'call center', 'support', 'receptionist', 'help desk',
      'خدمة عملاء', 'كول سنتر', 'استقبال', 'دعم',
    ],
  },
  {
    name: 'لوجستيك ومشتريات',
    slug: 'logistics',
    icon: '🚚',
    keywords: [
      'logistics', 'warehouse', 'procurement', 'supply chain', 'shipping', 'purchasing', 'driver',
      'لوجستيك', 'مخازن', 'مشتريات', 'سلاسل إمداد', 'شحن', 'سائق',
    ],
  },
  {
    name: 'وظائف أخرى',
    slug: 'other',
    icon: '📦',
    keywords: [],
  },
];

export function detectCategory(text: string): CategoryDef {
  const haystack = normalizeText(text);
  let best: CategoryDef = CATEGORIES[CATEGORIES.length - 1];
  let bestScore = 0;

  for (const category of CATEGORIES) {
    let score = 0;
    for (const keyword of category.keywords) {
      const needle = normalizeText(keyword);
      if (!needle) continue;
      if (haystack.includes(needle)) score += needle.includes(' ') ? 2 : 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = category;
    }
  }

  return best;
}

export function detectSeniority(title: string): 'junior' | 'mid' | 'senior' | 'lead' | null {
  const text = normalizeText(title);
  if (/(lead|principal|head|director|manager|رئيس|قائد|مدير|رئيسي)/.test(text)) return 'lead';
  if (/(senior|sr\b|خبير|اول|أول|سينيور)/.test(text)) return 'senior';
  if (/(junior|jr\b|entry|intern|trainee|fresh|مبتدئ|حديث التخرج|متدرب|جونيور)/.test(text)) return 'junior';
  if (/(mid|متوسط)/.test(text)) return 'mid';
  return null;
}

export function detectEmploymentType(text: string): string | null {
  const value = normalizeText(text);
  if (/(intern|internship|trainee|متدرب|تدريب)/.test(value)) return 'internship';
  if (/(part.?time|دوام جزئي|جزء من الوقت)/.test(value)) return 'part-time';
  if (/(freelance|freelancer|فريلانس|عمل حر)/.test(value)) return 'freelance';
  if (/(contract|temp|مؤقت|بعقد|عقد)/.test(value)) return 'contract';
  if (/(full.?time|دوام كامل|كامل الوقت)/.test(value)) return 'full-time';
  return null;
}

export function detectRemote(text: string): boolean {
  const value = normalizeText(text);
  return /(remote|work from home|wfh|anywhere|عن بعد|من المنزل|عمل مرن|ريمونت)/.test(value);
}

/** نطاق الريموت: عالمي / الشرق الأوسط / الخليج / أوروبا والشرق الأوسط وأفريقيا */
export type RemoteRegion = 'worldwide' | 'mena' | 'gulf' | 'emea' | 'apac' | 'americas';

export function detectRemoteRegion(...values: Array<string | null | undefined>): RemoteRegion | null {
  const text = normalizeText(values.filter(Boolean).join(' '));
  if (!text) return null;
  if (/(worldwide|anywhere|global|fully remote|remote first|من أي مكان|العالم)/.test(text)) return 'worldwide';
  if (/(emea|europe middle east|europe, middle east)/.test(text)) return 'emea';
  if (/(apac|asia pacific|asia-pacific)/.test(text)) return 'apac';
  if (/(americas|latam|latin america|north america|south america)/.test(text)) return 'americas';
  if (/(mena|middle east|north africa|الشرق الأوسط)/.test(text)) return 'mena';
  if (/(gulf|gcc|ksa|uae|saudi|qatar|kuwait|bahrain|oman|الخليج)/.test(text)) return 'gulf';
  return null;
}

export const SKILL_NAMES = [
  'JavaScript', 'TypeScript', 'Angular', 'React', 'Vue.js', 'Next.js', 'Node.js', 'Express.js',
  'NestJS', 'Python', 'Django', 'Flask', 'PHP', 'Laravel', 'Java', 'Spring Boot', 'C#', '.NET',
  'SQL', 'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'Git',
  'Linux', 'HTML', 'CSS', 'Sass', 'Tailwind CSS', 'Figma', 'Adobe Photoshop', 'Adobe Illustrator',
  'Adobe XD', 'SEO', 'Google Ads', 'Google Analytics', 'Meta Ads', 'Excel', 'Power BI', 'Tableau',
  'SAP', 'ERP', 'CRM', 'Salesforce', 'UI/UX Design', 'UI Design', 'UX Design', 'Agile', 'Scrum',
  'Jira', 'Flutter', 'React Native', 'Swift', 'Kotlin', 'Unity', 'التسويق', 'المبيعات',
];
