/**
 * The FLEXON businesses as the organiser set them on the home (`site.getHome`, D-32), for every other place a
 * business appears: the Builds, Events and Venues views, the Play side rail and footer links, and the enquiry
 * form's choices. A Coming soon business opens nothing and takes no enquiries (rule 5).
 */
import { useHome } from '@/api/hooks';
import { eco, type ServicePillar } from '@/copy/eco';
import { nameOf, type Business } from '@/features/home/broadcast';

export type BusinessKey = Business['key'];
/** `picture`: the organiser's picture of the business (its URL), or null for none (D-35: its view shows it). */
export type BusinessInfo = { key: BusinessKey; title: string; line: string; status: Business['status']; short: string; picture: string | null };

/** "FLEXON BUILDS" → "Builds": the word after FLEXON, in sentence case, for the enquiry choices. */
export function shortOf(title: string): string {
  const word = nameOf(title).word.toLowerCase();
  return word.charAt(0).toUpperCase() + word.slice(1);
}

const KEYS: readonly BusinessKey[] = ['play', 'builds', 'events', 'venues'];

/** The seed's words, until the home is read (and if it cannot be). */
const fallback = (key: BusinessKey): BusinessInfo => ({
  key,
  title: eco.pillars[key].title,
  line: eco.pillars[key].line,
  status: key === 'play' ? 'active' : 'enquire',
  short: shortOf(eco.pillars[key].title),
  picture: null,
});

type Row = Pick<Business, 'key' | 'title' | 'line' | 'status'> & { photo?: Business['photo'] };
export function businessesOf(list: readonly Row[] | undefined): Record<BusinessKey, BusinessInfo> {
  const out = {} as Record<BusinessKey, BusinessInfo>;
  for (const key of KEYS) {
    const b = list?.find((x) => x.key === key);
    out[key] = b ? { key, title: b.title, line: b.line, status: b.status, short: shortOf(b.title), picture: b.photo?.url ?? null } : fallback(key);
  }
  return out;
}

/** Builds, Events and Venues that take enquiries now: every one not Coming soon. */
export const enquirable = (all: Record<BusinessKey, BusinessInfo>): ServicePillar[] =>
  (['builds', 'events', 'venues'] as const).filter((k) => all[k].status !== 'coming_soon');

/**
 * The four businesses, current through `site:home`. `ready` is false until the home is read (or failed to read),
 * so a view can wait before showing a form a Coming soon business must not have.
 */
export function useBusinesses() {
  const home = useHome();
  return { all: businessesOf(home.data?.businesses), ready: !home.isPending };
}
