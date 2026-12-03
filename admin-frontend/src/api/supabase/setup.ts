import type { SetupApi } from '../client';

import { NotImplemented } from './not-implemented';

/** Courts, referees and PINs, streams, login channels, the gateway and the organiser allow-list. */
export const setup = {
  /**
   * View: `courts_setup` over `courts` and `court_pins` (only `has_pin` and `pin_set_at`). Access: organiser role
   * (`is_organiser()`). Realtime: none.
   */
  listCourts: () => {
    throw new NotImplemented('setup.listCourts');
  },
  /**
   * Tables: `courts` (upsert); `audit_log`. Access: organiser role (`is_organiser()`). Realtime: `organiser:today`
   * (`board`).
   */
  upsertCourt: () => {
    throw new NotImplemented('setup.upsertCourt');
  },
  /**
   * RPC: `remove_court(court)` refuses a court with a match that is not completed; writes `audit_log`. Access:
   * organiser role (`is_organiser()`). Realtime: `organiser:today` (`board`).
   */
  removeCourt: () => {
    throw new NotImplemented('setup.removeCourt');
  },
  /**
   * Edge Function: `set-court-pin` refuses a guessable PIN with `validation` on `pin` (`isGuessablePin`: one
   * digit four times, a run up or down, two digits in turn, a year; SEC-02) and makes only strong ones itself,
   * stores the bcrypt hash (`crypt(pin, gen_salt('bf'))`) in `court_pins`, ends the court's referee sessions,
   * deletes the court's `court_pin_attempts` (the organiser's "unlock court", SEC-03), queues the PIN message in
   * `outbox` with no body kept; writes `audit_log` without the PIN. Access: organiser role
   * (`is_organiser()`). Realtime: none.
   */
  setPin: () => {
    throw new NotImplemented('setup.setPin');
  },
  /**
   * Tables: `courts.stream_url` (update); `audit_log`. Access: organiser role (`is_organiser()`). Realtime:
   * `organiser:today` (`board`).
   */
  updateStreams: () => {
    throw new NotImplemented('setup.updateStreams');
  },
  /**
   * Tables: `settings` (key `login_codes`). Access: organiser role (`is_organiser()`). Realtime: none.
   */
  getLoginCodes: () => {
    throw new NotImplemented('setup.getLoginCodes');
  },
  /**
   * Tables: `settings` (update, with a check that one channel stays on); `audit_log`. Access: organiser role
   * (`is_organiser()`). Realtime: none.
   */
  updateLoginCodes: () => {
    throw new NotImplemented('setup.updateLoginCodes');
  },
  /**
   * Tables: `settings` (key `payments`); keys stay in Edge Function secrets and are never selected. Access:
   * organiser role (`is_organiser()`). Realtime: none.
   */
  getPayments: () => {
    throw new NotImplemented('setup.getPayments');
  },
  /**
   * Tables: `organisers`. Access: organiser role (`is_organiser()`). Realtime: none.
   */
  listOrganisers: () => {
    throw new NotImplemented('setup.listOrganisers');
  },
  /**
   * Tables: `organisers` (insert, unique on `email`); `audit_log`. Access: organiser role (`is_organiser()`).
   * Realtime: none.
   */
  addOrganiser: () => {
    throw new NotImplemented('setup.addOrganiser');
  },
  /**
   * RPC: `remove_organiser(user_id)` refuses the last one; writes `audit_log`. Access: organiser role
   * (`is_organiser()`). Realtime: none.
   */
  removeOrganiser: () => {
    throw new NotImplemented('setup.removeOrganiser');
  },
} satisfies SetupApi;
