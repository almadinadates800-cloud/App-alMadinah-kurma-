export interface AdminSession {
  username: string;
  signedInAt: number;
}

interface StoredAdminCredential {
  usernameNormalized: string;
  usernameDisplay: string;
  saltHex: string;
  hashHex: string;
  iterations: number;
  createdAt: number;
}

const CREDENTIAL_KEY = 'almadina_admin_cred_v1';
const SESSION_KEY = 'almadina_admin_session_v1';
const PBKDF2_ITERATIONS = 100000;

const sessionListeners = new Set<(session: AdminSession | null) => void>();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePasswordHash(
  password: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

function readStoredCredential(): StoredAdminCredential | null {
  try {
    const raw = localStorage.getItem(CREDENTIAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAdminCredential>;
    if (
      typeof parsed.usernameNormalized === 'string' &&
      typeof parsed.usernameDisplay === 'string' &&
      typeof parsed.saltHex === 'string' &&
      typeof parsed.hashHex === 'string' &&
      typeof parsed.iterations === 'number'
    ) {
      return parsed as StoredAdminCredential;
    }
    return null;
  } catch {
    return null;
  }
}

export function hasAdminAccount(): boolean {
  return readStoredCredential() !== null;
}

export function getCurrentAdminSession(): AdminSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminSession>;
    if (typeof parsed.username === 'string' && typeof parsed.signedInAt === 'number') {
      return parsed as AdminSession;
    }
    return null;
  } catch {
    return null;
  }
}

function notifySessionListeners() {
  const current = getCurrentAdminSession();
  sessionListeners.forEach((cb) => cb(current));
}

function setSession(username: string): AdminSession {
  const session: AdminSession = {
    username,
    signedInAt: Date.now(),
  };
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
  notifySessionListeners();
  return session;
}

export function subscribeAdminSession(cb: (session: AdminSession | null) => void): () => void {
  sessionListeners.add(cb);
  cb(getCurrentAdminSession());

  const onStorage = (e: StorageEvent) => {
    if (e.key === SESSION_KEY || e.key === CREDENTIAL_KEY) {
      cb(getCurrentAdminSession());
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    sessionListeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

export async function registerAdminAccount(
  username: string,
  password: string
): Promise<AdminSession> {
  const display = username.trim();
  const normalized = display.toLowerCase();

  if (display.length < 3 || display.length > 40) {
    throw new Error('Username minimal 3 karakter dan maksimal 40 karakter.');
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(display)) {
    throw new Error('Username hanya boleh huruf, angka, titik, garis bawah, atau strip.');
  }
  if (password.length < 6) {
    throw new Error('Password minimal 6 karakter.');
  }

  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const hashHex = await derivePasswordHash(password, salt, PBKDF2_ITERATIONS);

  const cred: StoredAdminCredential = {
    usernameNormalized: normalized,
    usernameDisplay: display,
    saltHex: bytesToHex(salt),
    hashHex,
    iterations: PBKDF2_ITERATIONS,
    createdAt: Date.now(),
  };

  localStorage.setItem(CREDENTIAL_KEY, JSON.stringify(cred));
  return setSession(display);
}

export async function loginAdminAccount(
  username: string,
  password: string
): Promise<AdminSession> {
  const cred = readStoredCredential();
  if (!cred) {
    throw new Error('Belum ada akun admin yang dibuat.');
  }
  const normalized = username.trim().toLowerCase();
  if (!normalized || !password) {
    throw new Error('Mohon isi username dan password.');
  }

  const salt = hexToBytes(cred.saltHex);
  const candidateHash = await derivePasswordHash(password, salt, cred.iterations);
  const usernameMatches = normalized === cred.usernameNormalized;
  const passwordMatches = constantTimeEqualHex(candidateHash, cred.hashHex);

  if (!usernameMatches || !passwordMatches) {
    throw new Error('Username atau password salah.');
  }

  return setSession(cred.usernameDisplay);
}

export async function updateAdminCredentials(
  currentPassword: string,
  newUsername: string,
  newPassword: string
): Promise<AdminSession> {
  const cred = readStoredCredential();
  if (!cred) {
    throw new Error('Akun admin belum ditemukan.');
  }
  if (!currentPassword) {
    throw new Error('Masukkan password lama terlebih dahulu.');
  }

  const oldSalt = hexToBytes(cred.saltHex);
  const oldCandidate = await derivePasswordHash(currentPassword, oldSalt, cred.iterations);
  if (!constantTimeEqualHex(oldCandidate, cred.hashHex)) {
    throw new Error('Password lama tidak sesuai.');
  }

  const display = newUsername.trim() || cred.usernameDisplay;
  if (display.length < 3 || display.length > 40) {
    throw new Error('Username baru minimal 3 karakter dan maksimal 40 karakter.');
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(display)) {
    throw new Error('Username hanya boleh huruf, angka, titik, garis bawah, atau strip.');
  }
  const targetPassword = newPassword ? newPassword : currentPassword;
  if (targetPassword.length < 6) {
    throw new Error('Password baru minimal 6 karakter.');
  }

  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const hashHex = await derivePasswordHash(targetPassword, salt, PBKDF2_ITERATIONS);

  const nextCred: StoredAdminCredential = {
    usernameNormalized: display.toLowerCase(),
    usernameDisplay: display,
    saltHex: bytesToHex(salt),
    hashHex,
    iterations: PBKDF2_ITERATIONS,
    createdAt: cred.createdAt,
  };

  localStorage.setItem(CREDENTIAL_KEY, JSON.stringify(nextCred));
  return setSession(display);
}

export function logoutAdminSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore storage errors
  }
  notifySessionListeners();
}
