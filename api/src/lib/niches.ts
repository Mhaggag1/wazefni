/** الصفحات النيش — تعريف واحد مشترك بين الـ API (sitemap) والـ web */
export interface NichePage {
  slug: string;
  title: string;
  heading: string;
  description: string;
  query: { type?: string; seniority?: string; remote?: string };
}

export const NICHE_PAGES: NichePage[] = [
  {
    slug: 'remote',
    title: 'وظائف عن بُعد',
    heading: 'وظائف عن بُعد',
    description:
      'وظائف شغل من البيت أو من أي مكان، مجمّعة من مصادر متعددة ومحدّثة يوميًا — تقنية، تسويق، دعم، وتصميم.',
    query: { remote: 'true' },
  },
  {
    slug: 'no-experience',
    title: 'وظائف بدون خبرة',
    heading: 'وظائف بدون خبرة',
    description:
      'وظائف مناسبة للي لسه بيبدأ: متطلبات بسيطة، تدريب على الشغل، ومرتبات معلنة لو متاحة.',
    query: { seniority: 'junior' },
  },
  {
    slug: 'internships',
    title: 'تدريب وحديث تخرج',
    heading: 'تدريب وحديث تخرج',
    description: 'فرص تدريب وبرامج حديث التخرج في مصر والخليج، بتحديث مستمر من مصادر الوظائف.',
    query: { type: 'internship' },
  },
  {
    slug: 'part-time',
    title: 'وظائف بارت تايم',
    heading: 'وظائف بارت تايم',
    description: 'وظائف دوام جزئي تناسب الطلبة وأي حد عايز شغل جنب دراسته أو شغله الأساسي.',
    query: { type: 'part-time' },
  },
];
