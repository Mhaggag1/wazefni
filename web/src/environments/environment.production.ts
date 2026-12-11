/**
 * إعدادات الإنتاج — بتُستخدم أوتوماتيك في `ng build` (fileReplacements في angular.json).
 * عدّل siteUrl قبل النشر، وحافظ على apiUrl نسبيًا لو الـ API ورا نفس الدومين.
 *
 * AdSense: بعد قبول حسابك، حط الـ client ID و IDs الوحدات الإعلانية.
 * لحد ما تحطهم، مفيش إعلانات هتتحمّل خالص (ومفيش سكربت خارجي).
 */
export const environment = {
  production: true,
  apiUrl: '/api',
  siteUrl: 'https://wazefni.netlify.app',
  adsense: {
    /** مثال: ca-pub-1234567890123456 */
    client: '',
    slots: {
      jobs: '',
      jobDetail: '',
      article: '',
    },
  },
};
