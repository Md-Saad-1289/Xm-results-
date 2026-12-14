import crypto from 'crypto';

const FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const revokedTokens = new Map<string, number>(); // jti -> exp timestamp

function getSigningSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : FALLBACK_SESSION_SECRET;
}

/**
 * Normalizes a mobile number by stripping whitespace, dashes, and parentheses,
 * converting Bangladesh country code (+880 / 880) to local 01XXXXXXXXX format,
 * and validating 10-15 digits.
 */
export function normalizeMobileNo(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;

  if (cleaned.startsWith('+8801') && cleaned.length === 14) {
    cleaned = '0' + cleaned.slice(4);
  } else if (cleaned.startsWith('8801') && cleaned.length === 13) {
    cleaned = '0' + cleaned.slice(3);
  }

  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1);
    if (!/^\d{10,15}$/.test(digits)) return null;
    return `+${digits}`;
  }

  if (!/^\d{10,15}$/.test(cleaned)) return null;
  return cleaned;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const expected = Buffer.from(keyHex, 'hex');
    const actual = crypto.scryptSync(password, salt, 64);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

interface TokenPayload {
  userId: string;
  tv: number;
  jti: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf-8');
}

export function signAuthToken(userId: string, tokenVersion = 0): string {
  const now = Date.now();
  const payload: TokenPayload = {
    userId,
    tv: tokenVersion,
    jti: crypto.randomBytes(16).toString('hex'),
    iat: now,
    exp: now + TOKEN_TTL_MS
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyAuthToken(token: string): { userId: string; tokenVersion: number; jti: string; exp: number } | null {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as TokenPayload;
    if (!parsed || typeof parsed.userId !== 'string' || typeof parsed.jti !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    if (revokedTokens.has(parsed.jti)) {
      return null;
    }
    const tokenVersion = typeof parsed.tv === 'number' && Number.isFinite(parsed.tv) ? parsed.tv : 0;
    return { userId: parsed.userId, tokenVersion, jti: parsed.jti, exp: parsed.exp };
  } catch {
    return null;
  }
}

export function revokeAuthToken(jti: string, exp: number): void {
  const now = Date.now();
  for (const [key, tokenExp] of revokedTokens.entries()) {
    if (tokenExp < now) {
      revokedTokens.delete(key);
    }
  }
  revokedTokens.set(jti, exp);
}

export const AUTH_COOKIE_NAME = 'xm_session';
const TOKEN_TTL_SECONDS = Math.floor(TOKEN_TTL_MS / 1000);

export function parseCookies(cookieHeader: unknown): Record<string, string> {
  if (typeof cookieHeader !== 'string' || !cookieHeader) return {};
  const cookies: Record<string, string> = {};
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function buildSessionCookieHeader(token: string): string {
  return `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=${TOKEN_TTL_SECONDS}; SameSite=None; Secure; Partitioned`;
}

export function buildClearSessionCookieHeader(): string {
  return `${AUTH_COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0; SameSite=None; Secure; Partitioned`;
}
