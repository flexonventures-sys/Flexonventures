import {
  type Gender,
  type Player,
  type PlayerContact,
  type PlayerId,
  PlayerIdSchema,
  type User,
  type UserId,
  UserIdSchema,
} from '../../../contract';

import type { SeedClock } from './clock';
import { lcg } from './rally';

export const pid = (id: string): PlayerId => PlayerIdSchema.parse(id);
export const uid = (id: string): UserId => UserIdSchema.parse(id);
/** A player's account: one user per player. */
export const userOf = (playerId: string): UserId => uid(`u-${playerId}`);

/** The prototype's 16 players with its ids, areas, totals and ratings (C-16 keeps them; L-08 makes `r` the Flexon rating). */
const PROTOTYPE: [id: string, name: string, area: string, played: number, won: number, titles: number, rating: number, gender: Gender][] = [
  ['as', 'Aarav Sen', 'Salt Lake', 41, 31, 2, 4.21, 'M'],
  ['km', 'Kabir Mehta', 'New Town', 37, 26, 1, 4.08, 'M'],
  ['vr', 'Vikram Rao', 'Ballygunge', 44, 33, 3, 4.35, 'M'],
  ['an', 'Arjun Nair', 'Behala', 39, 27, 2, 4.16, 'M'],
  ['rk', 'Riya Kapoor', 'Alipore', 36, 28, 2, 4.02, 'F'],
  ['ab', 'Ananya Bose', 'Salt Lake', 33, 23, 2, 3.96, 'F'],
  ['ts', 'Tanvi Shah', 'Park Street', 30, 19, 0, 3.88, 'F'],
  ['mi', 'Meera Iyer', 'Rajarhat', 28, 17, 0, 3.81, 'F'],
  ['rd', 'Rohan Das', 'Dum Dum', 35, 24, 1, 3.94, 'M'],
  ['dm', 'Dev Malhotra', 'Howrah', 31, 20, 0, 3.9, 'M'],
  ['sq', 'Sana Qureshi', 'Park Circus', 26, 15, 0, 3.62, 'F'],
  // The prototype has 1 title; the seeded champions give her 2 (Summer Slam and Invitational mixed), see D-C6.
  ['ir', 'Ishita Roy', 'Tollygunge', 32, 22, 2, 3.74, 'F'],
  ['nb', 'Neel Banerjee', 'Lake Town', 40, 30, 2, 4.11, 'M'],
  ['pg', 'Pooja Gupta', 'Bhowanipore', 24, 13, 0, 3.55, 'F'],
  ['aj', 'Aditya Jain', 'Salt Lake', 29, 18, 0, 3.7, 'M'],
  ['kp', 'Kavya Pillai', 'New Town', 27, 16, 0, 3.66, 'F'],
];

/**
 * Players the prototype only names as pairs ("Ghosh / Dutta" ...), plus enough others for one pair per
 * player per category (C-16). Ids are the name in lower case with a dash.
 */
const ADDED: [name: string, gender: Gender][] = [
  ['Arnab Ghosh', 'M'], ['Sourav Dutta', 'M'], ['Joy Paul', 'M'], ['Ritwik Sarkar', 'M'],
  ['Anirban Mitra', 'M'], ['Debojit Sen', 'M'], ['Subho Basu', 'M'], ['Tanmoy Kar', 'M'],
  ['Rahul Chatterjee', 'M'], ['Sayan Dey', 'M'], ['Abhishek Sinha', 'M'], ['Pritam Nag', 'M'],
  ['Karan Bhatt', 'M'], ['Nikhil Lal', 'M'], ['Suman Saha', 'M'], ['Bikram Pal', 'M'],
  ['Rohit Gupta', 'M'], ['Aman Verma', 'M'], ['Siddharth Roy', 'M'], ['Yash Agarwal', 'M'],
  ['Imran Khan', 'M'], ['Varun Reddy', 'M'], ['Harsh Jalan', 'M'], ['Pranav Menon', 'M'],
  ['Sagar Biswas', 'M'], ['Tushar Ganguly', 'M'], ['Mohit Sharma', 'M'], ['Deep Majumdar', 'M'],
  ['Kunal Shaw', 'M'], ['Rajat Bagchi', 'M'], ['Soham Kundu', 'M'], ['Ayan Mondal', 'M'],
  ['Shreya Ray', 'F'], ['Diya Bose', 'F'], ['Trisha Dasgupta', 'F'], ['Aditi Roy', 'F'],
  ['Payel Mukherjee', 'F'], ['Rimi Ganguly', 'F'], ['Sneha Banik', 'F'], ['Ankita Majumdar', 'F'],
  ['Neha Agarwal', 'F'], ['Priya Jalan', 'F'], ['Zoya Khan', 'F'], ['Farah Ahmed', 'F'],
  ['Lakshmi Reddy', 'F'], ['Divya Menon', 'F'], ['Mou Chakraborty', 'F'], ['Riddhi Biswas', 'F'],
  ['Isha Sharma', 'F'], ['Tania Sen', 'F'], ['Ruchi Verma', 'F'], ['Megha Paul', 'F'],
];

/** No "Salt Lake" here: the players list is searched for "salt" and finds the prototype's three (PLAY-022). */
const AREAS = ['New Town', 'Ballygunge', 'Behala', 'Alipore', 'Park Street', 'Rajarhat', 'Dum Dum', 'Howrah', 'Tollygunge', 'Lake Town', 'Bhowanipore', 'Garia', 'Jadavpur'];

/** The mobiles the prototype shows for the four team owners, and the walkthrough's example number (Tanvi Shah's here). */
const KNOWN_MOBILES: Record<string, string> = {
  ts: '+919830040097',
  as: '+919830012345',
  km: '+919830022211',
  vr: '+919831044556',
  dm: '+919831177788',
};

export const slug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-');
export const ALL_MEN = [...PROTOTYPE.filter((p) => p[7] === 'M').map((p) => p[0]), ...ADDED.filter((p) => p[1] === 'M').map((p) => slug(p[0]))];
export const ALL_WOMEN = [...PROTOTYPE.filter((p) => p[7] === 'F').map((p) => p[0]), ...ADDED.filter((p) => p[1] === 'F').map((p) => slug(p[0]))];
/** Team owners are players with a second role. */
export const OWNER_PLAYER_IDS = ['as', 'km', 'vr', 'dm'];
export const ORGANISER = { userId: uid('u-org-1'), name: 'S. Mukherjee', email: 'ops@flexonventures.in' };

export function buildPeople(clock: SeedClock): { players: Player[]; contacts: PlayerContact[]; users: User[] } {
  const rand = lcg(7);
  const joined = clock.at(-400, '10:00');
  const rows = [
    ...PROTOTYPE.map(([id, name, area, played, won, titles, rating, gender]) => ({ id, name, area, played, won, titles, rating, gender })),
    ...ADDED.map(([name, gender], i) => {
      const played = 6 + Math.floor(rand() * 22);
      return {
        id: slug(name),
        name,
        area: AREAS[i % AREAS.length] ?? 'New Town',
        played,
        won: Math.round(played * (0.35 + rand() * 0.25)),
        titles: 0,
        rating: Math.round((2.9 + rand() * 1.0) * 100) / 100,
        gender,
      };
    }),
  ];
  // D-28: three players new to Flexon, not rated yet (fewer than 5 matches). Set after the draws above, so every
  // other player's numbers stay as they were. Rajat Bagchi and Soham Kundu are a Diwali men's doubles pair.
  for (const [id, played, won] of [['rajat-bagchi', 3, 2], ['soham-kundu', 2, 1], ['megha-paul', 0, 0]] as const) {
    const row = rows.find((r) => r.id === id);
    if (row) Object.assign(row, { played, won, ...(played === 0 ? { rating: 3 } : {}) });
  }
  const players = rows.map((row): Player => ({
    id: pid(row.id),
    name: row.name,
    area: row.area,
    gender: row.gender,
    rating: row.rating,
    duprId: null,
    photoUrl: null,
    stats: { played: row.played, won: row.won, titles: row.titles },
    isMobileVerified: true,
    createdAt: joined,
  }));
  const mobileOf = (id: string, index: number) => KNOWN_MOBILES[id] ?? `+9198${30040000 + (index + 1) * 97}`;
  const contacts = rows.map((row, index): PlayerContact => ({
    playerId: pid(row.id),
    mobile: mobileOf(row.id, index),
    mobileVerifiedAt: joined,
    email: `${slug(row.name).replace('-', '.')}@example.com`,
    emailVerifiedAt: null,
    // The demo player's profile is filled in as the prototype's entry form shows it.
    dateOfBirth: row.id === 'as' ? '1994-05-12' : null,
    tshirtSize: row.id === 'as' ? 'M' : null,
    club: null,
    emergencyContact: null,
  }));
  const users = rows.map((row, index): User => ({
    id: userOf(row.id),
    name: row.name,
    roles: OWNER_PLAYER_IDS.includes(row.id) ? ['player', 'owner'] : ['player'],
    playerId: pid(row.id),
    mobile: mobileOf(row.id, index),
    email: null,
    createdAt: joined,
  }));
  users.push({
    id: ORGANISER.userId,
    name: ORGANISER.name,
    roles: ['organiser'],
    playerId: null,
    mobile: null,
    email: ORGANISER.email,
    createdAt: joined,
  });
  return { players, contacts, users };
}
