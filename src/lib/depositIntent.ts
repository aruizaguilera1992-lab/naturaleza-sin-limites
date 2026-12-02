// A stable, unguessable capability for one exact payload. No contact data is stored.
const KEY_RE = /^[0-9a-f]{64}$/;
const newRecoveryKey = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
export interface SavedDepositIntent { id: string; recoveryKey: string }
export function savedDepositIntent(eventId: string): SavedDepositIntent | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(`nsl-deposit-intent:${eventId}`) ?? 'null');
    return saved && typeof saved.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved.id)
      && typeof saved.recoveryKey === 'string' && KEY_RE.test(saved.recoveryKey)
      ? { id: saved.id, recoveryKey: saved.recoveryKey } : null;
  } catch { return null; }
}
export async function depositIntentId(payload: Record<string, unknown>): Promise<SavedDepositIntent> {
  const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(JSON.stringify(payload)))), n => n.toString(16).padStart(2, '0')).join('');
  const key = `nsl-deposit-intent:${String(payload.eventId)}`;
  const saved = sessionStorage.getItem(key);
  if (saved) {
    try {
      const prior = JSON.parse(saved);
      if (prior.fingerprint === fingerprint && typeof prior.id === 'string' && /^[0-9a-f-]{36}$/i.test(prior.id)
        && typeof prior.recoveryKey === 'string' && KEY_RE.test(prior.recoveryKey)) return { id: prior.id, recoveryKey: prior.recoveryKey };
    } catch { /* Replace malformed local data before submitting. */ }
  }
  const id = crypto.randomUUID();
  const recoveryKey = newRecoveryKey();
  // Failure is fatal: never submit a non-persisted key that a reload could lose.
  sessionStorage.setItem(key, JSON.stringify({ id, fingerprint, recoveryKey }));
  return { id, recoveryKey };
}
/** Drop an expired intent so the next attempt gets a fresh id. */
export function forgetDepositIntent(eventId: string): void {
  try { sessionStorage.removeItem(`nsl-deposit-intent:${eventId}`); } catch { /* storage unavailable */ }
}
