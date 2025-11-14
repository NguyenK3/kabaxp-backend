// Normalize Vietnamese text → lowercase, no diacritics, no spaces, alnum only
// "Hà Nội" -> "hanoi", "TP. Hồ Chí Minh" -> "tphochiminh"
export function vnKey(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip accents
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '') // remove non-alnum (and spaces)
    .trim();
}

// Basic lowercase+no-diacritics normalization but keep single spaces (not used for matching key)
export function normalizeVN(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// A few curated special aliases for major cities
const SPECIAL_ALIASES: Record<string, string[]> = {
  hochiminh: ['hcm', 'tphcm', 'tphochiminh', 'saigon', 'sg'],
  bariaVungtau: ['brvt', 'bariavungtau'],
};

// Build auto aliases: slug, abbreviation from tokens, + special aliases if key matches
export function autoAliasesForName(raw: string) {
  const baseNorm = normalizeVN(raw); // e.g., "ho chi minh"
  const baseKey = vnKey(baseNorm); // e.g., "hochiminh"
  const out = new Set<string>([baseKey]);

  // Abbreviation from tokens: "ba ria vung tau" -> brvt, "quang ninh" -> qn
  const tokens = baseNorm.split(' ').filter(Boolean);
  const drop = new Set([
    'tinh',
    'thanh',
    'pho',
    'tp',
    'tp.',
    'quan',
    'huyen',
    'thi',
    'xa',
    'thi xa',
    'thi tran',
  ]);
  const core = tokens.filter((t) => !drop.has(t));
  if (core.length) out.add(core.map((t) => t[0]).join(''));

  // Special aliases by canonical key
  if (baseKey in SPECIAL_ALIASES) {
    for (const a of SPECIAL_ALIASES[baseKey]) out.add(vnKey(a));
  }

  return Array.from(out);
}

export function isNationwide(raw?: string) {
  if (!raw) return false;
  const n = vnKey(raw);
  return n === 'toanquoc' || n === 'toanquocvn' || n === 'toanqoc'; // add variants if you like
}

// Expand input into a list of normalized keys to try
export function expandLocationKeys(raw?: string) {
  if (!raw) return [];
  const norm = normalizeVN(raw);
  const base = vnKey(norm);
  return Array.from(new Set([base, ...autoAliasesForName(norm)]));
}
