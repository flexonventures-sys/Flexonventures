/** Captain access counts only while the organiser's switch is on and any expiry is still ahead. */
export const captainActive = (t: { owner_access: boolean; owner_until?: string | null }, now = Date.now()) =>
  t.owner_access && (!t.owner_until || new Date(t.owner_until).getTime() > now);
