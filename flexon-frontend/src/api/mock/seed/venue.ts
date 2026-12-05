import type { CourtNumber } from '../../../contract';

import { type Builder, REFEREES } from './builder';

/**
 * The demo login code and court PIN (prototype: "Paste code from message" fills 482913; walkthrough p.21
 * types 2580). They exist for `auth.demoCodeHint` on the mock adapter only (questions-log 9); a wrong code
 * or PIN still fails for real.
 */
export const DEMO = { loginCode: '482913', courtPin: '2580' } as const;

/**
 * shortcut: a mock-only, non-cryptographic hash (FNV-1a with the court as salt), so the store holds a hash
 * and never a PIN, as the backend will. The backend hashes with pgcrypto in the `referee-login` Edge Function.
 */
export function hashPin(court: number, pin: string): string {
  // Production (server/engine.ts) installs an HMAC in its place.
  if (globalThis.__FX_HASH_PIN__) return globalThis.__FX_HASH_PIN__(court, pin);
  let hash = 0x811c9dc5;
  for (const char of `flexon-court-${court}:${pin}`) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Courts 1 to 4 with the prototype's referees and streams (Court 4 has none). PINs were set this morning. */
export function seedVenue(b: Builder): void {
  const { clock, seed } = b;
  REFEREES.forEach((refereeName, index) => {
    const number: CourtNumber = index + 1;
    seed.courts.push({
      number,
      refereeName,
      refereeMobile: `+9198311${String(60001 + index * 113)}`,
      streamUrl: number < 4 ? `https://youtube.com/live/flexon-court-${number}` : null,
      pinHash: hashPin(number, DEMO.courtPin),
      pinSetAt: clock.at(0, '08:30'),
    });
    b.addAudit({ at: clock.at(0, '08:30'), action: 'pin_reset', after: { court: number } });
  });
}
