/**
 * Server-side Google Business Profile (GBP) API v4 integration for DR.FIX (www.drfix.repair).
 *
 * Official Google Endpoints Used:
 * - OAuth 2.0 Token Refresh: POST https://oauth2.googleapis.com/token
 *   Scope: https://www.googleapis.com/auth/business.manage
 * - Account Discovery (v1): GET https://mybusinessaccountmanagement.googleapis.com/v1/accounts
 * - Location Discovery (v1): GET https://mybusinessbusinessinformation.googleapis.com/v1/accounts/{accountId}/locations
 * - Reviews List (v4): GET https://mybusiness.googleapis.com/v4/accounts/{accountId}/locations/{locationId}/reviews
 *
 * Security & Compliance:
 * - All OAuth credentials (Client ID, Client Secret, Refresh Token) stay strictly server-side in environment variables.
 * - Never exposes tokens or secrets to frontend responses and never stores OAuth secrets in Firestore.
 * - Uses short-lived in-memory caching only (20 min TTL) to keep reviews fresh and protect quota.
 */

const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const OAUTH_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GBP_SCOPE = 'https://www.googleapis.com/auth/business.manage';
const GBP_ACCOUNTS_BASE = 'https://mybusinessaccountmanagement.googleapis.com/v1';
const GBP_BIZ_INFO_BASE = 'https://mybusinessbusinessinformation.googleapis.com/v1';
const GBP_V4_BASE = 'https://mybusiness.googleapis.com/v4';

const REVIEWS_CACHE_TTL_MS = 20 * 60 * 1000;
const METADATA_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

interface TokenCache {
  accessToken: string;
  expiresAt: number;
}

interface CacheEntry {
  expiresAt: number;
  payload: any;
}

interface NormalizedReviewReply {
  comment: string;
  updateTime: string;
}

interface NormalizedGbpReview {
  id: string;
  name: string;
  rating: number;
  text: string;
  createTime: string;
  updateTime: string;
  publishTime: string;
  googleMapsUri: string;
  authorAttribution: {
    displayName: string;
    photoUri: string;
    uri: string;
  };
  reply: NormalizedReviewReply | null;
}

let cachedAccessToken: TokenCache | null = null;
const reviewsCache = new Map<string, CacheEntry>();
const metadataCache = new Map<string, CacheEntry>();
let lastSuccessfulSyncAt: string | null = null;
let lastResolvedAccountId: string | null = null;
let lastResolvedLocationId: string | null = null;

function setCorsHeaders(req: any, res: any) {
  const origin = req.headers?.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function getGbpConfig() {
  const clientId = (
    process.env.GOOGLE_GBP_CLIENT_ID ||
    process.env.GOOGLE_OAUTH_CLIENT_ID ||
    ''
  ).trim();

  const clientSecret = (
    process.env.GOOGLE_GBP_CLIENT_SECRET ||
    process.env.GOOGLE_OAUTH_CLIENT_SECRET ||
    ''
  ).trim();

  const refreshToken = (
    process.env.GOOGLE_GBP_REFRESH_TOKEN ||
    ''
  ).trim();

  const accountId = normalizeId(
    process.env.GOOGLE_GBP_ACCOUNT_ID || '',
    'accounts'
  );

  const locationId = normalizeLocationId(
    process.env.GOOGLE_GBP_LOCATION_ID || ''
  );

  const explicitRedirectUri = (process.env.GBP_OAUTH_REDIRECT_URI || '').trim();

  return {
    clientId,
    clientSecret,
    refreshToken,
    accountId,
    locationId,
    explicitRedirectUri
  };
}

function normalizeId(raw: string, prefix: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const regex = new RegExp(`^${prefix}\\/([^/]+)$`, 'i');
  const match = trimmed.match(regex);
  if (match?.[1]) return match[1];
  return trimmed.replace(/^\/+|\/+$/g, '');
}

function normalizeLocationId(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  // Supports "locations/123", "accounts/999/locations/123", or "123"
  const nestedMatch = trimmed.match(/locations\/([^/]+)$/i);
  if (nestedMatch?.[1]) return nestedMatch[1];
  return trimmed.replace(/^\/+|\/+$/g, '');
}

function starRatingToNumber(starRating?: string): number {
  switch (String(starRating || '').toUpperCase()) {
    case 'ONE':
      return 1;
    case 'TWO':
      return 2;
    case 'THREE':
      return 3;
    case 'FOUR':
      return 4;
    case 'FIVE':
      return 5;
    default:
      return 5;
  }
}

function formatAddress(addr: any): string {
  if (!addr || typeof addr !== 'object') return '';
  const lines = Array.isArray(addr.addressLines) ? addr.addressLines : [];
  const parts = [
    ...lines,
    addr.locality,
    addr.administrativeArea,
    addr.postalCode
  ]
    .map((p) => String(p || '').trim())
    .filter(Boolean);
  return parts.join('، ');
}

function classifyUpstreamError(status: number, data: any) {
  const rawMessage = String(
    data?.error?.message ||
      data?.error_description ||
      data?.error ||
      ''
  ).trim();
  const apiStatus = String(data?.error?.status || '').toUpperCase();
  const lower = rawMessage.toLowerCase();

  if (
    status === 429 ||
    apiStatus === 'RESOURCE_EXHAUSTED' ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('0 requests') ||
    lower.includes('requests per minute')
  ) {
    return {
      connectionStatus: 'connected_quota_blocked' as const,
      apiApprovalStatus: 'pending_approval' as const,
      code: 'GBP_APPROVAL_PENDING_OR_QUOTA_ZERO',
      message:
        rawMessage ||
        'Google Business Profile API quota is currently 0 QPM or rate-limited (Basic API Access approval required).'
    };
  }

  if (
    status === 401 ||
    lower.includes('invalid_grant') ||
    lower.includes('invalid_client') ||
    lower.includes('unauthorized') ||
    lower.includes('token has been expired')
  ) {
    return {
      connectionStatus: 'oauth_error' as const,
      apiApprovalStatus: 'unknown' as const,
      code: 'GBP_OAUTH_TOKEN_ERROR',
      message:
        rawMessage ||
        'OAuth 2.0 refresh token is invalid, revoked, or expired.'
    };
  }

  if (status === 403 || apiStatus === 'PERMISSION_DENIED') {
    const isApiDisabled =
      lower.includes('has not been used') ||
      lower.includes('is disabled') ||
      lower.includes('access not configured');
    return {
      connectionStatus: 'permission_denied' as const,
      apiApprovalStatus: isApiDisabled ? ('api_disabled' as const) : ('permission_denied' as const),
      code: isApiDisabled ? 'GBP_API_DISABLED' : 'GBP_PERMISSION_DENIED',
      message:
        rawMessage ||
        'The authorized Google account lacks Owner/Manager permission or GBP APIs are disabled in Google Cloud.'
    };
  }

  if (status === 404 || apiStatus === 'NOT_FOUND') {
    return {
      connectionStatus: 'invalid_ids' as const,
      apiApprovalStatus: 'approved' as const,
      code: 'GBP_RESOURCE_NOT_FOUND',
      message:
        rawMessage ||
        'The configured GBP Account ID or Location ID was not found.'
    };
  }

  return {
    connectionStatus: 'upstream_error' as const,
    apiApprovalStatus: 'unknown' as const,
    code: 'GBP_UPSTREAM_ERROR',
    message: rawMessage || `Google Business Profile API error (HTTP ${status}).`
  };
}

function getRedirectUri(req: any, explicit?: string): string {
  if (explicit) return explicit;
  const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (appUrl) {
    return `${appUrl}/api/gbp-reviews?action=oauth-callback`;
  }
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host;
  const proto = req.headers?.['x-forwarded-proto'] || (String(host || '').includes('localhost') ? 'http' : 'https');
  if (host) {
    return `${proto}://${host}/api/gbp-reviews?action=oauth-callback`;
  }
  return 'https://www.drfix.repair/api/gbp-reviews?action=oauth-callback';
}

async function getAccessToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 60_000) {
    return cachedAccessToken.accessToken;
  }

  const { clientId, clientSecret, refreshToken } = getGbpConfig();
  if (!clientId || !clientSecret || !refreshToken) {
    const missing: string[] = [];
    if (!clientId) missing.push('GOOGLE_GBP_CLIENT_ID');
    if (!clientSecret) missing.push('GOOGLE_GBP_CLIENT_SECRET');
    if (!refreshToken) missing.push('GOOGLE_GBP_REFRESH_TOKEN');
    const err: any = new Error(`Missing server OAuth environment variables: ${missing.join(', ')}`);
    err.status = 503;
    err.missingCredentials = true;
    err.missingVars = missing;
    throw err;
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  });

  const tokenRes = await fetch(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });

  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData?.access_token) {
    const classified = classifyUpstreamError(tokenRes.status, tokenData);
    const err: any = new Error(classified.message);
    err.status = tokenRes.status || 401;
    err.classified = classified;
    throw err;
  }

  const expiresInSec = Number(tokenData.expires_in) || 3500;
  cachedAccessToken = {
    accessToken: String(tokenData.access_token),
    expiresAt: Date.now() + expiresInSec * 1000
  };

  return cachedAccessToken.accessToken;
}

async function fetchAccounts(accessToken: string) {
  const res = await fetch(`${GBP_ACCOUNTS_BASE}/accounts`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data?.error?.message || `Accounts API error (${res.status})`);
    err.status = res.status;
    err.classified = classifyUpstreamError(res.status, data);
    throw err;
  }
  const accounts = Array.isArray(data?.accounts) ? data.accounts : [];
  return accounts.map((acc: any) => ({
    name: acc.name || '',
    accountId: normalizeId(acc.name || '', 'accounts'),
    accountName: acc.accountName || acc.name || '',
    type: acc.type || '',
    verificationState: acc.verificationState || ''
  }));
}

async function fetchLocations(accessToken: string, accountId: string) {
  const cleanAccountId = normalizeId(accountId, 'accounts');
  const readMask = 'name,title,storefrontAddress,websiteUri,metadata';
  const url = `${GBP_BIZ_INFO_BASE}/accounts/${encodeURIComponent(cleanAccountId)}/locations?readMask=${encodeURIComponent(readMask)}&pageSize=50`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data?.error?.message || `Business Information API error (${res.status})`);
    err.status = res.status;
    err.classified = classifyUpstreamError(res.status, data);
    throw err;
  }
  const locations = Array.isArray(data?.locations) ? data.locations : [];
  return locations.map((loc: any) => ({
    name: loc.name || '',
    locationId: normalizeLocationId(loc.name || ''),
    title: loc.title || '',
    formattedAddress: formatAddress(loc.storefrontAddress),
    websiteUri: loc.websiteUri || '',
    mapsUri: loc.metadata?.mapsUri || '',
    newReviewUri: loc.metadata?.newReviewUri || '',
    placeId: loc.metadata?.placeId || ''
  }));
}

async function resolveAccountAndLocation(accessToken: string, bypassCache = false) {
  const cfg = getGbpConfig();
  let accountId = cfg.accountId || lastResolvedAccountId || '';
  let locationId = cfg.locationId || lastResolvedLocationId || '';
  let locationMeta: any = null;

  const metaKey = `meta:${accountId || 'auto'}:${locationId || 'auto'}`;
  const cachedMeta = !bypassCache ? metadataCache.get(metaKey) : null;
  if (cachedMeta && cachedMeta.expiresAt > Date.now()) {
    return cachedMeta.payload;
  }

  if (!accountId) {
    const accounts = await fetchAccounts(accessToken);
    if (accounts.length === 0) {
      const err: any = new Error('No Google Business Profile accounts found for this OAuth user.');
      err.status = 404;
      err.classified = {
        connectionStatus: 'invalid_ids',
        apiApprovalStatus: 'approved',
        code: 'GBP_NO_ACCOUNTS',
        message: 'No Google Business Profile accounts found for the authorized Google user.'
      };
      throw err;
    }
    accountId = accounts[0].accountId;
  }

  const locations = await fetchLocations(accessToken, accountId).catch((err) => {
    if (!locationId) throw err;
    return [];
  });

  if (!locationId) {
    if (locations.length === 0) {
      const err: any = new Error(`No locations found under GBP account ${accountId}.`);
      err.status = 404;
      err.classified = {
        connectionStatus: 'invalid_ids',
        apiApprovalStatus: 'approved',
        code: 'GBP_NO_LOCATIONS',
        message: `No business locations found under Google Business Profile account ${accountId}.`
      };
      throw err;
    }
    // Prefer a location matching drfix.repair if multiple exist
    const drFixMatch = locations.find(
      (l: any) =>
        String(l.websiteUri || '').toLowerCase().includes('drfix') ||
        String(l.title || '').toLowerCase().includes('dr.fix') ||
        String(l.title || '').toLowerCase().includes('drfix')
    );
    locationMeta = drFixMatch || locations[0];
    locationId = locationMeta.locationId;
  } else {
    locationMeta = locations.find((l: any) => l.locationId === locationId) || null;
  }

  lastResolvedAccountId = accountId;
  lastResolvedLocationId = locationId;

  const resolved = {
    accountId,
    locationId,
    locationTitle: locationMeta?.title || 'DR.FIX',
    formattedAddress: locationMeta?.formattedAddress || '',
    mapsUri: locationMeta?.mapsUri || '',
    newReviewUri: locationMeta?.newReviewUri || '',
    placeId: locationMeta?.placeId || ''
  };

  metadataCache.set(metaKey, {
    expiresAt: Date.now() + METADATA_CACHE_TTL_MS,
    payload: resolved
  });

  return resolved;
}

function normalizeGbpReview(rev: any, defaultMapsUri: string): NormalizedGbpReview {
  const reviewer = rev?.reviewer || {};
  const displayName = reviewer.isAnonymous
    ? 'عميل خرائط جوجل'
    : String(reviewer.displayName || '').trim() || 'عميل خرائط جوجل';

  const reply = rev?.reviewReply?.comment
    ? {
        comment: String(rev.reviewReply.comment).trim(),
        updateTime: rev.reviewReply.updateTime || ''
      }
    : null;

  return {
    id: rev.reviewId || rev.name || '',
    name: rev.name || '',
    rating: starRatingToNumber(rev.starRating),
    text: String(rev.comment || '').trim(),
    createTime: rev.createTime || '',
    updateTime: rev.updateTime || rev.createTime || '',
    publishTime: rev.createTime || rev.updateTime || '',
    googleMapsUri: defaultMapsUri,
    authorAttribution: {
      displayName,
      photoUri: reviewer.isAnonymous ? '' : String(reviewer.profilePhotoUrl || ''),
      uri: ''
    },
    reply
  };
}

async function fetchGbpReviewsPage(params: {
  accessToken: string;
  accountId: string;
  locationId: string;
  pageSize: number;
  pageToken?: string;
  orderBy?: string;
  mapsUri?: string;
}) {
  const query = new URLSearchParams();
  query.set('pageSize', String(Math.min(Math.max(params.pageSize, 1), 50)));
  if (params.pageToken) {
    query.set('pageToken', params.pageToken);
  }
  if (params.orderBy) {
    query.set('orderBy', params.orderBy);
  }

  const url = `${GBP_V4_BASE}/accounts/${encodeURIComponent(params.accountId)}/locations/${encodeURIComponent(params.locationId)}/reviews?${query.toString()}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${params.accessToken}` }
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err: any = new Error(data?.error?.message || `GBP Reviews API error (${res.status})`);
    err.status = res.status;
    err.classified = classifyUpstreamError(res.status, data);
    throw err;
  }

  const rawReviews = Array.isArray(data?.reviews) ? data.reviews : [];
  const reviews = rawReviews.map((r: any) => normalizeGbpReview(r, params.mapsUri || ''));

  return {
    reviews,
    averageRating: typeof data?.averageRating === 'number' ? data.averageRating : null,
    totalReviewCount: typeof data?.totalReviewCount === 'number' ? data.totalReviewCount : reviews.length,
    nextPageToken: data?.nextPageToken ? String(data.nextPageToken) : null
  };
}

function buildTroubleshooting(code: string, missingVars?: string[]) {
  switch (code) {
    case 'GBP_MISSING_CREDENTIALS':
      return {
        ar: [
          `أضف متغيرات البيئة التالية على الخادم (Vercel / AI Studio Secrets): ${(missingVars || []).join('، ')}.`,
          'لا تضع أي مفاتيح أو رموز OAuth في Firestore أو في متغيرات VITE_* أبداً.',
          'سيستمر الموقع في استخدام Google Places API كبديل مؤقت (حتى 5 تقييمات) لحين اكتمال الإعداد.'
        ],
        en: [
          `Set these server-side environment variables in Vercel / AI Studio Secrets: ${(missingVars || []).join(', ')}.`,
          'Never place OAuth secrets in Firestore or VITE_* client environment variables.',
          'The site automatically uses Google Places API (up to 5 reviews) as a safe fallback meanwhile.'
        ]
      };
    case 'GBP_APPROVAL_PENDING_OR_QUOTA_ZERO':
      return {
        ar: [
          'مشاريع Google Cloud الجديدة تبدأ بحصة 0 QPM افتراضياً في واجهة Google Business Profile API.',
          'قدّم نموذج "Application for Basic API Access" من توثيق Google Business Profile APIs باستخدام رقم مشروع Google Cloud (Project Number) وبريد المالك/المدير.',
          'تأكد من تفعيل 3 واجهات في Google Cloud: My Business Account Management API و My Business Business Information API و Google My Business API.',
          'سيتم استخدام Places API تلقائياً كبديل مؤقت إلى أن تتم الموافقة على الطلب (تستغرق عادة عدة أيام عمل).'
        ],
        en: [
          'New Google Cloud projects start with 0 QPM quota on Google Business Profile APIs until allowlisted.',
          'Submit Google’s "Application for Basic API Access" form using your GCP Project Number and verified Owner/Manager email.',
          'Confirm all 3 APIs are enabled: My Business Account Management API, My Business Business Information API, and Google My Business API.',
          'Places API fallback remains active automatically until Basic API Access is approved.'
        ]
      };
    case 'GBP_OAUTH_TOKEN_ERROR':
      return {
        ar: [
          'تأكد من تغيير حالة شاشة موافقة OAuth (Publishing status) إلى "In Production" في Google Cloud Console — لأن وضع Testing يبطل رمز التحديث بعد 7 أيام.',
          'أعد توليد GOOGLE_GBP_REFRESH_TOKEN باستخدام النطاق https://www.googleapis.com/auth/business.manage وحدّثه في متغيرات البيئة.'
        ],
        en: [
          'Ensure Google Cloud OAuth Consent Screen publishing status is set to "In Production" (Testing mode expires refresh tokens every 7 days).',
          'Re-generate GOOGLE_GBP_REFRESH_TOKEN with scope https://www.googleapis.com/auth/business.manage and update your server environment variables.'
        ]
      };
    case 'GBP_API_DISABLED':
    case 'GBP_PERMISSION_DENIED':
      return {
        ar: [
          'تأكد أن الحساب المستخدم لتوليد رمز OAuth هو مالك (Owner) أو مدير (Manager) لملف نشاط DR.FIX الموثق.',
          'فعّل واجهات: My Business Account Management API و My Business Business Information API و Google My Business API في Google Cloud Console.'
        ],
        en: [
          'Ensure the Google account that authorized OAuth is an Owner or Manager of the verified DR.FIX Business Profile.',
          'Enable My Business Account Management API, My Business Business Information API, and Google My Business API in Google Cloud Console.'
        ]
      };
    default:
      return {
        ar: [
          'تحقق من صحة معرف الحساب GOOGLE_GBP_ACCOUNT_ID ومعرف الموقع GOOGLE_GBP_LOCATION_ID (أو اتركهما فارغين للاكتشاف التلقائي).',
          'اضغط "تحقق ومزامنة الآن" لإعادة المحاولة.'
        ],
        en: [
          'Verify GOOGLE_GBP_ACCOUNT_ID and GOOGLE_GBP_LOCATION_ID (or leave them blank for automatic discovery).',
          'Click "Test & Sync Now" to retry.'
        ]
      };
  }
}

export default async function handler(req: any, res: any) {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const action = String(req.query?.action || req.body?.action || '').trim().toLowerCase();
  const cfg = getGbpConfig();

  // ---------------------------------------------------------------------------
  // Action 1: Admin OAuth 2.0 Helper — Generate Consent URL (server-side Client ID)
  // ---------------------------------------------------------------------------
  if (action === 'oauth-url') {
    if (!cfg.clientId || !cfg.clientSecret) {
      return res.status(503).json({
        ok: false,
        error: 'Set GOOGLE_GBP_CLIENT_ID and GOOGLE_GBP_CLIENT_SECRET on the server first.'
      });
    }
    const redirectUri = getRedirectUri(req, cfg.explicitRedirectUri);
    const params = new URLSearchParams({
      client_id: cfg.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: GBP_SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true'
    });
    return res.status(200).json({
      ok: true,
      url: `${OAUTH_AUTH_URL}?${params.toString()}`,
      redirectUri,
      scope: GBP_SCOPE
    });
  }

  // ---------------------------------------------------------------------------
  // Action 2: Admin OAuth 2.0 Callback — Exchanges code for refresh_token ONCE
  //           Does NOT persist secrets in Firestore; shows token safely to admin
  //           to copy into Vercel / AI Studio Secrets.
  // ---------------------------------------------------------------------------
  if (action === 'oauth-callback') {
    const code = String(req.query?.code || '').trim();
    const oauthErr = String(req.query?.error || '').trim();

    if (oauthErr || !code) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(400).send(`
        <!doctype html>
        <html lang="en">
          <body style="font-family:system-ui;background:#0a0a0a;color:#fff;padding:24px;">
            <h2 style="color:#E31837;">Google Business Profile Authorization Cancelled or Failed</h2>
            <p>${oauthErr || 'Missing authorization code.'}</p>
          </body>
        </html>
      `);
    }

    if (!cfg.clientId || !cfg.clientSecret) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(500).send('<p>Missing GOOGLE_GBP_CLIENT_ID / GOOGLE_GBP_CLIENT_SECRET on server.</p>');
    }

    try {
      const redirectUri = getRedirectUri(req, cfg.explicitRedirectUri);
      const tokenBody = new URLSearchParams({
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      });

      const tokenRes = await fetch(OAUTH_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString()
      });
      const tokenData = await tokenRes.json().catch(() => ({}));

      if (!tokenRes.ok || !tokenData?.access_token) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(400).send(`
          <!doctype html>
          <html><body style="font-family:system-ui;background:#0a0a0a;color:#fff;padding:24px;">
            <h2 style="color:#E31837;">OAuth Exchange Error</h2>
            <pre style="white-space:pre-wrap;">${JSON.stringify(tokenData, null, 2)}</pre>
          </body></html>
        `);
      }

      const refreshToken = String(tokenData.refresh_token || '');
      let discoveredAccount = '';
      let discoveredLocation = '';
      try {
        const accounts = await fetchAccounts(tokenData.access_token);
        if (accounts[0]?.accountId) {
          discoveredAccount = accounts[0].accountId;
          const locs = await fetchLocations(tokenData.access_token, discoveredAccount).catch(() => []);
          if (locs[0]?.locationId) discoveredLocation = locs[0].locationId;
        }
      } catch {
        // Basic API Access might still be 0 QPM until approved; still show refresh_token!
      }

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(`
        <!doctype html>
        <html lang="en">
          <body style="font-family:system-ui;background:#0a0a0a;color:#f5f5f5;padding:24px;line-height:1.5;">
            <h2 style="color:#22c55e;">Authorization Successful</h2>
            <p>Copy these values into your server environment variables (Vercel / AI Studio Secrets). They are NOT stored in Firestore.</p>
            <div style="background:#141414;border:1px solid #333;border-radius:10px;padding:16px;margin:16px 0;font-family:monospace;font-size:13px;word-break:break-all;">
              <div><strong>GOOGLE_GBP_REFRESH_TOKEN=</strong>${refreshToken || '(Google did not return a refresh_token because this app was previously authorized — revoke access at myaccount.google.com/permissions and retry with prompt=consent)'}</div>
              ${discoveredAccount ? `<div style="margin-top:8px;"><strong>GOOGLE_GBP_ACCOUNT_ID=</strong>${discoveredAccount}</div>` : ''}
              ${discoveredLocation ? `<div style="margin-top:8px;"><strong>GOOGLE_GBP_LOCATION_ID=</strong>${discoveredLocation}</div>` : ''}
            </div>
            <script>
              if (window.opener) {
                try {
                  window.opener.postMessage({
                    type: 'GBP_OAUTH_COMPLETE',
                    hasRefreshToken: ${Boolean(refreshToken)},
                    accountId: ${JSON.stringify(discoveredAccount)},
                    locationId: ${JSON.stringify(discoveredLocation)}
                  }, '*');
                } catch (e) {}
              }
            </script>
          </body>
        </html>
      `);
    } catch (err: any) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(500).send(`<p>OAuth Callback Failed: ${err?.message || 'Unknown error'}</p>`);
    }
  }

  // ---------------------------------------------------------------------------
  // Action 3: Admin Account/Location Discovery
  // ---------------------------------------------------------------------------
  if (action === 'discover') {
    try {
      const accessToken = await getAccessToken(true);
      const accounts = await fetchAccounts(accessToken);
      const enrichedAccounts = await Promise.all(
        accounts.map(async (acc: any) => {
          try {
            const locations = await fetchLocations(accessToken, acc.accountId);
            return { ...acc, locations };
          } catch (err: any) {
            return {
              ...acc,
              locations: [],
              locationError: err?.message || 'Unable to list locations'
            };
          }
        })
      );
      return res.status(200).json({
        ok: true,
        accounts: enrichedAccounts
      });
    } catch (err: any) {
      const classified = err?.classified || (err?.missingCredentials
        ? {
            connectionStatus: 'not_configured',
            apiApprovalStatus: 'awaiting_credentials',
            code: 'GBP_MISSING_CREDENTIALS',
            message: err.message
          }
        : {
            connectionStatus: 'upstream_error',
            apiApprovalStatus: 'unknown',
            code: 'GBP_DISCOVERY_ERROR',
            message: err?.message || 'Discovery failed.'
          });

      return res.status(err?.status || 500).json({
        ok: false,
        ...classified,
        missingVars: err?.missingVars || [],
        troubleshooting: buildTroubleshooting(classified.code, err?.missingVars)
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Default / Status / Paginated Reviews Fetch
  // ---------------------------------------------------------------------------
  const isStatusCheck = action === 'status';
  const bypassCache =
    isStatusCheck ||
    String(req.query?.refresh || '').trim() === '1';

  const requestedPageSize = Number(req.query?.pageSize || 12);
  const pageSize = Number.isFinite(requestedPageSize)
    ? Math.min(Math.max(Math.trunc(requestedPageSize), 1), 50)
    : 12;
  const pageToken = String(req.query?.pageToken || '').trim();
  const orderByParam = String(req.query?.orderBy || 'updateTime desc').trim();
  const allowedOrders = new Set(['updateTime desc', 'rating desc', 'rating']);
  const orderBy = allowedOrders.has(orderByParam) ? orderByParam : 'updateTime desc';

  const cacheKey = `gbp:${cfg.accountId || 'auto'}:${cfg.locationId || 'auto'}:${pageSize}:${orderBy}:${pageToken || 'first'}`;
  if (!bypassCache) {
    const cached = reviewsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Cache-Control', 'public, max-age=180, s-maxage=900, stale-while-revalidate=1800');
      return res.status(200).json({ ...cached.payload, cached: true });
    }
  }

  try {
    const accessToken = await getAccessToken(bypassCache);
    const resolved = await resolveAccountAndLocation(accessToken, bypassCache);
    const pageResult = await fetchGbpReviewsPage({
      accessToken,
      accountId: resolved.accountId,
      locationId: resolved.locationId,
      pageSize: isStatusCheck ? 5 : pageSize,
      pageToken: isStatusCheck ? undefined : pageToken || undefined,
      orderBy,
      mapsUri: resolved.mapsUri
    });

    lastSuccessfulSyncAt = new Date().toISOString();

    const payload = {
      ok: true,
      source: 'gbp' as const,
      connectionStatus: 'connected' as const,
      apiApprovalStatus: 'approved' as const,
      accountId: resolved.accountId,
      locationId: resolved.locationId,
      lastSyncAt: lastSuccessfulSyncAt,
      hasOAuthClientConfigured: Boolean(cfg.clientId && cfg.clientSecret),
      place: {
        id: resolved.placeId || resolved.locationId,
        displayName: resolved.locationTitle || 'DR.FIX',
        formattedAddress: resolved.formattedAddress || '',
        rating: pageResult.averageRating,
        userRatingCount: pageResult.totalReviewCount,
        googleMapsUri: resolved.mapsUri || '',
        reviewsUri: resolved.mapsUri || '',
        writeAReviewUri: resolved.newReviewUri || resolved.mapsUri || '',
        reviews: pageResult.reviews
      },
      pagination: {
        pageSize,
        nextPageToken: pageResult.nextPageToken,
        hasMore: Boolean(pageResult.nextPageToken)
      }
    };

    if (!isStatusCheck) {
      reviewsCache.set(cacheKey, {
        expiresAt: Date.now() + REVIEWS_CACHE_TTL_MS,
        payload
      });
      res.setHeader('Cache-Control', 'public, max-age=180, s-maxage=900, stale-while-revalidate=1800');
    }

    return res.status(200).json(payload);
  } catch (err: any) {
    const classified = err?.classified || (err?.missingCredentials
      ? {
          connectionStatus: 'not_configured',
          apiApprovalStatus: 'awaiting_credentials',
          code: 'GBP_MISSING_CREDENTIALS',
          message: err.message
        }
      : {
          connectionStatus: 'upstream_error',
          apiApprovalStatus: 'unknown',
          code: 'GBP_UPSTREAM_ERROR',
          message: err?.message || 'Unable to reach Google Business Profile API.'
        });

    const payload = {
      ok: false,
      source: 'gbp' as const,
      fallbackRequired: true,
      connectionStatus: classified.connectionStatus,
      apiApprovalStatus: classified.apiApprovalStatus,
      code: classified.code,
      error: classified.message,
      accountId: cfg.accountId || lastResolvedAccountId || '',
      locationId: cfg.locationId || lastResolvedLocationId || '',
      lastSyncAt: lastSuccessfulSyncAt,
      hasOAuthClientConfigured: Boolean(cfg.clientId && cfg.clientSecret),
      missingVars: err?.missingVars || [],
      troubleshooting: buildTroubleshooting(classified.code, err?.missingVars)
    };

    // For status calls or expected fallback triggers, return structured status cleanly
    const httpStatus = isStatusCheck ? 200 : err?.status || 503;
    return res.status(httpStatus).json(payload);
  }
}
