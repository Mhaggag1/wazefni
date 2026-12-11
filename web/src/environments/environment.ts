/**
 * إعدادات الواجهة.
 * في الإنتاج: غيّر apiUrl لدومين الـ API وsiteUrl لدومين الموقع.
 *
 * AdSense: سيب القيم فاضية في التطوير — الإعلانات مش هتظهر غير لما تحط client + slot IDs.
 */
export const environment = {
  production: false,
  apiUrl: 'http://localhost:4000/api',
  /**
   * هل فورم تنبيهات الإيميل يظهر في HTML المترندر؟
   *
   * الـ API هو المصدر الحقيقي للحالة (MAIL_PROVIDER)، والقيمة دي بتحدد بس
   * اللي بيتحط في HTML وقت البيلد عشان الفورم يشتغل من غير جافاسكريبت.
   * المتصفح بيسأل الـ API بعد كده ويصحّح لو القيمة بايتة.
   * خليها false لحد ما مزوّد الإرسال يتظبّط فعلاً.
   */
  alertsEnabled: false,
  siteUrl: 'http://localhost:4200',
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
