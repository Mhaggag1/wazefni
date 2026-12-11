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
  /**
   * هل فورم تنبيهات الإيميل يظهر في HTML المترندر؟
   *
   * الـ API هو المصدر الحقيقي للحالة (MAIL_PROVIDER)، والقيمة دي بتحدد بس
   * اللي بيتحط في HTML وقت البيلد عشان الفورم يشتغل من غير جافاسكريبت.
   * المتصفح بيسأل الـ API بعد كده ويصحّح لو القيمة بايتة.
   * خليها false لحد ما مزوّد الإرسال يتظبّط فعلاً، وبعدين حوّلها true —
   * كده الفورم بيظهر في HTML كمان للي بيستخدموا الموقع من غير جافاسكريبت.
   */
  alertsEnabled: false,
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
