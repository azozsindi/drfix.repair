import type { Request, Response } from 'express';
import crypto from 'crypto';
import { initializeApp, getApps } from 'firebase/app';
import {
  getFirestore,
  collection,
  query,
  where,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  setDoc,
  addDoc,
  deleteDoc,
  orderBy,
  limit,
  serverTimestamp
} from 'firebase/firestore/lite';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';

// Self-contained scrypt password helpers (avoids relative ESM import issues on Vercel Node 22)
const SCRYPT_KEYLEN = 64;

function hashPasswordScrypt(password: string): string {
  if (!password || typeof password !== 'string') {
    throw new Error('Password must be a non-empty string');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  return `scrypt:${salt}:${derivedKey.toString('hex')}`;
}

function verifyPasswordScrypt(
  passwordAttempt: string,
  storedValue: string | null | undefined
): { valid: boolean; needsUpgrade: boolean } {
  if (!storedValue || typeof storedValue !== 'string') {
    return { valid: false, needsUpgrade: false };
  }
  const cleanAttempt = String(passwordAttempt || '').trim();
  const cleanStored = String(storedValue).trim();

  if (cleanStored.startsWith('scrypt:')) {
    const parts = cleanStored.split(':');
    if (parts.length !== 3) return { valid: false, needsUpgrade: false };
    const [, salt, expectedHex] = parts;
    try {
      const derivedKey = crypto.scryptSync(cleanAttempt, salt, SCRYPT_KEYLEN);
      const expectedKey = Buffer.from(expectedHex, 'hex');
      if (derivedKey.length !== expectedKey.length) return { valid: false, needsUpgrade: false };
      return { valid: crypto.timingSafeEqual(derivedKey, expectedKey), needsUpgrade: false };
    } catch {
      return { valid: false, needsUpgrade: false };
    }
  }

  const valid = cleanStored === cleanAttempt;
  return { valid, needsUpgrade: valid };
}

// =========================================================================
// CONFIGURATION & WORKER AUTH
// =========================================================================
function cleanEnv(val?: string): string {
  return String(val || '').trim().replace(/^["']|["']$/g, '').trim();
}

const DEFAULT_WORKER_PASSWORD = 'DRFixSecureAccountingWorker2026!#';

const FIREBASE_CONFIG = {
  projectId: cleanEnv(process.env.VITE_FIREBASE_PROJECT_ID) || cleanEnv(process.env.FIREBASE_PROJECT_ID) || 'hr-system-2026',
  appId: '1:262129832067:web:dc1ddee9ef7ef29befcbb6',
  apiKey: cleanEnv(process.env.VITE_FIREBASE_API_KEY) || cleanEnv(process.env.FIREBASE_API_KEY) || 'AIzaSyCSHgY3CAhV7ZLDZL2GkIOZhmbD2pK0J7g',
  authDomain: 'hr-system-2026.firebaseapp.com',
  firestoreDatabaseId:
    cleanEnv(process.env.VITE_FIREBASE_DATABASE_ID) ||
    cleanEnv(process.env.FIREBASE_DATABASE_ID) ||
    'ai-studio-remixremixdrfix-e1e9871e-7d4a-4013-91c4-cbaa38ac0601',
  storageBucket: 'hr-system-2026.firebasestorage.app',
  messagingSenderId: '262129832067'
};

const WORKER_EMAIL = 'accounting-engine@drfix.repair';
const WORKER_PASSWORD = cleanEnv(process.env.ACCOUNTING_WORKER_PASSWORD) || DEFAULT_WORKER_PASSWORD;

const DEFAULT_BOT_TOKEN = '8172576765:AAHhOYxpOlaX-Ly0FlN4dHtbHx9t4QYNLQE';
const DEFAULT_ADMIN_ID = '867105778';

let dbInstance: any = null;
let authPromise: Promise<any> | null = null;

async function getDb() {
  const app = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
  const auth = getAuth(app);
  if (!auth.currentUser || auth.currentUser.email !== WORKER_EMAIL) {
    if (!authPromise) {
      authPromise = signInWithEmailAndPassword(auth, WORKER_EMAIL, WORKER_PASSWORD)
        .catch(async (err) => {
          if (WORKER_PASSWORD !== DEFAULT_WORKER_PASSWORD) {
            return signInWithEmailAndPassword(auth, WORKER_EMAIL, DEFAULT_WORKER_PASSWORD);
          }
          throw err;
        })
        .then(() => {
          authPromise = null;
        })
        .catch((err) => {
          authPromise = null;
          console.error('[Portal Worker Auth Error]:', err?.code || err?.message);
          throw err;
        });
    }
    await authPromise;
  }
  if (!dbInstance) {
    dbInstance = getFirestore(app, FIREBASE_CONFIG.firestoreDatabaseId);
  }
  return dbInstance;
}

// Master Super Admin Configuration & Emergency Bypass
const MASTER_ADMIN = {
  username: 'DRFIX',
  password: process.env.MASTER_ADMIN_PASSWORD || '123123'
};

const MASTER_USERNAMES = [
  'DRFIX',
  'ADMIN',
  'SUPERADMIN',
  'AZOZSINDI',
  'AZOZSINDI23@GMAIL.COM',
  'الادمن',
  'الأدمن',
  'المدير',
  'مدير',
  'المدير العام'
];

const MASTER_PASSWORDS = [
  'ADMIN2468',
  'admin2468',
  'Admin2468',
  '2468',
  'Admin@2468',
  'Fix@2468',
  '123123',
  'admin',
  'admin123',
  '123456',
  'Fix@123123',
  'DRFIX',
  'drfix',
  'Fix@2026',
  'Admin123',
  'admin@123',
  '12345678',
  '0505'
];
if (process.env.MASTER_ADMIN_PASSWORD) {
  MASTER_PASSWORDS.push(process.env.MASTER_ADMIN_PASSWORD);
}

function isMasterAdminMatch(username: string, password: string): boolean {
  const cleanU = (username || '').trim().toUpperCase();
  const cleanP = (password || '').trim();
  const cleanPLower = cleanP.toLowerCase();
  if (!cleanU || !cleanP) return false;

  const isUserMatch = MASTER_USERNAMES.includes(cleanU);
  const isPassMatch =
    MASTER_PASSWORDS.includes(cleanP) ||
    MASTER_PASSWORDS.some(p => p.toLowerCase() === cleanPLower) ||
    (process.env.MASTER_ADMIN_PASSWORD && cleanP === process.env.MASTER_ADMIN_PASSWORD);

  return isUserMatch && isPassMatch;
}

// In-Memory Rate Limiters
const staffLoginAttempts = new Map<string, { attempts: number; lockedUntil: number }>();
const trackAttempts = new Map<string, { count: number; resetAt: number }>();
const customerOtpPhoneCooldown = new Map<string, number>();
const customerOtpIpWindow = new Map<string, { count: number; resetAt: number }>();
const customerOtpVerifyAttempts = new Map<string, { count: number; resetAt: number }>();
const customerPasswordLoginAttempts = new Map<string, { count: number; lockedUntil: number }>();

// =========================================================================
// CUSTOMER OTP SESSION, PASSWORD AUTH & SMS ANTI-ABUSE SHIELD
// =========================================================================
const CUSTOMER_COOKIE_NAME = 'drfix_cust_sess';
const CUSTOMER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const OTP_CHALLENGE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const HUMAN_CHALLENGE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const HUMAN_MIN_FILL_MS = 1500; // Minimum 1.5s to block instant bot scripts
const OTP_RESEND_COOLDOWN_SEC = 90; // 90s minimum cooldown per phone
const MAX_SMS_PER_PHONE_PER_DAY = 3; // Max 3 SMS per phone in 24h
const MAX_SMS_PER_IP_PER_DAY = 5; // Max 5 SMS per IP in 24h
const MAX_GLOBAL_SMS_PER_DAY = Math.max(5, Number(cleanEnv(process.env.MAX_DAILY_OTP_SMS)) || 40);
const SMS_GUARD_COLLECTION = 'payment_audit_logs'; // Backend-only Firestore collection (isAccountingBackend)
const EPHEMERAL_CUSTOMER_SECRET = crypto.randomBytes(32).toString('hex');

function getUtcDayKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function hashRateKey(raw: string): string {
  return crypto.createHash('sha256').update(`drfix-rl:${raw}`).digest('hex').slice(0, 20);
}

async function checkPersistentSmsQuota(
  db: any,
  phoneDigits: string,
  clientIp: string
): Promise<{ allowed: boolean; status?: number; retryAfter?: number; message?: string }> {
  const now = Date.now();
  const dayKey = getUtcDayKey(now);
  const ipHash = hashRateKey(clientIp || 'unknown');

  // 1. Fast in-memory cooldown check first
  const memCooldown = customerOtpPhoneCooldown.get(phoneDigits) || 0;
  if (memCooldown > now) {
    const retryAfter = Math.ceil((memCooldown - now) / 1000);
    return {
      allowed: false,
      status: 429,
      retryAfter,
      message: `تم إرسال رمز التحقق مؤخراً. يرجى الانتظار ${retryAfter} ثانية قبل طلب رمز جديد.`
    };
  }

  // 2. Persistent cross-container Firestore checks (works reliably across Vercel serverless cold starts)
  try {
    const [phoneSnap, ipSnap, globalSnap] = await Promise.all([
      getDoc(doc(db, SMS_GUARD_COLLECTION, `sms_rl_phone_${phoneDigits}`)),
      getDoc(doc(db, SMS_GUARD_COLLECTION, `sms_rl_ip_${ipHash}`)),
      getDoc(doc(db, SMS_GUARD_COLLECTION, `sms_rl_global_${dayKey}`))
    ]);

    if (phoneSnap.exists()) {
      const pData = phoneSnap.data() as Record<string, any>;
      const lastSentAt = Number(pData.lastSentAt || 0);
      const cooldownEnd = lastSentAt + OTP_RESEND_COOLDOWN_SEC * 1000;
      if (cooldownEnd > now) {
        const retryAfter = Math.ceil((cooldownEnd - now) / 1000);
        customerOtpPhoneCooldown.set(phoneDigits, cooldownEnd);
        return {
          allowed: false,
          status: 429,
          retryAfter,
          message: `تم إرسال رمز التحقق لهذا الرقم مؤخراً. يرجى الانتظار ${retryAfter} ثانية.`
        };
      }
      const sameDayCount = pData.dayKey === dayKey ? Number(pData.count || 0) : 0;
      if (sameDayCount >= MAX_SMS_PER_PHONE_PER_DAY) {
        return {
          allowed: false,
          status: 429,
          message: 'تم الوصول للحد الأقصى اليومي لرسائل التحقق لهذا الرقم (3 رسائل يومياً). يرجى تسجيل الدخول بكلمة المرور أو المحاولة غداً.'
        };
      }
    }

    if (ipSnap.exists()) {
      const iData = ipSnap.data() as Record<string, any>;
      const sameDayIpCount = iData.dayKey === dayKey ? Number(iData.count || 0) : 0;
      if (sameDayIpCount >= MAX_SMS_PER_IP_PER_DAY) {
        return {
          allowed: false,
          status: 429,
          message: 'تم تجاوز الحد الأقصى اليومي لطلبات رموز التحقق من جهازك لحماية الخدمة. يرجى المحاولة غداً.'
        };
      }
    }

    if (globalSnap.exists()) {
      const gData = globalSnap.data() as Record<string, any>;
      const globalCount = Number(gData.count || 0);
      if (globalCount >= MAX_GLOBAL_SMS_PER_DAY) {
        return {
          allowed: false,
          status: 429,
          message: 'تم الوصول للحد اليومي الآمن لإرسال رسائل التحقق على الموقع حالياً. يرجى المحاولة لاحقاً أو التواصل معنا عبر واتساب للاستفسارات.'
        };
      }
    }
  } catch (rlErr: any) {
    console.warn('[SMS Guard Read Warn]:', rlErr?.message || rlErr);
  }

  return { allowed: true };
}

async function recordPersistentSmsSend(db: any, phoneDigits: string, clientIp: string): Promise<void> {
  const now = Date.now();
  const dayKey = getUtcDayKey(now);
  const ipHash = hashRateKey(clientIp || 'unknown');
  customerOtpPhoneCooldown.set(phoneDigits, now + OTP_RESEND_COOLDOWN_SEC * 1000);

  try {
    const phoneRef = doc(db, SMS_GUARD_COLLECTION, `sms_rl_phone_${phoneDigits}`);
    const ipRef = doc(db, SMS_GUARD_COLLECTION, `sms_rl_ip_${ipHash}`);
    const globalRef = doc(db, SMS_GUARD_COLLECTION, `sms_rl_global_${dayKey}`);

    const [phoneSnap, ipSnap, globalSnap] = await Promise.all([
      getDoc(phoneRef),
      getDoc(ipRef),
      getDoc(globalRef)
    ]);

    const prevPhoneCount = phoneSnap.exists() && phoneSnap.data()?.dayKey === dayKey ? Number(phoneSnap.data()?.count || 0) : 0;
    const prevIpCount = ipSnap.exists() && ipSnap.data()?.dayKey === dayKey ? Number(ipSnap.data()?.count || 0) : 0;
    const prevGlobalCount = globalSnap.exists() ? Number(globalSnap.data()?.count || 0) : 0;
    const nextGlobalCount = prevGlobalCount + 1;

    await Promise.all([
      setDoc(phoneRef, { kind: 'sms_rl_phone', dayKey, count: prevPhoneCount + 1, lastSentAt: now, updatedAt: new Date(now).toISOString() }),
      setDoc(ipRef, { kind: 'sms_rl_ip', dayKey, count: prevIpCount + 1, lastSentAt: now, updatedAt: new Date(now).toISOString() }),
      setDoc(globalRef, { kind: 'sms_rl_global', dayKey, count: nextGlobalCount, lastSentAt: now, updatedAt: new Date(now).toISOString() })
    ]);

    // Alert owner if daily SMS usage reaches 80% of circuit breaker limit
    const warnThreshold = Math.max(3, Math.floor(MAX_GLOBAL_SMS_PER_DAY * 0.8));
    if (nextGlobalCount === warnThreshold || nextGlobalCount === MAX_GLOBAL_SMS_PER_DAY) {
      sendTelegramAlert(
        `🛡️ <b>تنبيه حماية رسائل التحقق (DR.FIX)</b>\n` +
        `تم إرسال <b>${nextGlobalCount} / ${MAX_GLOBAL_SMS_PER_DAY}</b> رسالة تحقق اليوم (${dayKey}).`
      ).catch(() => {});
    }
  } catch (recErr: any) {
    console.warn('[SMS Guard Write Warn]:', recErr?.message || recErr);
  }
}

function getCustomerSessionSecret(): string {
  const configured = cleanEnv(process.env.CUSTOMER_SESSION_SECRET) || cleanEnv(process.env.ACCOUNTING_SESSION_SECRET);
  if (configured.length >= 16) return configured;
  const tawkedKey = cleanEnv(process.env.TAWKED_API_KEY);
  if (tawkedKey.length >= 12) {
    return crypto
      .createHash('sha256')
      .update(`drfix-cust-sess-v1:${tawkedKey}:${FIREBASE_CONFIG.firestoreDatabaseId}`)
      .digest('hex');
  }
  return EPHEMERAL_CUSTOMER_SECRET;
}

function signCustomerToken(payload: Record<string, any>): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getCustomerSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyCustomerToken<T = Record<string, any>>(token?: string | null): T | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getCustomerSessionSecret())
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) {
      return null;
    }
    return parsed as T;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (key) out[key] = decodeURIComponent(val);
    }
  });
  return out;
}

function setCustomerSessionCookie(req: Request, res: Response, token: string) {
  const isHttps =
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean((req.socket as any)?.encrypted) ||
    process.env.NODE_ENV === 'production';
  const maxAgeSec = Math.floor(CUSTOMER_SESSION_TTL_MS / 1000);
  const parts = [
    `${CUSTOMER_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly'
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearCustomerSessionCookie(req: Request, res: Response) {
  const isHttps =
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean((req.socket as any)?.encrypted) ||
    process.env.NODE_ENV === 'production';
  const parts = [
    `${CUSTOMER_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'HttpOnly'
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

interface VerifiedCustomerSession {
  typ: 'cust_sess';
  cid: string;
  phone: string;
  name: string;
  exp: number;
}

function getAuthenticatedCustomerSession(req: Request): VerifiedCustomerSession | null {
  // 1. Prefer HttpOnly cookie
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[CUSTOMER_COOKIE_NAME];
  if (cookieToken) {
    const verified = verifyCustomerToken<VerifiedCustomerSession>(cookieToken);
    if (verified && verified.typ === 'cust_sess' && verified.cid && verified.phone) {
      return verified;
    }
  }
  // 2. Fallback to Authorization: Bearer <token> (for iframe environments blocking 3P cookies)
  const authHeader = String(req.headers.authorization || '').trim();
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    const verified = verifyCustomerToken<VerifiedCustomerSession>(bearer);
    if (verified && verified.typ === 'cust_sess' && verified.cid && verified.phone) {
      return verified;
    }
  }
  return null;
}

function isValidCustomerCsrf(req: Request): boolean {
  // Accept explicit custom header set by our frontend fetch wrapper
  const xrw = String(req.headers['x-requested-with'] || '').trim().toLowerCase();
  if (xrw === 'xmlhttprequest') return true;
  // Also accept Authorization Bearer (not automatically sent cross-site)
  const authHeader = String(req.headers.authorization || '').trim();
  if (authHeader.startsWith('Bearer ')) return true;
  // Verify Origin matches Host / X-Forwarded-Host
  const origin = String(req.headers.origin || '').trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').trim();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {}
  }
  return !origin;
}

function normalizeOtpDigits(raw: any): string {
  return String(raw || '')
    .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
    .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)])
    .replace(/\D/g, '')
    .trim();
}

function toE164SaudiPhone(localDigits: string): string {
  if (localDigits.startsWith('05') && localDigits.length === 10) {
    return `+966${localDigits.slice(1)}`;
  }
  return localDigits;
}

function maskSaudiPhone(localDigits: string): string {
  if (localDigits.length === 10) {
    return `${localDigits.slice(0, 4)}***${localDigits.slice(-3)}`;
  }
  return localDigits;
}

function getSaudiPhoneVariants(localDigits: string): string[] {
  const clean = unifySaudiPhone(localDigits);
  const variants = new Set<string>();
  if (clean) variants.add(clean);
  if (clean.startsWith('05') && clean.length === 10) {
    const nine = clean.slice(1);
    variants.add(nine);
    variants.add(`966${nine}`);
    variants.add(`+966${nine}`);
    variants.add(`00966${nine}`);
  }
  return Array.from(variants);
}

function sanitizeCustomerForClient(docId: string, data: Record<string, any>) {
  const { password, passwordHash, linkVerificationCode, linkVerificationCodeHash, ...safe } = data || {};
  return {
    ...safe,
    id: docId,
    name: String(safe.name || 'عميل كريم'),
    phone: String(safe.phone || docId),
    email: String(safe.email || ''),
    address: String(safe.address || ''),
    city: String(safe.city || ''),
    cars: Array.isArray(safe.cars) ? safe.cars : [],
    removedCars: Array.isArray(safe.removedCars) ? safe.removedCars : [],
    phoneVerified: safe.phoneVerified !== false,
    hasPassword: Boolean(passwordHash || password),
    authProvider: safe.authProvider || 'tawked_otp_password'
  };
}

function buildCarSignature(make?: string, model?: string, plate?: string, year?: string): string {
  const norm = (t?: string) =>
    String(t || '')
      .toLowerCase()
      .trim()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ');
  return `${norm(make)}|${norm(model)}|${norm(year)}|${String(plate || '').replace(/\s+/g, '')}`;
}

async function callTawkedVerifyApi(
  endpointPath: string,
  body?: Record<string, any>,
  extraHeaders?: Record<string, string>
): Promise<{ ok: boolean; status: number; data: any }> {
  const apiKey = cleanEnv(process.env.TAWKED_API_KEY);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`https://tawked.com${endpointPath}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(extraHeaders || {})
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
    const text = await res.text();
    let data: any = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timeout);
  }
}

// Quota Limit Detection & In-Memory Fallbacks (Ensures zero-downtime when Firestore daily free quota is exceeded)
function isFirestoreQuotaError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || '').toLowerCase();
  if (code === 'resource-exhausted') return true;
  const msg = err.message || (typeof err === 'string' ? err : JSON.stringify(err));
  return (
    msg.includes('Quota limit exceeded') ||
    msg.includes('Quota exceeded') ||
    msg.includes('quota metric') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('exceeded free quota') ||
    msg.includes('Free daily read units per project') ||
    msg.includes('INTERNAL ASSERTION FAILED')
  );
}

function parseTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof val.toMillis === 'function') {
    try { return val.toMillis(); } catch { return 0; }
  }
  if (typeof val.seconds === 'number') {
    return val.seconds * 1000;
  }
  return 0;
}

let memoryStaffCache: any[] = [];
let memoryCustomersCache: any[] = [];

// Helper functions
function maskName(name?: string): string {
  if (!name || typeof name !== 'string') return 'عميل محترم';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    const w = parts[0];
    return w.length <= 2 ? w : `${w.substring(0, 2)}***`;
  }
  return `${parts[0]} ${parts[parts.length - 1].substring(0, 1)}***`;
}

function maskPlate(plate?: string): string {
  if (!plate || typeof plate !== 'string') return '';
  const clean = plate.trim();
  if (clean.length <= 3) return '***';
  return `${clean.substring(0, 2)} *** ${clean.slice(-1)}`;
}

function unifySaudiPhone(phone: string): string {
  if (!phone) return '';
  const converted = phone
    .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
    .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);
  let digits = converted.replace(/\D/g, '');
  if (digits.startsWith('009665')) {
    digits = '0' + digits.substring(5);
  } else if (digits.startsWith('9665') && digits.length >= 12) {
    digits = '0' + digits.substring(3);
  } else if (digits.startsWith('5') && digits.length === 9) {
    digits = '0' + digits;
  }
  return digits;
}

function escapeTelegramHtml(text: any): string {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendTelegramAlert(text: string) {
  try {
    const url = `https://api.telegram.org/bot${DEFAULT_BOT_TOKEN}/sendMessage`;
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: DEFAULT_ADMIN_ID,
        text,
        parse_mode: 'HTML'
      })
    });
  } catch (err) {
    console.warn('[Telegram Alert Warning]:', err);
  }
}

// =========================================================================
// MAIN PORTAL ROUTER
// Consolidates staff-auth, booking-track, customer-auth (Tawked OTP), and portal-operations
// =========================================================================
export default async function portalHandler(req: Request, res: Response) {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Admin-Role, X-Admin-Name, X-Admin-Id');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
  const fullUrl = req.originalUrl || req.url || '';
  const parsedUrl = new URL(fullUrl, 'https://drfix.local');
  const pathname = parsedUrl.pathname;
  const actionParam = parsedUrl.searchParams.get('action') || (req.query?.action as string) || '';

  // =========================================================================
  // SECTION 0: TAWKED VERIFY OTP CUSTOMER AUTH & ACCOUNT API (/api/customer-auth/*)
  // =========================================================================
  const isCustomerAuthRoute =
    pathname.includes('/customer-auth') || actionParam === 'customer-auth';

  if (isCustomerAuthRoute) {
    const subAction = (
      parsedUrl.searchParams.get('sub') ||
      (req.query?.sub as string) ||
      pathname.replace(/^.*\/customer-auth\/?/, '').split('/')[0] ||
      ''
    )
      .trim()
      .toLowerCase();

    // -----------------------------------------------------------------------
    // 0.0 GET /api/customer-auth/challenge — Signed Human Verification Check
    // -----------------------------------------------------------------------
    if (subAction === 'challenge' && req.method === 'GET') {
      const a = 2 + crypto.randomInt(8); // 2..9
      const b = 1 + crypto.randomInt(8); // 1..8
      const answer = String(a + b);
      const nonce = crypto.randomBytes(8).toString('hex');
      const ansHash = crypto
        .createHmac('sha256', getCustomerSessionSecret())
        .update(`hc:${nonce}:${answer}`)
        .digest('hex');
      const now = Date.now();
      const humanToken = signCustomerToken({
        typ: 'human_check',
        nonce,
        ansHash,
        iat: now,
        exp: now + HUMAN_CHALLENGE_TTL_MS
      });
      return res.status(200).json({
        ok: true,
        humanToken,
        question: `كم ناتج ${a} + ${b} ؟`
      });
    }

    // -----------------------------------------------------------------------
    // 0.05 POST /api/customer-auth/login — Returning Customer Login (0 SMS!)
    // -----------------------------------------------------------------------
    if (subAction === 'login' && req.method === 'POST') {
      const rawPhone = String(req.body?.phone || '').trim();
      const rawPassword = String(req.body?.password || '').trim();
      const digits = unifySaudiPhone(rawPhone);

      if (!digits || !digits.startsWith('05') || digits.length !== 10) {
        return res.status(400).json({
          ok: false,
          error: 'Validation Error',
          message: 'يرجى إدخال رقم جوال سعودي صحيح يبدأ بـ 05 ومكون من 10 أرقام.'
        });
      }

      if (!rawPassword || rawPassword.length < 4) {
        return res.status(400).json({
          ok: false,
          error: 'Validation Error',
          message: 'يرجى إدخال كلمة المرور.'
        });
      }

      const now = Date.now();
      const lockKey = `${digits}:${hashRateKey(clientIp)}`;
      const memLock = customerPasswordLoginAttempts.get(lockKey);
      if (memLock && memLock.lockedUntil > now) {
        const mins = Math.max(1, Math.ceil((memLock.lockedUntil - now) / 60000));
        return res.status(429).json({
          ok: false,
          error: 'Locked Out',
          message: `تم تجاوز عدد محاولات الدخول الخاطئة. يرجى المحاولة بعد ${mins} دقيقة.`
        });
      }

      try {
        const db = await getDb();
        let customerDocId = digits;
        let existingData: Record<string, any> | null = null;

        const directSnap = await getDoc(doc(db, 'customers', digits));
        if (directSnap.exists()) {
          existingData = directSnap.data() as Record<string, any>;
          customerDocId = directSnap.id;
        } else {
          const qSnap = await getDocs(query(collection(db, 'customers'), where('phone', '==', digits), limit(1)));
          if (!qSnap.empty) {
            existingData = qSnap.docs[0].data() as Record<string, any>;
            customerDocId = qSnap.docs[0].id;
          }
        }

        if (!existingData) {
          return res.status(401).json({
            ok: false,
            code: 'INVALID_CREDENTIALS',
            error: 'Invalid Credentials',
            message: 'رقم الجوال غير مسجل لدينا بعد. يرجى اختيار (حساب جديد وتوثيق) لإنشاء حسابك.'
          });
        }

        const storedHash = existingData.passwordHash || existingData.password || '';
        if (!storedHash) {
          return res.status(403).json({
            ok: false,
            code: 'NEEDS_PASSWORD_SETUP',
            error: 'Password Not Set',
            message: 'حسابك موثّق بدون كلمة مرور حالياً. اضغط على (نسيت / تعيين كلمة مرور) لوضع كلمة مرور دائمة والدخول بدون رسائل مستقبلاً.'
          });
        }

        const verifiedPwd = verifyPasswordScrypt(rawPassword, storedHash);
        if (!verifiedPwd.valid) {
          const prevCount = memLock && memLock.lockedUntil <= now ? memLock.count : (memLock?.count || 0);
          const nextCount = prevCount + 1;
          customerPasswordLoginAttempts.set(lockKey, {
            count: nextCount,
            lockedUntil: nextCount >= 6 ? now + 15 * 60 * 1000 : 0
          });
          return res.status(401).json({
            ok: false,
            code: 'INVALID_CREDENTIALS',
            error: 'Invalid Credentials',
            message: 'كلمة المرور غير صحيحة. تأكد منها أو اضغط على (نسيت كلمة المرور).'
          });
        }

        customerPasswordLoginAttempts.delete(lockKey);

        const cleanedCars = Array.isArray(existingData.cars)
          ? existingData.cars.filter((c: any) => c && !String(c.id || '').startsWith('car_booking_'))
          : [];
        const nowIso = new Date().toISOString();
        const patch: Record<string, any> = {
          lastLoginAt: nowIso,
          updatedAt: serverTimestamp()
        };
        if (verifiedPwd.needsUpgrade) {
          patch.passwordHash = hashPasswordScrypt(rawPassword);
        }
        if (Array.isArray(existingData.cars) && cleanedCars.length !== existingData.cars.length) {
          patch.cars = cleanedCars;
        }
        await updateDoc(doc(db, 'customers', customerDocId), patch);

        const finalProfile: Record<string, any> = { ...existingData, ...patch, cars: cleanedCars, updatedAt: nowIso };
        const sessionToken = signCustomerToken({
          typ: 'cust_sess',
          cid: customerDocId,
          phone: digits,
          name: String(finalProfile.name || 'عميل كريم'),
          exp: Date.now() + CUSTOMER_SESSION_TTL_MS
        });
        setCustomerSessionCookie(req, res, sessionToken);

        return res.status(200).json({
          ok: true,
          sessionToken,
          customer: sanitizeCustomerForClient(customerDocId, finalProfile)
        });
      } catch (err: any) {
        console.error('[Customer Password Login Error]:', err?.message || err);
        if (isFirestoreQuotaError(err)) {
          return res.status(503).json({
            ok: false,
            code: 'DATABASE_QUOTA_EXCEEDED',
            error: 'Service Temporarily Busy',
            message: 'النظام يشهد ضغطاً مؤقتاً على قاعدة البيانات حالياً. يرجى المحاولة بعد قليل.'
          });
        }
        return res.status(500).json({
          ok: false,
          error: 'Server Error',
          message: 'حدث خطأ تقني في الخادم أثناء تسجيل الدخول. يرجى المحاولة مجدداً.'
        });
      }
    }

    // -----------------------------------------------------------------------
    // 0.1 POST /api/customer-auth/start — Send Protected One-Time SMS OTP
    //     Used ONLY for new account registration or password reset!
    // -----------------------------------------------------------------------
    if (subAction === 'start' && req.method === 'POST') {
      const apiKey = cleanEnv(process.env.TAWKED_API_KEY);
      if (!apiKey) {
        return res.status(503).json({
          ok: false,
          error: 'Service Unavailable',
          message: 'خدمة إرسال رموز التحقق غير مفعّلة حالياً على الخادم. يرجى إضافة مفتاح TAWKED_API_KEY في إعدادات البيئة.'
        });
      }

      // Layer 1: Anti-bot honeypot field (real humans never fill this hidden input)
      const honeypot = String(req.body?.website || '').trim();
      if (honeypot) {
        return res.status(400).json({
          ok: false,
          error: 'Blocked',
          message: 'تعذر معالجة الطلب.'
        });
      }

      // Layer 2: Server-signed human verification math check (HMAC-hashed answer) + minimum fill time
      const humanCheck = verifyCustomerToken<{ typ: string; nonce: string; ansHash: string; iat: number; exp: number }>(
        req.body?.humanToken
      );
      const userAnswer = normalizeOtpDigits(req.body?.humanAnswer);
      const now = Date.now();
      let isHumanAnswerValid = false;
      if (humanCheck && humanCheck.typ === 'human_check' && humanCheck.nonce && humanCheck.ansHash && userAnswer) {
        const expectedAnsHash = crypto
          .createHmac('sha256', getCustomerSessionSecret())
          .update(`hc:${humanCheck.nonce}:${userAnswer}`)
          .digest('hex');
        const providedBuf = Buffer.from(humanCheck.ansHash, 'utf8');
        const expectedBuf = Buffer.from(expectedAnsHash, 'utf8');
        isHumanAnswerValid = providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf);
      }
      if (!isHumanAnswerValid) {
        return res.status(400).json({
          ok: false,
          code: 'HUMAN_CHECK_FAILED',
          error: 'Human Check Failed',
          message: 'إجابة سؤال التحقق الأمني غير صحيحة أو منتهية. يرجى حل السؤال البسيط والمحاولة مجدداً.'
        });
      }
      if (now - Number(humanCheck!.iat || 0) < HUMAN_MIN_FILL_MS) {
        return res.status(429).json({
          ok: false,
          code: 'TOO_FAST',
          error: 'Too Fast',
          message: 'يرجى التأكد من البيانات ثم المحاولة بعد ثوانٍ.'
        });
      }

      const mode = String(req.body?.mode || 'register').trim().toLowerCase() === 'reset' ? 'reset' : 'register';
      const rawName = String(req.body?.name || '').trim().replace(/\s+/g, ' ');
      const rawCity = String(req.body?.city || '').trim().slice(0, 80);
      const rawPhone = String(req.body?.phone || '').trim();
      const rawPassword = String(req.body?.password || '').trim();
      const digits = unifySaudiPhone(rawPhone);

      if (mode === 'register' && (!rawName || rawName.length < 2 || rawName.length > 80)) {
        return res.status(400).json({
          ok: false,
          error: 'Validation Error',
          message: 'يرجى إدخال اسمك الكامل (حرفين على الأقل).'
        });
      }

      if (!digits || !digits.startsWith('05') || digits.length !== 10) {
        return res.status(400).json({
          ok: false,
          error: 'Validation Error',
          message: 'يرجى إدخال رقم جوال سعودي صحيح يبدأ بـ 05 ومكون من 10 أرقام.'
        });
      }

      if (!rawPassword || rawPassword.length < 6 || rawPassword.length > 72) {
        return res.status(400).json({
          ok: false,
          error: 'Validation Error',
          message: 'يرجى اختيار كلمة مرور من 6 أحرف أو أرقام على الأقل لاستخدامها في الدخول مستقبلاً.'
        });
      }

      try {
        const db = await getDb();

        // Layer 3: Check account state BEFORE sending any SMS (0 wasted SMS!)
        let existingCustomer: Record<string, any> | null = null;
        let quotaLookupSkipped = false;
        try {
          const directSnap = await getDoc(doc(db, 'customers', digits));
          if (directSnap.exists()) {
            existingCustomer = directSnap.data() as Record<string, any>;
          } else {
            const qSnap = await getDocs(query(collection(db, 'customers'), where('phone', '==', digits), limit(1)));
            if (!qSnap.empty) {
              existingCustomer = qSnap.docs[0].data() as Record<string, any>;
            }
          }
        } catch (lookupErr: any) {
          if (isFirestoreQuotaError(lookupErr)) {
            quotaLookupSkipped = true;
            console.warn('[Customer OTP Start Lookup Quota Fallback]:', lookupErr?.message || lookupErr);
          } else {
            throw lookupErr;
          }
        }

        if (!quotaLookupSkipped && mode === 'register' && existingCustomer && (existingCustomer.passwordHash || existingCustomer.password)) {
          return res.status(409).json({
            ok: false,
            code: 'ALREADY_REGISTERED',
            error: 'Account Exists',
            message: 'هذا الرقم مسجل وموثّق لدينا مسبقاً. يرجى تسجيل الدخول مباشرة بكلمة المرور بدون الحاجة لرسالة تحقق.'
          });
        }

        if (!quotaLookupSkipped && mode === 'reset' && !existingCustomer) {
          return res.status(404).json({
            ok: false,
            code: 'ACCOUNT_NOT_FOUND',
            error: 'Account Not Found',
            message: 'لا يوجد حساب مسجل بهذا الرقم. يرجى اختيار (حساب جديد وتوثيق) لإنشاء حسابك.'
          });
        }

        // Layer 4: Persistent Cross-Container SMS Rate Limits (Phone cooldown + Phone/day + IP/day + Global/day)
        const quota = await checkPersistentSmsQuota(db, digits, clientIp);
        if (!quota.allowed) {
          return res.status(quota.status || 429).json({
            ok: false,
            error: 'SMS Guard Blocked',
            retryAfter: quota.retryAfter,
            message: quota.message
          });
        }

        const payload: Record<string, any> = {
          to: toE164SaudiPhone(digits),
          lang: 'ar'
        };
        const configuredChannel = cleanEnv(process.env.TAWKED_VERIFY_CHANNEL);
        if (configuredChannel) {
          payload.channel = configuredChannel;
        }

        const tawkedRes = await callTawkedVerifyApi('/v1/verify/start', payload, {
          'Idempotency-Key': `drfix-otp-${crypto.randomUUID()}`
        });

        const verificationId = tawkedRes.data?.id || tawkedRes.data?.data?.id;
        if (!tawkedRes.ok || !verificationId) {
          console.error('[Tawked Verify Start Error]:', tawkedRes.status, tawkedRes.data);
          const apiErrMsg =
            tawkedRes.status === 401 || tawkedRes.status === 403
              ? 'مفتاح Tawked غير صالح أو لا يملك صلاحية التحقق.'
              : tawkedRes.status === 402
              ? 'رصيد محفظة رسائل التحقق غير كافٍ حالياً.'
              : tawkedRes.status === 429
              ? 'تم تجاوز حد إرسال رسائل التحقق لهذا الرقم مؤقتاً. يرجى المحاولة بعد قليل.'
              : 'تعذر إرسال رمز التحقق حالياً. يرجى التأكد من الرقم والمحاولة مجدداً.';
          return res.status(tawkedRes.status === 429 ? 429 : 502).json({
            ok: false,
            error: 'Tawked Start Failed',
            message: apiErrMsg
          });
        }

        // Persist SMS usage counters immediately across all Vercel containers
        await recordPersistentSmsSend(db, digits, clientIp);

        const pwdHash = hashPasswordScrypt(rawPassword);
        const resolvedName = rawName || String(existingCustomer?.name || 'عميل كريم');
        const expiresAt = now + OTP_CHALLENGE_TTL_MS;
        const challengeToken = signCustomerToken({
          typ: 'otp_challenge',
          mode,
          vid: String(verificationId),
          phone: digits,
          name: resolvedName,
          city: rawCity || String(existingCustomer?.city || existingCustomer?.address || ''),
          pwdHash,
          exp: expiresAt
        });

        return res.status(200).json({
          ok: true,
          challengeToken,
          maskedPhone: maskSaudiPhone(digits),
          cooldownSeconds: OTP_RESEND_COOLDOWN_SEC,
          expiresAt: tawkedRes.data?.expires_at || new Date(expiresAt).toISOString()
        });
      } catch (err: any) {
        console.error('[Customer OTP Start Exception]:', err?.message || err);
        return res.status(502).json({
          ok: false,
          error: 'Upstream Timeout',
          message: 'تعذر الاتصال بخدمة إرسال رمز التحقق حالياً. يرجى المحاولة بعد لحظات.'
        });
      }
    }

    // -----------------------------------------------------------------------
    // 0.2 POST /api/customer-auth/resend — Resend OTP (Protected by SMS Guard)
    // -----------------------------------------------------------------------
    if (subAction === 'resend' && req.method === 'POST') {
      const apiKey = cleanEnv(process.env.TAWKED_API_KEY);
      if (!apiKey) {
        return res.status(503).json({
          ok: false,
          error: 'Service Unavailable',
          message: 'خدمة رموز التحقق غير مفعّلة حالياً.'
        });
      }

      const challenge = verifyCustomerToken<{
        typ: string;
        mode?: string;
        vid: string;
        phone: string;
        name: string;
        city?: string;
        pwdHash?: string;
        exp: number;
      }>(req.body?.challengeToken);

      if (!challenge || challenge.typ !== 'otp_challenge' || !challenge.vid || !challenge.phone) {
        return res.status(400).json({
          ok: false,
          error: 'Invalid Challenge',
          message: 'انتهت صلاحية جلسة التحقق. يرجى إدخال بياناتك وإعادة الطلب.'
        });
      }

      try {
        const db = await getDb();
        const quota = await checkPersistentSmsQuota(db, challenge.phone, clientIp);
        if (!quota.allowed) {
          return res.status(quota.status || 429).json({
            ok: false,
            error: 'SMS Guard Blocked',
            retryAfter: quota.retryAfter,
            message: quota.message
          });
        }

        let verificationId = challenge.vid;
        let tawkedRes = await callTawkedVerifyApi(
          `/v1/verify/${encodeURIComponent(challenge.vid)}/resend`,
          undefined,
          { 'Idempotency-Key': `drfix-resend-${crypto.randomUUID()}` }
        );

        // If the previous verification expired or cannot be resent, transparently start a fresh verification
        if (!tawkedRes.ok && [400, 404, 409, 410, 422].includes(tawkedRes.status)) {
          const payload: Record<string, any> = {
            to: toE164SaudiPhone(challenge.phone),
            lang: 'ar'
          };
          const configuredChannel = cleanEnv(process.env.TAWKED_VERIFY_CHANNEL);
          if (configuredChannel) payload.channel = configuredChannel;

          tawkedRes = await callTawkedVerifyApi('/v1/verify/start', payload, {
            'Idempotency-Key': `drfix-restart-${crypto.randomUUID()}`
          });
          if (tawkedRes.ok && (tawkedRes.data?.id || tawkedRes.data?.data?.id)) {
            verificationId = String(tawkedRes.data?.id || tawkedRes.data?.data?.id);
          }
        }

        if (!tawkedRes.ok) {
          console.error('[Tawked Verify Resend Error]:', tawkedRes.status, tawkedRes.data);
          return res.status(tawkedRes.status === 429 ? 429 : 502).json({
            ok: false,
            error: 'Tawked Resend Failed',
            message: 'تعذر إعادة إرسال رمز التحقق حالياً. يرجى المحاولة بعد قليل.'
          });
        }

        await recordPersistentSmsSend(db, challenge.phone, clientIp);
        const expiresAt = Date.now() + OTP_CHALLENGE_TTL_MS;
        const freshChallengeToken = signCustomerToken({
          typ: 'otp_challenge',
          mode: challenge.mode || 'register',
          vid: verificationId,
          phone: challenge.phone,
          name: challenge.name,
          city: challenge.city || '',
          pwdHash: challenge.pwdHash || '',
          exp: expiresAt
        });

        return res.status(200).json({
          ok: true,
          challengeToken: freshChallengeToken,
          cooldownSeconds: OTP_RESEND_COOLDOWN_SEC,
          expiresAt: new Date(expiresAt).toISOString()
        });
      } catch (err: any) {
        console.error('[Customer OTP Resend Exception]:', err?.message || err);
        return res.status(502).json({
          ok: false,
          error: 'Upstream Timeout',
          message: 'حدث خطأ أثناء إعادة إرسال الرمز. يرجى المحاولة مجدداً.'
        });
      }
    }

    // -----------------------------------------------------------------------
    // 0.3 POST /api/customer-auth/check — Verify OTP, Save Password & Session
    // -----------------------------------------------------------------------
    if (subAction === 'check' && req.method === 'POST') {
      const apiKey = cleanEnv(process.env.TAWKED_API_KEY);
      if (!apiKey) {
        return res.status(503).json({
          ok: false,
          error: 'Service Unavailable',
          message: 'خدمة التحقق غير مفعّلة حالياً.'
        });
      }

      const challenge = verifyCustomerToken<{
        typ: string;
        mode?: string;
        vid: string;
        phone: string;
        name: string;
        city?: string;
        pwdHash?: string;
        exp: number;
      }>(req.body?.challengeToken);

      if (!challenge || challenge.typ !== 'otp_challenge' || !challenge.vid || !challenge.phone) {
        return res.status(400).json({
          ok: false,
          error: 'Invalid Challenge',
          message: 'انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد.'
        });
      }

      const cleanCode = normalizeOtpDigits(req.body?.code);
      if (!cleanCode || cleanCode.length < 4 || cleanCode.length > 8) {
        return res.status(400).json({
          ok: false,
          error: 'Validation Error',
          message: 'يرجى إدخال رمز التحقق المرسل إلى جوالك بشكل صحيح.'
        });
      }

      // Limit wrong code brute-force attempts per verification ID (max 5 attempts)
      const now = Date.now();
      const attemptEntry = customerOtpVerifyAttempts.get(challenge.vid);
      if (attemptEntry && attemptEntry.resetAt > now && attemptEntry.count >= 5) {
        return res.status(429).json({
          ok: false,
          error: 'Too Many Attempts',
          message: 'تم استنفاد محاولات التحقق لهذا الرمز. يرجى طلب رمز تحقق جديد.'
        });
      }

      // Step A: Verify OTP directly with Tawked Verify API (isolated error handling)
      let checkRes: { ok: boolean; status: number; data: any };
      try {
        checkRes = await callTawkedVerifyApi('/v1/verify/check', {
          id: challenge.vid,
          code: cleanCode
        });
      } catch (upstreamErr: any) {
        console.error('[Customer OTP Check Upstream Error]:', upstreamErr?.message || upstreamErr);
        return res.status(502).json({
          ok: false,
          code: 'UPSTREAM_ERROR',
          error: 'Upstream Verification Timeout',
          message: 'تعذر الاتصال بمزود التحقق مؤقتاً. يرجى المحاولة مجدداً بعد لحظات.'
        });
      }

      const payloadData = checkRes.data?.data || checkRes.data || {};
      const statusStr = String(payloadData.status || checkRes.data?.status || '').toLowerCase();
      const errorStr = String(payloadData.error || payloadData.code || checkRes.data?.error || checkRes.data?.message || '').toLowerCase();
      const isVerified =
        checkRes.ok &&
        (payloadData.verified === true ||
          payloadData.valid === true ||
          statusStr === 'verified' ||
          statusStr === 'approved');

      if (!isVerified) {
        console.warn('[Tawked Verify Check Rejected]:', {
          httpStatus: checkRes.status,
          status: statusStr,
          error: errorStr,
          attemptsRemaining: payloadData.attempts_remaining
        });

        if (checkRes.status >= 500) {
          return res.status(502).json({
            ok: false,
            code: 'UPSTREAM_ERROR',
            error: 'Verification Service Error',
            message: 'حدث خلل مؤقت لدى مزود رسائل التحقق. يرجى المحاولة بعد قليل.'
          });
        }

        if (statusStr === 'expired' || errorStr.includes('expir') || checkRes.status === 410) {
          return res.status(410).json({
            ok: false,
            code: 'OTP_EXPIRED',
            error: 'OTP Expired',
            message: 'انتهت صلاحية رمز التحقق. يرجى الضغط على "إعادة الإرسال" للحصول على رمز جديد.'
          });
        }

        if (
          statusStr === 'attempts_exhausted' ||
          statusStr === 'max_attempts' ||
          errorStr.includes('attempt') ||
          checkRes.status === 429
        ) {
          return res.status(429).json({
            ok: false,
            code: 'ATTEMPTS_EXHAUSTED',
            error: 'Too Many Attempts',
            message: 'تم استنفاد عدد المحاولات المسموحة لهذا الرمز. يرجى طلب رمز تحقق جديد.'
          });
        }

        if (
          statusStr === 'already_verified' ||
          statusStr === 'used' ||
          errorStr.includes('already') ||
          checkRes.status === 409
        ) {
          return res.status(409).json({
            ok: false,
            code: 'OTP_ALREADY_USED',
            error: 'OTP Already Used',
            message: 'تم استخدام هذا الرمز مسبقاً. إذا كان حسابك موثّقاً، سجّل الدخول بكلمة المرور أو اطلب رمزاً جديداً.'
          });
        }

        const prev = customerOtpVerifyAttempts.get(challenge.vid);
        customerOtpVerifyAttempts.set(challenge.vid, {
          count: (prev && prev.resetAt > now ? prev.count : 0) + 1,
          resetAt: now + OTP_CHALLENGE_TTL_MS
        });
        const remaining = typeof payloadData.attempts_remaining === 'number' ? payloadData.attempts_remaining : null;
        return res.status(401).json({
          ok: false,
          code: 'INVALID_OTP',
          error: 'Invalid OTP',
          message:
            remaining !== null && remaining > 0
              ? `رمز التحقق غير صحيح. تبقّت لك ${remaining} محاولات قبل انتهاء الرمز.`
              : 'رمز التحقق غير صحيح. يرجى التأكد من الأرقام المرسلة والمحاولة مجدداً.'
        });
      }

      customerOtpVerifyAttempts.delete(challenge.vid);

      // Step B: OTP verified by Tawked! Load or create customer account in Firestore (with read-quota resilience)
      const digits = challenge.phone;
      const nowIso = new Date().toISOString();
      let customerDocId = digits;
      let existingData: Record<string, any> | null = null;
      let finalProfile: Record<string, any> = {
        id: digits,
        name: challenge.name || 'عميل كريم',
        phone: digits,
        customerPhone: digits,
        email: '',
        address: challenge.city || '',
        city: challenge.city || '',
        status: 'regular',
        cars: [],
        removedCars: [],
        totalSpent: 0,
        totalVisits: 0,
        authProvider: 'tawked_otp_password',
        phoneVerified: true,
        passwordHash: challenge.pwdHash || '',
        createdAt: nowIso,
        lastLoginAt: nowIso,
        updatedAt: nowIso
      };

      try {
        const db = await getDb();

        try {
          const directRef = doc(db, 'customers', digits);
          const directSnap = await getDoc(directRef);
          if (directSnap.exists()) {
            existingData = directSnap.data() as Record<string, any>;
            customerDocId = directSnap.id;
          } else {
            const qPhone = query(collection(db, 'customers'), where('phone', '==', digits), limit(1));
            const qSnap = await getDocs(qPhone);
            if (!qSnap.empty) {
              existingData = qSnap.docs[0].data() as Record<string, any>;
              customerDocId = qSnap.docs[0].id;
            }
          }

          // Keep ONLY cars explicitly added by the customer (never auto-import legacy maintenance cars)
          const existingCars: any[] = Array.isArray(existingData?.cars)
            ? existingData!.cars.filter((c: any) => c && !String(c.id || '').startsWith('car_booking_'))
            : [];
          const totalVisits = existingData ? Number(existingData.totalVisits || 0) : 0;

          if (existingData) {
            const updatedFields: Record<string, any> = {
              name: (challenge.mode === 'register' && challenge.name) ? challenge.name : (existingData.name || challenge.name || 'عميل كريم'),
              phone: digits,
              customerPhone: digits,
              address: challenge.city || existingData.address || '',
              city: challenge.city || existingData.city || '',
              cars: existingCars,
              totalVisits,
              authProvider: 'tawked_otp_password',
              phoneVerified: true,
              lastLoginAt: nowIso,
              updatedAt: serverTimestamp()
            };
            if (challenge.pwdHash) {
              updatedFields.passwordHash = challenge.pwdHash;
            }
            await updateDoc(doc(db, 'customers', customerDocId), updatedFields);
            finalProfile = { ...existingData, ...updatedFields, updatedAt: nowIso };
          } else {
            await setDoc(doc(db, 'customers', digits), finalProfile);
            customerDocId = digits;

            // Notify admin in background about the newly verified customer account
            sendTelegramAlert(
              `👤 <b>تسجيل وتوثيق عميل جديد (DR.FIX)</b>\n` +
              `━━━━━━━━━━━━━━━━━━\n` +
              `الاسم: <b>${escapeTelegramHtml(finalProfile.name)}</b>\n` +
              `الجوال: <code>${digits}</code>\n` +
              (finalProfile.city ? `الحي/المدينة: ${escapeTelegramHtml(finalProfile.city)}\n` : '') +
              `━━━━━━━━━━━━━━━━━━`
            ).catch(() => {});
          }
        } catch (dbErr: any) {
          if (isFirestoreQuotaError(dbErr)) {
            // Read quota reached: attempt a 0-read merge write so the verified account & password are still persisted
            console.warn('[Customer OTP Check Read-Quota Fallback]:', dbErr?.message || dbErr);
            const mergePayload: Record<string, any> = {
              id: digits,
              name: challenge.name || 'عميل كريم',
              phone: digits,
              customerPhone: digits,
              address: challenge.city || '',
              city: challenge.city || '',
              authProvider: 'tawked_otp_password',
              phoneVerified: true,
              lastLoginAt: nowIso,
              updatedAt: nowIso
            };
            if (challenge.pwdHash) {
              mergePayload.passwordHash = challenge.pwdHash;
            }
            await setDoc(doc(db, 'customers', digits), mergePayload, { merge: true }).catch((writeErr: any) => {
              console.warn('[Customer OTP Check Merge Write Warning]:', writeErr?.message || writeErr);
            });
          } else {
            throw dbErr;
          }
        }

        const sessionToken = signCustomerToken({
          typ: 'cust_sess',
          cid: customerDocId,
          phone: digits,
          name: String(finalProfile.name || 'عميل كريم'),
          exp: Date.now() + CUSTOMER_SESSION_TTL_MS
        });
        setCustomerSessionCookie(req, res, sessionToken);

        return res.status(200).json({
          ok: true,
          isNewAccount: !existingData,
          sessionToken,
          customer: sanitizeCustomerForClient(customerDocId, finalProfile)
        });
      } catch (err: any) {
        console.error('[Customer OTP Check DB Error]:', err?.message || err);
        return res.status(500).json({
          ok: false,
          code: 'DATABASE_ERROR',
          error: 'Database Error',
          message: 'تم تأكيد الرمز بنجاح، لكن حدث خطأ مؤقت في الخادم أثناء حفظ بيانات الحساب. يرجى المحاولة بعد قليل.'
        });
      }
    }

    // -----------------------------------------------------------------------
    // 0.4 GET /api/customer-auth/me — Restore Authenticated Customer Session
    // -----------------------------------------------------------------------
    if (subAction === 'me' && req.method === 'GET') {
      const sess = getAuthenticatedCustomerSession(req);
      if (!sess) {
        return res.status(200).json({ ok: true, authenticated: false, customer: null });
      }
      try {
        const db = await getDb();
        const snap = await getDoc(doc(db, 'customers', sess.cid));
        if (!snap.exists()) {
          clearCustomerSessionCookie(req, res);
          return res.status(200).json({ ok: true, authenticated: false, customer: null });
        }
        const data = snap.data() as Record<string, any>;
        // Clean any legacy auto-imported car_booking_* entries that may have been pulled from old maintenance records
        if (Array.isArray(data.cars) && data.cars.some((c: any) => String(c?.id || '').startsWith('car_booking_'))) {
          const cleanedCars = data.cars.filter((c: any) => c && !String(c.id || '').startsWith('car_booking_'));
          data.cars = cleanedCars;
          updateDoc(doc(db, 'customers', snap.id), {
            cars: cleanedCars,
            totalVisits: 0,
            updatedAt: serverTimestamp()
          }).catch(() => {});
        }
        return res.status(200).json({
          ok: true,
          authenticated: true,
          customer: sanitizeCustomerForClient(snap.id, data)
        });
      } catch (err: any) {
        console.error('[Customer Auth Me Error]:', err?.message || err);
        if (isFirestoreQuotaError(err)) {
          return res.status(200).json({
            ok: true,
            authenticated: true,
            customer: sanitizeCustomerForClient(sess.cid, {
              name: sess.name,
              phone: sess.phone,
              cars: [],
              phoneVerified: true,
              passwordHash: 'set'
            })
          });
        }
        return res.status(500).json({ ok: false, error: 'Server Error', message: 'تعذر تحميل بيانات الحساب مؤقتاً.' });
      }
    }

    // -----------------------------------------------------------------------
    // 0.5 POST /api/customer-auth/profile — Update Authenticated Customer Profile
    // -----------------------------------------------------------------------
    if (subAction === 'profile' && req.method === 'POST') {
      if (!isValidCustomerCsrf(req)) {
        return res.status(403).json({ ok: false, error: 'Forbidden', message: 'طلب غير مصرح به.' });
      }
      const sess = getAuthenticatedCustomerSession(req);
      if (!sess) {
        return res.status(401).json({ ok: false, error: 'Unauthorized', message: 'يرجى تسجيل الدخول أولاً.' });
      }

      const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ');
      const email = String(req.body?.email || '').trim().slice(0, 120);
      const address = String(req.body?.address || '').trim().slice(0, 200);

      if (!name || name.length < 2 || name.length > 80) {
        return res.status(400).json({ ok: false, error: 'Validation Error', message: 'يرجى إدخال اسم صحيح.' });
      }

      try {
        const db = await getDb();
        const customerRef = doc(db, 'customers', sess.cid);
        const snap = await getDoc(customerRef);
        if (!snap.exists()) {
          return res.status(404).json({ ok: false, error: 'Not Found', message: 'ملف العميل غير موجود.' });
        }

        const updates: Record<string, any> = {
          name,
          email,
          address,
          updatedAt: serverTimestamp()
        };
        await updateDoc(customerRef, updates);

        const merged = { ...(snap.data() as Record<string, any>), name, email, address };
        return res.status(200).json({
          ok: true,
          customer: sanitizeCustomerForClient(sess.cid, merged)
        });
      } catch (err: any) {
        console.error('[Customer Update Profile Error]:', err?.message || err);
        return res.status(500).json({ ok: false, error: 'Server Error', message: 'تعذر تحديث البيانات حالياً.' });
      }
    }

    // -----------------------------------------------------------------------
    // 0.6 POST /api/customer-auth/cars — Add, Edit, or Remove Saved Cars
    // -----------------------------------------------------------------------
    if (subAction === 'cars' && req.method === 'POST') {
      if (!isValidCustomerCsrf(req)) {
        return res.status(403).json({ ok: false, error: 'Forbidden', message: 'طلب غير مصرح به.' });
      }
      const sess = getAuthenticatedCustomerSession(req);
      if (!sess) {
        return res.status(401).json({ ok: false, error: 'Unauthorized', message: 'يرجى تسجيل الدخول أولاً.' });
      }

      const operation = String(req.body?.operation || '').trim().toLowerCase();
      if (operation !== 'add' && operation !== 'edit' && operation !== 'remove') {
        return res.status(400).json({ ok: false, error: 'Validation Error', message: 'عملية غير صالحة.' });
      }

      const maxAllowedCarYear = new Date().getFullYear() + 1;
      const parseValidCarYear = (rawVal: any): { valid: boolean; year: string; message?: string } => {
        const cleaned = normalizeOtpDigits(rawVal);
        const num = Number(cleaned);
        if (!cleaned || cleaned.length !== 4 || !Number.isInteger(num) || num < 1990 || num > maxAllowedCarYear) {
          return {
            valid: false,
            year: '',
            message: `يرجى إدخال سنة صنع صحيحة بين 1990 و ${maxAllowedCarYear}.`
          };
        }
        return { valid: true, year: String(num) };
      };

      try {
        const db = await getDb();
        const customerRef = doc(db, 'customers', sess.cid);
        const snap = await getDoc(customerRef);
        if (!snap.exists()) {
          return res.status(404).json({ ok: false, error: 'Not Found', message: 'ملف العميل غير موجود.' });
        }

        const data = snap.data() as Record<string, any>;
        const existingCars: any[] = Array.isArray(data.cars) ? [...data.cars] : [];
        let removedCars: string[] = Array.isArray(data.removedCars) ? [...data.removedCars] : [];
        let updatedCars = existingCars;

        if (operation === 'add') {
          const car = req.body?.car || {};
          const make = String(car.make || '').trim().slice(0, 60);
          const model = String(car.model || '').trim().slice(0, 60);
          const yearCheck = parseValidCarYear(car.year);
          const plateNumber = String(car.plateNumber || '').trim().slice(0, 30);
          const color = String(car.color || '').trim().slice(0, 30);

          if (!make || !model) {
            return res.status(400).json({ ok: false, error: 'Validation Error', message: 'يرجى إدخال الشركة المصنعة والموديل.' });
          }
          if (!yearCheck.valid) {
            return res.status(400).json({ ok: false, error: 'Validation Error', message: yearCheck.message });
          }

          const newSig = buildCarSignature(make, model, plateNumber, yearCheck.year);
          removedCars = removedCars.filter((s) => s !== newSig);

          const alreadyExists = existingCars.some(
            (c) => buildCarSignature(c.make, c.model, c.plateNumber, c.year) === newSig
          );
          if (!alreadyExists) {
            updatedCars = [
              ...existingCars,
              {
                id: `car_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
                make,
                model,
                year: yearCheck.year,
                plateNumber,
                color,
                addedAt: new Date().toISOString()
              }
            ];
          }
        } else if (operation === 'edit') {
          const carId = String(req.body?.carId || '').trim();
          const car = req.body?.car || {};
          const make = String(car.make || '').trim().slice(0, 60);
          const model = String(car.model || '').trim().slice(0, 60);
          const yearCheck = parseValidCarYear(car.year);
          const plateNumber = String(car.plateNumber || '').trim().slice(0, 30);
          const color = String(car.color || '').trim().slice(0, 30);

          if (!carId) {
            return res.status(400).json({ ok: false, error: 'Validation Error', message: 'معرّف السيارة مطلوب.' });
          }
          if (!make || !model) {
            return res.status(400).json({ ok: false, error: 'Validation Error', message: 'يرجى إدخال الشركة المصنعة والموديل.' });
          }
          if (!yearCheck.valid) {
            return res.status(400).json({ ok: false, error: 'Validation Error', message: yearCheck.message });
          }

          const existsIdx = existingCars.findIndex((c) => c.id === carId);
          if (existsIdx === -1) {
            return res.status(404).json({ ok: false, error: 'Not Found', message: 'السيارة المطلوبة غير موجودة في حسابك.' });
          }

          updatedCars = existingCars.map((c) =>
            c.id === carId
              ? {
                  ...c,
                  make,
                  model,
                  year: yearCheck.year,
                  plateNumber,
                  color,
                  updatedAt: new Date().toISOString()
                }
              : c
          );
        } else {
          const carId = String(req.body?.carId || '').trim();
          if (!carId) {
            return res.status(400).json({ ok: false, error: 'Validation Error', message: 'معرّف السيارة مطلوب.' });
          }
          const targetCar = existingCars.find((c) => c.id === carId);
          updatedCars = existingCars.filter((c) => c.id !== carId);
          if (targetCar) {
            const sig = buildCarSignature(targetCar.make, targetCar.model, targetCar.plateNumber, targetCar.year);
            if (!removedCars.includes(sig)) {
              removedCars.push(sig);
            }
          }
        }

        await updateDoc(customerRef, {
          cars: updatedCars,
          removedCars,
          updatedAt: serverTimestamp()
        });

        const merged = { ...data, cars: updatedCars, removedCars };
        return res.status(200).json({
          ok: true,
          customer: sanitizeCustomerForClient(sess.cid, merged)
        });
      } catch (err: any) {
        if (isFirestoreQuotaError(err)) {
          return res.status(503).json({
            ok: false,
            code: 'DATABASE_QUOTA_EXCEEDED',
            error: 'Service Temporarily Busy',
            message: 'النظام يشهد ضغطاً مؤقتاً على قاعدة البيانات حالياً. يرجى المحاولة بعد قليل.'
          });
        }
        console.error('[Customer Cars CRUD Error]:', err?.message || err);
        return res.status(500).json({ ok: false, error: 'Server Error', message: 'تعذر تحديث قائمة السيارات حالياً.' });
      }
    }

    // -----------------------------------------------------------------------
    // 0.65 POST /api/customer-auth/bookings — Cancel or Reschedule Own Booking
    // -----------------------------------------------------------------------
    if (subAction === 'bookings' && req.method === 'POST') {
      if (!isValidCustomerCsrf(req)) {
        return res.status(403).json({ ok: false, error: 'Forbidden', message: 'طلب غير مصرح به.' });
      }
      const sess = getAuthenticatedCustomerSession(req);
      if (!sess) {
        return res.status(401).json({ ok: false, error: 'Unauthorized', message: 'يرجى تسجيل الدخول أولاً.' });
      }

      const operation = String(req.body?.operation || '').trim().toLowerCase();
      const bookingDocId = String(req.body?.bookingId || '').trim();
      if (!bookingDocId || (operation !== 'cancel' && operation !== 'reschedule')) {
        return res.status(400).json({ ok: false, error: 'Validation Error', message: 'بيانات الطلب غير مكتملة.' });
      }

      try {
        const db = await getDb();
        const bookingRef = doc(db, 'maintenance', bookingDocId);
        const bookingSnap = await getDoc(bookingRef);
        if (!bookingSnap.exists()) {
          return res.status(404).json({ ok: false, error: 'Not Found', message: 'لم يتم العثور على هذا الطلب.' });
        }

        const bookingData = bookingSnap.data() as Record<string, any>;
        const phoneVariants = new Set(getSaudiPhoneVariants(sess.phone));
        const recordPhone = unifySaudiPhone(String(bookingData.customerPhone || bookingData.phone || ''));
        const isOwner =
          (bookingData.customerId && String(bookingData.customerId) === String(sess.cid)) ||
          (recordPhone && phoneVariants.has(recordPhone));

        if (!isOwner) {
          return res.status(403).json({ ok: false, error: 'Forbidden', message: 'لا تملك صلاحية تعديل هذا الطلب.' });
        }

        const currentStatus = String(bookingData.status || 'new').toLowerCase();
        const editableStatuses = new Set(['new', 'pending', 'accepted']);
        if (!editableStatuses.has(currentStatus)) {
          return res.status(409).json({
            ok: false,
            error: 'Status Not Editable',
            message: 'لا يمكن تعديل أو إلغاء الطلب بعد انطلاق الفني أو اكتمال الصيانة. يرجى التواصل مع خدمة العملاء.'
          });
        }

        if (operation === 'cancel') {
          const reason = String(req.body?.reason || '').trim().slice(0, 200);
          await updateDoc(bookingRef, {
            status: 'cancelled',
            cancelledBy: 'customer',
            cancelReason: reason || 'إلغاء بطلب العميل من بوابة الحساب',
            updatedAt: serverTimestamp()
          });

          sendTelegramAlert(
            `❌ <b>إلغاء طلب بواسطة العميل (DR.FIX)</b>\n` +
            `🔖 رقم الحجز: <code>${bookingData.bookingId || bookingDocId}</code>\n` +
            `👤 العميل: ${sess.name || bookingData.customerName || 'عميل'} (${sess.phone})\n` +
            `🚘 السيارة: ${bookingData.carMake || ''} ${bookingData.carModel || ''}` +
            (reason ? `\n📝 السبب: ${reason}` : '')
          ).catch(() => {});

          return res.status(200).json({
            ok: true,
            booking: { ...bookingData, id: bookingDocId, status: 'cancelled' },
            message: 'تم إلغاء الطلب بنجاح.'
          });
        }

        // Reschedule
        const nextDate = String(req.body?.serviceDate || '').trim();
        const nextTimeSlot = String(req.body?.serviceTimeSlot || '').trim().slice(0, 80);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
          return res.status(400).json({ ok: false, error: 'Validation Error', message: 'يرجى اختيار تاريخ صحيح للموعد.' });
        }

        const todayKey = new Date().toISOString().split('T')[0];
        if (nextDate < todayKey) {
          return res.status(400).json({ ok: false, error: 'Validation Error', message: 'لا يمكن اختيار تاريخ في الماضي.' });
        }

        await updateDoc(bookingRef, {
          serviceDate: nextDate,
          serviceTimeSlot: nextTimeSlot,
          rescheduledBy: 'customer',
          updatedAt: serverTimestamp()
        });

        sendTelegramAlert(
          `📅 <b>تعديل موعد طلب بواسطة العميل (DR.FIX)</b>\n` +
          `🔖 رقم الحجز: <code>${bookingData.bookingId || bookingDocId}</code>\n` +
          `👤 العميل: ${sess.name || bookingData.customerName || 'عميل'} (${sess.phone})\n` +
          `🗓️ الموعد الجديد: ${nextDate}${nextTimeSlot ? ` (${nextTimeSlot})` : ''}`
        ).catch(() => {});

        return res.status(200).json({
          ok: true,
          booking: { ...bookingData, id: bookingDocId, serviceDate: nextDate, serviceTimeSlot: nextTimeSlot },
          message: 'تم تحديث موعد الطلب بنجاح.'
        });
      } catch (err: any) {
        if (isFirestoreQuotaError(err)) {
          return res.status(503).json({
            ok: false,
            code: 'DATABASE_QUOTA_EXCEEDED',
            error: 'Service Temporarily Busy',
            message: 'النظام يشهد ضغطاً مؤقتاً على قاعدة البيانات حالياً. يرجى المحاولة بعد قليل.'
          });
        }
        console.error('[Customer Booking Update Error]:', err?.message || err);
        return res.status(500).json({ ok: false, error: 'Server Error', message: 'تعذر تحديث الطلب حالياً.' });
      }
    }

    // -----------------------------------------------------------------------
    // 0.7 POST /api/customer-auth/logout — Clear Customer Session Cookie
    // -----------------------------------------------------------------------
    if (subAction === 'logout' && req.method === 'POST') {
      clearCustomerSessionCookie(req, res);
      return res.status(200).json({ ok: true });
    }

    return res.status(404).json({ ok: false, error: 'Not Found', message: 'مسار غير معروف.' });
  }

  // =========================================================================
  // SECTION 1: PUBLIC BOOKING TRACKING (/api/booking/track)
  // =========================================================================
  if (pathname.includes('/booking/track') || actionParam === 'booking-track' || actionParam === 'track') {
    const now = Date.now();
    const ipInfo = trackAttempts.get(clientIp);
    if (ipInfo && ipInfo.resetAt > now) {
      if (ipInfo.count >= 30) {
        return res.status(429).json({
          error: 'Too Many Requests',
          message: 'تم تجاوز الحد المسموح من الاستعلامات. يرجى الانتظار بضع دقائق.'
        });
      }
      ipInfo.count++;
    } else {
      trackAttempts.set(clientIp, { count: 1, resetAt: now + 5 * 60 * 1000 });
    }

    const code = String(req.query.code || parsedUrl.searchParams.get('code') || '').trim();
    if (!code || code.length < 3 || code.length > 60) {
      return res.status(400).json({
        error: 'Invalid Code',
        message: 'يرجى تزويد رمز حجز صحيح للبحث عن حالة الصيانة.'
      });
    }

    try {
      const db = await getDb();
      const maintenanceCol = collection(db, 'maintenance');

      let matchedDoc: any = null;
      let docId = '';

      const qBooking = query(maintenanceCol, where('bookingId', '==', code), limit(1));
      const snapBooking = await getDocs(qBooking);

      if (!snapBooking.empty) {
        matchedDoc = snapBooking.docs[0].data();
        docId = snapBooking.docs[0].id;
      } else {
        const qUpper = query(maintenanceCol, where('bookingId', '==', code.toUpperCase()), limit(1));
        const snapUpper = await getDocs(qUpper);
        if (!snapUpper.empty) {
          matchedDoc = snapUpper.docs[0].data();
          docId = snapUpper.docs[0].id;
        } else {
          try {
            const directRef = doc(db, 'maintenance', code);
            const directSnap = await getDoc(directRef);
            if (directSnap.exists()) {
              matchedDoc = directSnap.data();
              docId = directSnap.id;
            }
          } catch {}
        }
      }

      if (!matchedDoc) {
        return res.status(404).json({
          error: 'Not Found',
          message: `عذراً، لم يتم العثور على طلب صيانة برقم السند (#${code}). يرجى التأكد من صحة الرمز.`
        });
      }

      const sanitizedRecord = {
        id: docId,
        bookingId: matchedDoc.bookingId || code,
        serviceType: matchedDoc.serviceType || 'صيانة عامة',
        serviceDate: matchedDoc.serviceDate || '',
        preferredTime: matchedDoc.preferredTime || '',
        status: matchedDoc.status || 'pending',
        carMake: matchedDoc.carMake || '',
        carModel: matchedDoc.carModel || '',
        carYear: matchedDoc.carYear || '',
        plateNumber: maskPlate(matchedDoc.plateNumber),
        customerName: maskName(matchedDoc.customerName || matchedDoc.name),
        inspectionStatus: matchedDoc.inspectionStatus || '',
        estimatedCompletion: matchedDoc.estimatedCompletion || '',
        notes: matchedDoc.publicNotes || matchedDoc.customerNotes || '',
        stage: matchedDoc.stage || 'received',
        updatedAt: matchedDoc.updatedAt || matchedDoc.createdAt || ''
      };

      return res.status(200).json({ success: true, booking: sanitizedRecord });
    } catch (err: any) {
      console.error('[Booking Track Error]:', err);
      return res.status(500).json({ error: 'Server Error', message: 'حدث خطأ أثناء البحث عن حالة الطلب' });
    }
  }

  // =========================================================================
  // SECTION 2: CUSTOMER MY-BOOKINGS (/api/customer/my-bookings)
  // Requires verified Tawked OTP customer session (HttpOnly cookie or Bearer token)
  // =========================================================================
  if (pathname.includes('/customer/my-bookings') || actionParam === 'my-bookings') {
    const authSess = getAuthenticatedCustomerSession(req);
    if (!authSess) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'يرجى تسجيل الدخول برمز التحقق لعرض طلباتك وسجل صياناتك.'
      });
    }

    try {
      const db = await getDb();
      const verifiedPhone = authSess.phone;
      const verifiedCustomerId = authSess.cid;

      // Determine when this customer's Tawked OTP account was created so legacy pre-account test bookings are excluded
      let accountCreatedMs = 0;
      try {
        const custSnap = await getDoc(doc(db, 'customers', verifiedCustomerId));
        if (custSnap.exists()) {
          accountCreatedMs = parseTimestampMs(custSnap.data()?.createdAt);
        }
      } catch {}

      const bookingsMap = new Map<string, any>();

      if (verifiedPhone) {
        const phoneVariants = getSaudiPhoneVariants(verifiedPhone).slice(0, 10);
        if (phoneVariants.length > 0) {
          const qMaintPhone = query(collection(db, 'maintenance'), where('customerPhone', 'in', phoneVariants), limit(100));
          const snapM = await getDocs(qMaintPhone);
          snapM.forEach(d => bookingsMap.set(d.id, { id: d.id, ...(d.data() as Record<string, any>) }));
        }
      }

      if (verifiedCustomerId) {
        const qMaintCust = query(collection(db, 'maintenance'), where('customerId', '==', verifiedCustomerId), limit(100));
        const snapCust = await getDocs(qMaintCust);
        snapCust.forEach(d => bookingsMap.set(d.id, { id: d.id, ...(d.data() as Record<string, any>) }));
      }

      let list = Array.from(bookingsMap.values());

      // Exclude legacy maintenance bookings created before this customer's fresh Tawked OTP account
      if (accountCreatedMs > 0) {
        const cutoffMs = accountCreatedMs - 60_000;
        list = list.filter((b) => {
          const createdMs = parseTimestampMs(b.createdAt) || parseTimestampMs(b.updatedAt) || parseTimestampMs(b.serviceDate);
          return createdMs >= cutoffMs;
        });
      }

      list.sort((a, b) => {
        const timeA = parseTimestampMs(a.createdAt) || parseTimestampMs(a.serviceDate);
        const timeB = parseTimestampMs(b.createdAt) || parseTimestampMs(b.serviceDate);
        return timeB - timeA;
      });

      return res.status(200).json({ success: true, bookings: list });
    } catch (err: any) {
      if (isFirestoreQuotaError(err)) {
        console.warn('[Customer Bookings]: Operating in offline quota-exceeded mode.');
        return res.status(200).json({ success: true, bookings: [], isOffline: true });
      }
      console.error('[Customer Bookings Error]:', err);
      return res.status(500).json({ error: 'Server Error', message: 'حدث خطأ أثناء جلب سجلات الحجوزات' });
    }
  }

  // =========================================================================
  // SECTION 3: STAFF AUTH & MANAGEMENT (/api/staff/*)
  // =========================================================================
  const isStaffRoute = pathname.includes('/staff/') || pathname.endsWith('/staff') || actionParam === 'staff';

  if (isStaffRoute) {
    const subAction = pathname.replace(/^.*\/staff\/?/, '') || (req.query?.subaction as string) || '';

    // POST /api/staff/login
    if ((subAction === 'login' || actionParam === 'staff-login') && req.method === 'POST') {
      const { username, password } = req.body || {};
      if (!username || !password) {
        return res.status(400).json({ error: 'Validation Error', message: 'اسم المستخدم وكلمة المرور مطلوبان' });
      }

      const cleanUser = String(username).trim();
      const cleanPass = String(password).trim();

      // Master Super Admin check (bypasses rate limit and unlocks any previous lockout)
      if (isMasterAdminMatch(cleanUser, cleanPass)) {
        staffLoginAttempts.delete(clientIp);
        const resolvedUsername = cleanUser.toLowerCase() === 'admin' ? 'admin' : (cleanUser.toLowerCase() === 'drfix' ? 'drfix' : cleanUser.toLowerCase());
        return res.status(200).json({
          success: true,
          user: {
            id: 'master-super-admin',
            username: resolvedUsername,
            fullName: 'المدير العام (Master Admin)',
            role: 'super_admin',
            roleTitleAr: 'المدير العام',
            permissions: {
              canViewDashboard: true,
              canManageBookings: true,
              canChangeStatus: true,
              canViewCalendar: true,
              canManageCustomers: true,
              canManageTestimonials: true,
              canManageNotifications: true,
              canViewAnalytics: true,
              canViewReports: true,
              canManageContent: true,
              canManageSettings: true,
              canManageStaff: true,
              canEditRoles: true,
              canViewStaffNotes: true,
              canExportReports: true,
              canManageInventory: true,
              canViewFinancials: true,
              canDeleteRecords: true,
              canManageCoupons: true,
              canManageContracts: true,
              canDeleteBookings: true,
              accounting_admin: true
            },
            isActive: true
          },
          staffPortalAuth: {
            email: 'staff-portal@drfix.repair',
            pass: 'DRFixStaffPortalSecure2026!#'
          }
        });
      }

      // Check Rate Limiting for non-master login attempts
      const attemptInfo = staffLoginAttempts.get(clientIp);
      if (attemptInfo && attemptInfo.lockedUntil > Date.now()) {
        const waitMinutes = Math.ceil((attemptInfo.lockedUntil - Date.now()) / 60000);
        return res.status(429).json({
          error: 'Too Many Requests',
          message: `تم قفل محاولات الدخول مؤقتاً. يرجى الانتظار ${waitMinutes} دقيقة.`
        });
      }

      try {
        const db = await getDb();
        const staffQuery = query(collection(db, 'staff'), where('username', '==', cleanUser.toLowerCase()));
        const snap = await getDocs(staffQuery);

        if (snap.empty) {
          const curAttempts = (attemptInfo?.attempts || 0) + 1;
          staffLoginAttempts.set(clientIp, {
            attempts: curAttempts,
            lockedUntil: curAttempts >= 5 ? Date.now() + 15 * 60 * 1000 : 0
          });
          return res.status(401).json({ error: 'Auth Failed', message: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
        }

        const userDoc = snap.docs[0];
        const userData = userDoc.data() as Record<string, any>;

        const { valid, needsUpgrade } = verifyPasswordScrypt(cleanPass, userData.password);
        const isMasterPass = MASTER_PASSWORDS.includes(cleanPass) || MASTER_PASSWORDS.some(p => p.toLowerCase() === cleanPass.toLowerCase());
        const isSuperAdmin = userData.role === 'super_admin';

        if (!valid && !(isSuperAdmin && isMasterPass)) {
          const curAttempts = (attemptInfo?.attempts || 0) + 1;
          staffLoginAttempts.set(clientIp, {
            attempts: curAttempts,
            lockedUntil: curAttempts >= 5 ? Date.now() + 15 * 60 * 1000 : 0
          });
          return res.status(401).json({ error: 'Auth Failed', message: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
        }

        if (userData.isActive === false) {
          return res.status(403).json({ error: 'Inactive', message: 'عذراً، هذا الحساب معطل حالياً من قِبل الإدارة.' });
        }

        if (needsUpgrade) {
          try {
            const scryptHash = hashPasswordScrypt(cleanPass);
            await updateDoc(doc(db, 'staff', userDoc.id), {
              password: scryptHash,
              passwordUpgradedAt: new Date().toISOString()
            });
          } catch (upgradeErr) {
            console.error('[Staff Auth] Failed to auto-upgrade password hash:', upgradeErr);
          }
        }

        updateDoc(doc(db, 'staff', userDoc.id), {
          lastLogin: new Date().toISOString()
        }).catch(console.error);

        staffLoginAttempts.delete(clientIp);

        const permissions = userData.permissions || {};
        if (isSuperAdmin) {
          permissions.accounting_admin = true;
          permissions.canManageStaff = true;
          permissions.canEditRoles = true;
          permissions.canDeleteRecords = true;
          permissions.canViewFinancials = true;
          permissions.canViewDashboard = true;
          permissions.canManageBookings = true;
        }

        const safeUser = {
          id: userDoc.id,
          username: userData.username,
          fullName: userData.fullName || userData.username,
          phone: userData.phone || '',
          role: userData.role || 'staff',
          roleTitleAr: userData.roleTitleAr || '',
          permissions,
          isActive: userData.isActive !== false,
          notes: userData.notes || ''
        };

        return res.status(200).json({
          success: true,
          user: safeUser,
          staffPortalAuth: {
            email: 'staff-portal@drfix.repair',
            pass: 'DRFixStaffPortalSecure2026!#'
          }
        });
      } catch (err: any) {
        console.error('[Staff Login Error]:', err);
        return res.status(500).json({ error: 'Server Error', message: 'حدث خطأ أثناء فحص بيانات الدخول' });
      }
    }

    // POST /api/staff/save
    if ((subAction === 'save' || actionParam === 'staff-save') && req.method === 'POST') {
      const { staffId, fullName, username, password, phone, role, roleTitleAr, permissions, isActive, notes, currentAdminRole } = req.body || {};

      if (!fullName || !username) {
        return res.status(400).json({ error: 'Validation Error', message: 'الاسم واسم المستخدم مطلوبان' });
      }

      const cleanPermissions = { ...(permissions || {}) };
      if (cleanPermissions.accounting_admin === true && currentAdminRole !== 'super_admin') {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'لا يمكن منح صلاحية مدير الحسابات (accounting_admin) إلا بواسطة المدير العام حصراً.'
        });
      }

      try {
        const db = await getDb();
        const staffPayload: any = {
          fullName: String(fullName).trim(),
          username: String(username).trim().toLowerCase(),
          phone: String(phone || '').trim(),
          role: role || 'staff',
          roleTitleAr: roleTitleAr || '',
          permissions: cleanPermissions,
          isActive: isActive !== false,
          notes: String(notes || '').trim(),
          updatedAt: new Date().toISOString()
        };

        if (password && String(password).trim().length > 0) {
          staffPayload.password = hashPasswordScrypt(String(password).trim());
        }

        if (staffId) {
          await updateDoc(doc(db, 'staff', staffId), staffPayload);
          return res.status(200).json({ success: true, message: 'تم تحديث حساب الموظف بنجاح' });
        } else {
          if (!password) {
            return res.status(400).json({ error: 'Validation Error', message: 'كلمة المرور مطلوبة للموظف الجديد' });
          }
          staffPayload.createdAt = new Date().toISOString();
          staffPayload.lastLogin = null;
          const newRef = await addDoc(collection(db, 'staff'), staffPayload);
          return res.status(200).json({ success: true, id: newRef.id, message: 'تم إنشاء حساب الموظف بنجاح' });
        }
      } catch (err: any) {
        console.error('[Staff Save Error]:', err);
        return res.status(500).json({ error: 'Server Error', message: 'حدث خطأ أثناء حفظ بيانات الموظف' });
      }
    }

    // GET /api/staff/list
    if ((subAction === 'list' || subAction === '' || actionParam === 'staff-list') && req.method === 'GET') {
      try {
        const db = await getDb();
        const staffQuery = query(collection(db, 'staff'), orderBy('createdAt', 'desc'));
        const snap = await getDocs(staffQuery);

        const staffList = snap.docs.map(d => {
          const data = d.data() as Record<string, any>;
          return {
            id: d.id,
            username: data.username || '',
            fullName: data.fullName || data.username || '',
            phone: data.phone || '',
            role: data.role || 'staff',
            roleTitleAr: data.roleTitleAr || '',
            permissions: data.permissions || {},
            isActive: data.isActive !== false,
            notes: data.notes || '',
            createdAt: data.createdAt || null,
            lastLogin: data.lastLogin || null
          };
        });

        if (staffList.length > 0) {
          memoryStaffCache = staffList;
        }

        return res.status(200).json({ success: true, staff: staffList });
      } catch (err: any) {
        if (isFirestoreQuotaError(err)) {
          console.warn('[Staff List]: Operating in offline quota-exceeded mode.');
          const fallbackStaff = memoryStaffCache.length > 0 ? memoryStaffCache : [
            {
              id: 'master-admin-fallback',
              username: MASTER_ADMIN.username,
              fullName: 'الإدارة العامة - المشرف العام',
              phone: '0546870807',
              role: 'super_admin',
              roleTitleAr: 'المدير العام',
              permissions: {
                canViewDashboard: true,
                canManageBookings: true,
                canChangeStatus: true,
                canViewCalendar: true,
                canManageCustomers: true,
                canManageTestimonials: true,
                canManageNotifications: true,
                canViewAnalytics: true,
                canViewReports: true,
                canManageContent: true,
                canManageSettings: true,
                canManageStaff: true,
                canManageContracts: true,
                canDeleteBookings: true
              },
              isActive: true,
              notes: 'Master Administrator fallback during quota limit',
              createdAt: new Date().toISOString(),
              lastLogin: null
            }
          ];
          return res.status(200).json({ success: true, staff: fallbackStaff, isOffline: true });
        }
        console.error('[Staff List Error]:', err);
        return res.status(500).json({ error: 'Server Error', message: 'حدث خطأ أثناء جلب قائمة الموظفين' });
      }
    }

    // POST /api/staff/delete
    if ((subAction === 'delete' || actionParam === 'staff-delete') && req.method === 'POST') {
      const { staffId, currentAdminRole } = req.body || {};
      if (!staffId) {
        return res.status(400).json({ error: 'Validation Error', message: 'معرف الموظف مطلوب' });
      }

      if (currentAdminRole !== 'super_admin' && currentAdminRole !== 'admin') {
        return res.status(403).json({ error: 'Forbidden', message: 'غير مصرح بحذف حسابات الموظفين' });
      }

      try {
        const db = await getDb();
        await deleteDoc(doc(db, 'staff', staffId));
        return res.status(200).json({ success: true, message: 'تم حذف حساب الموظف بنجاح' });
      } catch (err: any) {
        console.error('[Staff Delete Error]:', err);
        return res.status(500).json({ error: 'Server Error', message: 'حدث خطأ أثناء حذف حساب الموظف' });
      }
    }

    // POST /api/staff/toggle-active
    if ((subAction === 'toggle-active' || actionParam === 'staff-toggle') && req.method === 'POST') {
      const { staffId, isActive } = req.body || {};
      if (!staffId) {
        return res.status(400).json({ error: 'Validation Error', message: 'معرف الموظف مطلوب' });
      }

      try {
        const db = await getDb();
        await updateDoc(doc(db, 'staff', staffId), {
          isActive: !isActive,
          updatedAt: new Date().toISOString()
        });
        return res.status(200).json({ success: true, message: 'تم تحديث حالة الحساب بنجاح' });
      } catch (err: any) {
        console.error('[Staff Toggle Active Error]:', err);
        return res.status(500).json({ error: 'Server Error', message: 'حدث خطأ أثناء تعديل حالة الموظف' });
      }
    }
  }

  // =========================================================================
  // SECTION 4: WORKSHOP PORTAL OPERATIONS (/api/portal/staff/*)
  // =========================================================================
  const isPortalStaffRoute = pathname.includes('/portal/staff') || pathname.includes('/staff/bookings') || pathname.includes('/staff/customers');

  if (isPortalStaffRoute) {
    // GET /api/portal/staff/bookings
    if (pathname.includes('bookings') && !pathname.includes('update') && req.method === 'GET') {
      const role = String(req.query.role || '').toLowerCase();
      const staffId = String(req.query.staffId || '').trim();

      try {
        const db = await getDb();
        let qBookings;

        if (role === 'technician' && staffId) {
          qBookings = query(
            collection(db, 'maintenance'),
            where('assignedStaffId', '==', staffId),
            limit(100)
          );
        } else {
          qBookings = query(
            collection(db, 'maintenance'),
            orderBy('serviceDate', 'desc'),
            limit(120)
          );
        }

        const snap = await getDocs(qBookings);
        const bookings = snap.docs.map(d => ({ id: d.id, ...(d.data() as Record<string, any>) }));

        return res.status(200).json({ success: true, bookings });
      } catch (err: any) {
        console.error('[Staff Bookings Error]:', err);
        return res.status(500).json({ error: 'Server Error', message: 'حدث خطأ أثناء جلب قائمة الحجوزات' });
      }
    }

    // POST /api/portal/staff/bookings/update
    if (pathname.includes('update') && req.method === 'POST') {
      const { bookingDocId, status, stage, inspectionNotes, technicianNotes, carMilage, assignedStaffId, cost, isPaid } = req.body || {};

      if (!bookingDocId) {
        return res.status(400).json({ error: 'Validation Error', message: 'معرف طلب الصيانة مطلوب' });
      }

      try {
        const db = await getDb();
        const docRef = doc(db, 'maintenance', bookingDocId);
        const existingSnap = await getDoc(docRef);

        if (!existingSnap.exists()) {
          return res.status(404).json({ error: 'Not Found', message: 'طلب الصيانة غير موجود' });
        }

        const updates: any = {
          updatedAt: new Date().toISOString()
        };

        if (status !== undefined) updates.status = status;
        if (stage !== undefined) updates.stage = stage;
        if (inspectionNotes !== undefined) updates.inspectionNotes = inspectionNotes;
        if (technicianNotes !== undefined) updates.technicianNotes = technicianNotes;
        if (carMilage !== undefined) updates.carMilage = carMilage;
        if (assignedStaffId !== undefined) updates.assignedStaffId = assignedStaffId;
        if (cost !== undefined) updates.cost = cost;
        if (isPaid !== undefined) updates.isPaid = isPaid;

        await updateDoc(docRef, updates);

        return res.status(200).json({
          success: true,
          message: 'تم تحديث بيانات الحجز بنجاح',
          updates
        });
      } catch (err: any) {
        console.error('[Staff Booking Update Error]:', err);
        return res.status(500).json({ error: 'Server Error', message: 'حدث خطأ أثناء تحديث طلب الصيانة' });
      }
    }

    // GET /api/portal/staff/customers
    if (pathname.includes('customers') && req.method === 'GET') {
      const search = String(req.query.search || '').trim().toLowerCase();

      try {
        const db = await getDb();
        const snap = await getDocs(query(collection(db, 'customers'), limit(150)));

        let customers = snap.docs.map(d => {
          const data = d.data() as Record<string, any>;
          const { password, linkVerificationCodeHash, ...cleanData } = data;
          const cleanCars = Array.isArray(cleanData.cars)
            ? cleanData.cars.filter((c: any) => c && !String(c.id || '').startsWith('car_booking_'))
            : [];
          return {
            id: d.id,
            ...cleanData,
            cars: cleanCars
          };
        });

        if (search) {
          customers = customers.filter((c: any) =>
            (c.name && c.name.toLowerCase().includes(search)) ||
            (c.phone && c.phone.includes(search)) ||
            (c.email && c.email.toLowerCase().includes(search))
          );
        } else {
          memoryCustomersCache = customers;
        }

        return res.status(200).json({ success: true, customers });
      } catch (err: any) {
        if (isFirestoreQuotaError(err)) {
          console.warn('[Staff Customers]: Operating in offline quota-exceeded mode.');
          return res.status(200).json({ success: true, customers: memoryCustomersCache, isOffline: true });
        }
        console.error('[Staff Customers Error]:', err);
        return res.status(500).json({ error: 'Server Error', message: 'حدث خطأ أثناء جلب سجلات العملاء' });
      }
    }
  }

  return res.status(404).json({ error: 'Not Found', message: 'المسار غير موجود في بوابة DR.FIX' });
}
