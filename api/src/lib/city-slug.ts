/**
 * تحويل اسم المدينة العربي لـ slug لاتيني نظيف للـ URL.
 * المدن المعروفة في قاموس، وأي مدينة تانية بتتحوّل لنص مُرمّز.
 */
const CITY_SLUGS: Record<string, string> = {
  القاهرة: 'cairo',
  'القاهرة الجديدة': 'new-cairo',
  'مدينة نصر': 'nasr-city',
  'الشيخ زايد': 'sheikh-zayed',
  'السادس من أكتوبر': '6th-of-october',
  'مدينة الكويت': 'kuwait-city',
  الجيزة: 'giza',
  الإسكندرية: 'alexandria',
  الاسكندرية: 'alexandria',
  المنصورة: 'mansoura',
  طنطا: 'tanta',
  'بور سعيد': 'port-said',
  السويس: 'suez',
  الأقصر: 'luxor',
  أسوان: 'aswan',
  الإسماعيلية: 'ismailia',
  الاسماعيلية: 'ismailia',
  الزقازيق: 'zagazig',
  دمياط: 'damietta',
  الغردقة: 'hurghada',
  شرم_الشيخ: 'sharm-el-sheikh',
  'شرم الشيخ': 'sharm-el-sheikh',
  المنيا: 'minya',
  أسيوط: 'assiut',
  اسيوط: 'assiut',
  بني_سويف: 'beni-suef',
  'بني سويف': 'beni-suef',
  الفيوم: 'fayoum',
  شبين_الكوم: 'shebin-el-kom',
  'شبين الكوم': 'shebin-el-kom',
  العاشر_من_رمضان: '10th-of-ramadan',
  'العاشر من رمضان': '10th-of-ramadan',
  المعادي: 'maadi',
  الرياض: 'riyadh',
  جدة: 'jeddah',
  الدمام: 'dammam',
  مكة: 'makkah',
  مكة_المكرمة: 'makkah',
  'مكة المكرمة': 'makkah',
  المدينة_المنورة: 'madinah',
  'المدينة المنورة': 'madinah',
  الخبر: 'khobar',
  الظهران: 'dhahran',
  أبها: 'abha',
  دبي: 'dubai',
  'أبو ظبي': 'abu-dhabi',
  'ابو ظبي': 'abu-dhabi',
  أبوظبي: 'abu-dhabi',
  الشارقة: 'sharjah',
  عجمان: 'ajman',
  الدوحة: 'doha',
  الكويت: 'kuwait-city',
  مسقط: 'muscat',
  المنامة: 'manama',
  عمّان: 'amman',
  عمان: 'amman',
  بيروت: 'beirut',
  تونس: 'tunis',
  الجزائر: 'algiers',
  الدار_البيضاء: 'casablanca',
  'الدار البيضاء': 'casablanca',
};

/** هل المدينة معروفة في قاموس مدن مصر والخليج؟ */
export function isKnownCity(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(CITY_SLUGS, name.trim());
}

export function toCitySlug(name: string): string {
  const trimmed = name.trim();
  const known = CITY_SLUGS[trimmed];
  if (known) return known;

  const latin = trimmed
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^\p{L}\p{N}-]+/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  return latin || encodeURIComponent(trimmed);
}
