// الكلمات الثابتة في الموقع. أي كلمة بتتعدل من اللوحة بتتحفظ في content.ui
export const WORDS = {
  all: ['زرار كل الأعمال', 'الكل', 'All'],
  menu: ['زرار القائمة على الموبايل', 'القائمة', 'Menu'],
  close: ['قفل الديزاين', 'إغلاق', 'Close'],
  full: ['حجم كامل', 'كامل', 'Full'],
  feed: ['حجم الفيد', 'حجم الفيد', 'Feed size'],
  mini: ['أصغر حجم', 'أصغر حجم', 'Smallest'],
  open: ['زرار رابط المشروع', 'رابط المشروع', 'Project link'],
  have: ['صفحة القفل: سؤال كلمة السر', 'معاك كلمة سر؟', 'Have a passcode?'],
  pass: ['صفحة القفل: خانة كلمة السر', 'كلمة السر', 'Passcode'],
  enter: ['صفحة القفل: زرار الدخول', 'ادخل', 'Enter'],
  wait: ['صفحة القفل: أثناء الفتح', 'بفتح الموقع…', 'Opening…'],
  bad: ['صفحة القفل: كلمة سر غلط', 'كلمة السر غلط. راجعها وجرّب تاني.', "That passcode didn't work. Check it and try again."],
};
const FIXED = {
  ar: { before: 'قبل', after: 'بعد', prev: 'العمل السابق', next: 'العمل التالي', prevPic: 'الصورة السابقة', nextPic: 'الصورة التالية', allPics: 'كل الصور', zin: 'تكبير', zout: 'تصغير', zreset: 'رجّع الحجم الأصلي', other: 'EN', otherLabel: 'English', sample: 'مثال', pics: (n) => `${n} صور`, stars: (n) => `التقييم ${n} من 5` },
  en: { before: 'Before', after: 'After', prev: 'Previous work', next: 'Next work', prevPic: 'Previous image', nextPic: 'Next image', allPics: 'All images', zin: 'Zoom in', zout: 'Zoom out', zreset: 'Reset zoom', other: 'ع', otherLabel: 'العربية', sample: 'Example', pics: (n) => `${n} images`, stars: (n) => `Rated ${n} out of 5` },
};
export function wordsFor(lang, custom) {
  const out = { ...FIXED[lang] };
  for (const k in WORDS) out[k] = custom?.[k]?.[lang]?.trim() || WORDS[k][lang === 'ar' ? 1 : 2];
  return out;
}
