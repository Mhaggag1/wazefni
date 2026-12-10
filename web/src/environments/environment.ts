/**
 * إعدادات الواجهة.
 * في الإنتاج: غيّر apiUrl لدومين الـ API وsiteUrl لدومين الموقع.
 *
 * AdSense: سيب القيم فاضية في التطوير — الإعلانات مش هتظهر غير لما تحط client + slot IDs.
 */
export const environment = {
  production: false,
  apiUrl: 'http://localhost:4000/api',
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
