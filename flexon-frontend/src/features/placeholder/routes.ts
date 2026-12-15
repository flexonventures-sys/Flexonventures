/**
 * The route skeleton: one entry per route file under `app/`.
 *
 * Placeholder screens read their title and phase from here, and a unit test
 * keeps this list and the `app/` folder in step. When a view gets its real
 * screens this manifest can stay as the route index or be retired with the
 * placeholders.
 */

export type ViewKey =
  'home' | 'play' | 'organiser' | 'ref' | 'owner' | 'builds' | 'events' | 'venues' | 'catalogue';

export type RouteEntry = {
  /** Route pattern as Expo Router names it, e.g. `/play/t/[id]`. */
  path: string;
  view: ViewKey;
  title: string;
  /** A concrete URL for dynamic routes, so the skeleton can be clicked through. */
  example?: string;
};

export const viewLabels: Record<ViewKey, string> = {
  home: 'FLEXON',
  play: 'FLEXON PLAY',
  organiser: 'Organiser view',
  ref: 'Referee view',
  owner: 'Team owner view',
  builds: 'FLEXON BUILDS',
  events: 'FLEXON EVENTS',
  venues: 'FLEXON VENUES',
  catalogue: 'Component catalogue',
};

/**
 * Build phase in which each view gets its real screens. Placeholder text only
 * ("Coming in phase N"): edit here if the plan moves.
 */
export const phaseByView: Record<ViewKey, number> = {
  catalogue: 2,
  play: 4,
  organiser: 5,
  ref: 6,
  owner: 7,
  home: 8,
  builds: 8,
  events: 8,
  venues: 8,
};

/** Placeholder ids that the static export pre-renders (see `generateStaticParams`). */
export const tournamentIds = ['kol26', 'diwali', 'league1'] as const;
export const matchIds = ['m105', 'm106', 'm107'] as const;
export const playerIds = ['as'] as const;
export const courtNumbers = ['1', '2', '3', '4'] as const;

export const routes: readonly RouteEntry[] = [
  { path: '/', view: 'home', title: 'FLEXON home' },
  { path: '/builds', view: 'builds', title: 'FLEXON BUILDS' },
  { path: '/events', view: 'events', title: 'FLEXON EVENTS' },
  { path: '/venues', view: 'venues', title: 'FLEXON VENUES' },
  { path: '/privacy', view: 'home', title: 'Privacy' },
  { path: '/_catalogue', view: 'catalogue', title: 'Component catalogue' },
  { path: '/play', view: 'play', title: 'Play home' },
  { path: '/play/sports', view: 'play', title: 'Sports' },
  { path: '/play/pickleball', view: 'play', title: 'Pickleball' },
  { path: '/play/formats', view: 'play', title: 'Formats' },
  { path: '/play/tournaments', view: 'play', title: 'Tournaments' },
  { path: '/play/t/[id]', view: 'play', title: 'Tournament', example: '/play/t/kol26' },
  { path: '/play/matches', view: 'play', title: 'Matches' },
  { path: '/play/match/[id]', view: 'play', title: 'Match centre', example: '/play/match/m105' },
  { path: '/play/players', view: 'play', title: 'Players' },
  { path: '/play/p/[id]', view: 'play', title: 'Player profile', example: '/play/p/as' },
  { path: '/play/alerts', view: 'play', title: 'Alerts' },
  { path: '/play/rules', view: 'play', title: 'Pickleball rules' },
  { path: '/play/court/[n]', view: 'play', title: 'Court link', example: '/play/court/1' },
  {
    path: '/play/enter/[id]',
    view: 'play',
    title: 'Enter a tournament',
    example: '/play/enter/diwali',
  },
  { path: '/play/login', view: 'play', title: 'Player login' },
  { path: '/play/register', view: 'play', title: 'Register' },
  { path: '/play/me', view: 'play', title: 'Me' },
  { path: '/organiser', view: 'organiser', title: 'Organiser login' },
  { path: '/organiser/today', view: 'organiser', title: 'Today' },
  {
    path: '/organiser/match/[id]',
    view: 'organiser',
    title: 'Match control',
    example: '/organiser/match/m105',
  },
  { path: '/organiser/tournaments', view: 'organiser', title: 'Tournaments' },
  {
    path: '/organiser/t/[id]',
    view: 'organiser',
    title: 'Tournament',
    example: '/organiser/t/kol26',
  },
  { path: '/organiser/new', view: 'organiser', title: 'New tournament' },
  { path: '/organiser/entries', view: 'organiser', title: 'Entries' },
  { path: '/organiser/players', view: 'organiser', title: 'Players' },
  { path: '/organiser/iv-ai', view: 'organiser', title: 'IV-AI' },
  { path: '/organiser/setup', view: 'organiser', title: 'Setup' },
  { path: '/organiser/setup/courts', view: 'organiser', title: 'Setup: courts' },
  { path: '/organiser/setup/streams', view: 'organiser', title: 'Setup: streams' },
  { path: '/organiser/setup/logins', view: 'organiser', title: 'Setup: logins' },
  { path: '/organiser/setup/payments', view: 'organiser', title: 'Setup: payments' },
  { path: '/organiser/setup/enquiries', view: 'organiser', title: 'Setup: enquiries' },
  { path: '/organiser/setup/home', view: 'organiser', title: 'Setup: FLEXON home' },
  { path: '/organiser/setup/ticker', view: 'organiser', title: 'Setup: sliding text' },
  { path: '/organiser/setup/live', view: 'organiser', title: 'Setup: live on PLAY' },
  { path: '/organiser/setup/qr', view: 'organiser', title: 'Printable court QR' },
  { path: '/organiser/board', view: 'organiser', title: 'Venue court board' },
  { path: '/ref', view: 'ref', title: 'Referee login (court and PIN)' },
  { path: '/ref/court/[n]', view: 'ref', title: 'Court scoring', example: '/ref/court/1' },
  { path: '/owner', view: 'owner', title: 'Team owner login' },
  { path: '/owner/tie', view: 'owner', title: 'Next tie' },
  { path: '/owner/lineup', view: 'owner', title: 'Lineup' },
  { path: '/owner/squad', view: 'owner', title: 'Squad' },
  { path: '/owner/fixtures', view: 'owner', title: 'Fixtures and table' },
  { path: '/owner/payments', view: 'owner', title: 'Team fee and receipts' },
];

export function findRoute(path: string): RouteEntry {
  const entry = routes.find((route) => route.path === path);
  if (!entry) {
    throw new Error(`No route manifest entry for ${path}`);
  }
  return entry;
}

export function routesOfView(view: ViewKey): RouteEntry[] {
  return routes.filter((route) => route.view === view);
}

/** The URL to link to: the example for dynamic routes, the path otherwise. */
export function hrefOf(route: RouteEntry): string {
  return route.example ?? route.path;
}
