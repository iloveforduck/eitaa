const PASSCODE_KEY = 'eitaaos_passcode_v1';

interface StoredPasscode {
  salt: string;
  hash: string;
  length: 4 | 6;
  updatedAt: number;
}

function fallbackHash(input: string): string {
  // Deterministic non-crypto fallback only for environments without crypto.subtle
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

async function digestPin(pin: string, salt: string): Promise<string> {
  const value = `${salt}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(value);
    const buf = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return fallbackHash(value);
}

function readStored(): StoredPasscode | null {
  try {
    const raw = localStorage.getItem(PASSCODE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPasscode;
    if (parsed?.salt && parsed?.hash && (parsed.length === 4 || parsed.length === 6)) {
      return parsed;
    }
  } catch {}
  return null;
}

export function getPasscodeInfo(): { enabled: boolean; length: 4 | 6 } {
  const stored = readStored();
  if (!stored) return { enabled: false, length: 4 };
  return { enabled: true, length: stored.length };
}

export async function savePasscode(pin: string): Promise<boolean> {
  const clean = pin.replace(/\D/g, '');
  if (clean.length !== 4 && clean.length !== 6) return false;
  const salt =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const hash = await digestPin(clean, salt);
  const data: StoredPasscode = {
    salt,
    hash,
    length: clean.length as 4 | 6,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(PASSCODE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export async function verifyPasscode(pin: string): Promise<boolean> {
  const stored = readStored();
  if (!stored) return true;
  const clean = pin.replace(/\D/g, '');
  const hash = await digestPin(clean, stored.salt);
  return hash === stored.hash;
}

export function removePasscode(): void {
  try {
    localStorage.removeItem(PASSCODE_KEY);
  } catch {}
}
