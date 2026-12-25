'use client';

// Localized alert text for both languages. Falls back to the API text for unknown types.
export function alertText(a, t, fmt, date, lang) {
  if (lang === 'en') return a.text;
  const d = a.data || {};
  switch (a.type) {
    case 'mortality':
      return `মৃত্যুহার শুরুর সংখ্যার ${fmt(d.pct, 2)}% (সীমা ${fmt(d.limit)}%)`;
    case 'milk_drop':
      return `দুধের উৎপাদন গত সপ্তাহের তুলনায় ${fmt(d.pct)}% কমেছে`;
    case 'egg_drop':
      return `ডিমের উৎপাদন গত সপ্তাহের তুলনায় ${fmt(d.pct)}% কমেছে`;
    case 'withdrawal':
      return `অপেক্ষাকাল ${date(d.until)} পর্যন্ত চলছে। বিক্রি বন্ধ আছে।`;
    case 'low_stock':
      return `স্টক কম: ${d.item} (${fmt(d.qty, 2)} ${t(d.unit) || d.unit || ''})`;
    case 'overdue_task':
      return `দেরি হওয়া কাজ: ${d.title} (${date(d.due_date)})`;
    case 'expiry':
      return `মেয়াদ শেষের পথে: ${d.item} — ${date(d.date)}`;
    default:
      return a.text;
  }
}
