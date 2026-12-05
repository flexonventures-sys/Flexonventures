/**
 * Organiser login by email and password (production for now, in place of the email code of ORG-001). The backend
 * checks the password and starts the same organiser session `auth.verifyCode` would (httpOnly cookie).
 */
export type PasswordLoginResult = { ok: true } | { ok: false; code: 'wrong_password' | 'rate_limited' | 'network' };

export async function organiserPasswordLogin(email: string, password: string): Promise<PasswordLoginResult> {
  try {
    const response = await fetch('/api/v1/organiser-login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (response.ok) return { ok: true };
    return { ok: false, code: response.status === 429 ? 'rate_limited' : response.status === 401 ? 'wrong_password' : 'network' };
  } catch {
    return { ok: false, code: 'network' };
  }
}
