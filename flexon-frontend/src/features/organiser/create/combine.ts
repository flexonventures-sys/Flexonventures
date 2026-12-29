/** Production: making many categories from a few choices, and putting a format on one. Pure. */
import { PARTNER_FORMAT_IDS, type FormatId, type SportKey } from '@/contract';

import { plainCategory, type CategoryItem } from './draft';

export const WHO = ['men', 'women', 'mixed', 'open'] as const;
export type Who = (typeof WHO)[number];
const WHO_WORD: Record<Who, string> = { men: "Men's", women: "Women's", mixed: 'Mixed', open: 'Open' };

export type Combined = Pick<CategoryItem, 'name' | 'discipline' | 'eligibility' | 'feeUnit' | 'ceiling' | 'minAge' | 'maxAge'>;

const items = (text: string) => [...new Set(text.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean))];

/** "Beginner 3.5" is the word "Beginner" with a highest rating of 3.5; "3.5" is a rating alone; "Pro" a word alone. */
export function readLevel(level: string): { word: string; ceiling: number | null } {
  const m = /^(.*?)[\s(<=≤]*(\d(?:\.\d{1,2})?)\)?\s*$/.exec(level);
  const rating = m ? Number(m[2]) : NaN;
  return rating >= 1 && rating <= 8 ? { word: (m?.[1] ?? '').trim(), ceiling: rating } : { word: level, ceiling: null };
}

/** "35+", "U18", "35 to 44"; anything else (such as "Open") sets no ages. */
export function readAge(age: string): { minAge: string; maxAge: string } {
  const over = /^(\d{1,2})\s*(?:\+|and over|plus)$/i.exec(age);
  const under = /^(?:u|under)[\s-]*(\d{1,2})$/i.exec(age);
  const band = /^(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})$/i.exec(age);
  return { minAge: over?.[1] ?? band?.[1] ?? '', maxAge: under?.[1] ?? band?.[2] ?? '' };
}

/** Every combination of who, singles or doubles, level and age group: "Beginner men's doubles 35+". */
export function combineCategories(who: readonly Who[], plays: readonly ('singles' | 'doubles')[], levels: string, ages: string): Combined[] {
  const out = new Map<string, Combined>();
  const levelList = items(levels);
  const ageList = items(ages);
  for (const level of levelList.length ? levelList : ['']) {
    const { word, ceiling } = readLevel(level);
    for (const age of ageList.length ? ageList : ['']) {
      for (const w of who) {
        for (const p of plays) {
          if (w === 'mixed' && p === 'singles') continue;
          const main = `${WHO_WORD[w]} ${p}`;
          const plainWord = word === '' || /^open$/i.test(word);
          const head = plainWord ? main : `${word} ${main.charAt(0).toLowerCase()}${main.slice(1)}`;
          const rating = word === '' && ceiling !== null ? ` ${ceiling.toFixed(1)}` : '';
          const name = `${head}${rating}${age && !/^open$/i.test(age) ? ` ${age}` : ''}`.slice(0, 80);
          const key = name.toLowerCase();
          if (out.has(key)) continue;
          out.set(key, {
            name,
            discipline: p === 'singles' ? 'singles' : w === 'mixed' ? 'mixed' : 'doubles',
            eligibility: w,
            feeUnit: p === 'singles' ? 'player' : 'pair',
            ceiling: ceiling === null ? '' : ceiling.toFixed(2),
            ...readAge(age),
          });
        }
      }
    }
  }
  return [...out.values()];
}

/** A new category with only what is given: pickleball limits read as DUPR (what Indian handbooks use). */
export function newCategoryItem(given: Combined & Pick<CategoryItem, 'limit' | 'fee'> & Partial<CategoryItem>, sport: SportKey, index = 0): CategoryItem {
  return {
    key: `add-${Date.now().toString(36)}${index.toString(36)}`,
    isOffered: true,
    override: null,
    formatId: null,
    rounds: '',
    id: null,
    ...plainCategory(),
    ratingSource: sport === 'pickleball' ? 'dupr' : 'flexon',
    ...given,
  };
}

/** A category playing a format of the library: a partner format takes single players. */
export function withFormat(c: CategoryItem, formatId: FormatId | null): CategoryItem {
  const solo = !!formatId && PARTNER_FORMAT_IDS.includes(formatId);
  return {
    ...c,
    formatId,
    rounds: '',
    ...(solo ? { discipline: 'singles' as const, feeUnit: 'player' as const, eligibility: c.eligibility === 'mixed' ? ('open' as const) : c.eligibility } : {}),
  };
}
