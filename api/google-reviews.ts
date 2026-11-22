/**
 * Server-side Google Maps Platform Places API (New) proxy for DR.FIX.
 * Follows Places API (New) specification:
 * - Place Details (New): GET https://places.googleapis.com/v1/places/{placeId}
 * - Text Search (New): POST https://places.googleapis.com/v1/places:searchText
 * Keeps the API key server-side and bypasses browser CORS restrictions on googleapis.com (CF1).
 * Uses short-lived in-memory caching (30 min TTL) only for live HTTP responses to protect demo quota.
 */

const PLACES_BASE_URL = 'https://places.googleapis.com/v1';
const SOLUTION_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
const CACHE_TTL_MS = 30 * 60 * 1000;

interface CacheEntry {
  expiresAt: number;
  status: number;
  payload: any;
}

const responseCache = new Map<string, CacheEntry>();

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

function getMapsApiKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
}

function extractPlaceId(input?: string): string {
  if (!input || typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (/^places\/[A-Za-z0-9_-]+$/.test(trimmed)) {
    return trimmed.replace(/^places\//, '');
  }
  if (/^[A-Za-z0-9_-]{20,}$/.test(trimmed) && !trimmed.includes('http')) {
    return trimmed;
  }
  const queryPlaceIdMatch = trimmed.match(/(?:place_?id[:=])([A-Za-z0-9_-]{15,})/i);
  if (queryPlaceIdMatch?.[1]) {
    return queryPlaceIdMatch[1];
  }
  const chijMatch = trimmed.match(/(ChIJ[A-Za-z0-9_-]{10,})/);
  if (chijMatch?.[1]) {
    return chijMatch[1];
  }
  return '';
}

async function resolveMapsUrlToPlaceOrQuery(rawInput: string): Promise<{ placeId: string; fallbackQuery: string }> {
  const directId = extractPlaceId(rawInput);
  if (directId) return { placeId: directId, fallbackQuery: '' };

  const trimmed = String(rawInput || '').trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    return { placeId: '', fallbackQuery: trimmed };
  }

  let finalUrl = trimmed;
  try {
    const parsed = new URL(trimmed);
    const allowedHosts = [
      'maps.app.goo.gl',
      'goo.gl',
      'g.page',
      'www.google.com',
      'google.com',
      'maps.google.com',
      'search.google.com'
    ];
    if (allowedHosts.some((h) => parsed.hostname === h || parsed.hostname.endsWith(`.${h}`))) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(trimmed, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DRFIX-Reviews/1.0)' }
      });
      clearTimeout(timeout);
      if (res.url) finalUrl = res.url;
    }
  } catch {
    // Keep original URL if redirect resolution fails
  }

  const resolvedId = extractPlaceId(finalUrl);
  if (resolvedId) return { placeId: resolvedId, fallbackQuery: '' };

  // Extract readable business name from /maps/place/<NAME>/...
  const placeNameMatch = finalUrl.match(/\/maps\/place\/([^/@?]+)/i);
  if (placeNameMatch?.[1]) {
    try {
      const decodedName = decodeURIComponent(placeNameMatch[1].replace(/\+/g, ' ')).trim();
      if (decodedName) return { placeId: '', fallbackQuery: decodedName };
    } catch {}
  }

  // Extract ?q=... or ?query=...
  try {
    const u = new URL(finalUrl);
    const q = u.searchParams.get('q') || u.searchParams.get('query') || '';
    if (q.trim()) return { placeId: '', fallbackQuery: q.trim() };
  } catch {}

  return { placeId: '', fallbackQuery: '' };
}

function normalizePlaceResult(place: any) {
  if (!place || typeof place !== 'object') return null;
  const reviews = Array.isArray(place.reviews)
    ? place.reviews.map((rev: any, index: number) => ({
        id: rev.name || `g-rev-${index}`,
        name: rev.name || '',
        rating: typeof rev.rating === 'number' ? rev.rating : 5,
        text: rev.text?.text || rev.originalText?.text || '',
        languageCode: rev.text?.languageCode || rev.originalText?.languageCode || '',
        relativePublishTimeDescription: rev.relativePublishTimeDescription || '',
        publishTime: rev.publishTime || '',
        googleMapsUri: rev.googleMapsUri || place.googleMapsLinks?.reviewsUri || place.googleMapsUri || '',
        flagContentUri: rev.flagContentUri || '',
        authorAttribution: {
          displayName: rev.authorAttribution?.displayName || 'Google User',
          uri: rev.authorAttribution?.uri || '',
          photoUri: rev.authorAttribution?.photoUri || ''
        }
      }))
    : [];

  return {
    id: place.id || (typeof place.name === 'string' ? place.name.replace(/^places\//, '') : ''),
    displayName: place.displayName?.text || '',
    displayNameLanguage: place.displayName?.languageCode || '',
    formattedAddress: place.formattedAddress || '',
    rating: typeof place.rating === 'number' ? place.rating : null,
    userRatingCount: typeof place.userRatingCount === 'number' ? place.userRatingCount : 0,
    googleMapsUri: place.googleMapsUri || place.googleMapsLinks?.placeUri || '',
    reviewsUri: place.googleMapsLinks?.reviewsUri || place.googleMapsUri || '',
    writeAReviewUri: place.googleMapsLinks?.writeAReviewUri || place.googleMapsLinks?.reviewsUri || place.googleMapsUri || '',
    reviews
  };
}

function isQuotaError(status: number, data: any): boolean {
  if (status === 429) return true;
  const apiStatus = data?.error?.status;
  const apiMsg = String(data?.error?.message || '');
  return (
    apiStatus === 'RESOURCE_EXHAUSTED' ||
    apiMsg.toLowerCase().includes('quota') ||
    apiMsg.toLowerCase().includes('rate limit')
  );
}

export default async function handler(req: any, res: any) {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const apiKey = getMapsApiKey();
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      missingKey: true,
      error: 'Google Maps API key is not configured on the server.'
    });
  }

  const action = String(req.query?.action || req.body?.action || '').trim().toLowerCase();
  const langParam = String(req.query?.lang || req.body?.lang || 'ar').trim().toLowerCase();
  const languageCode = langParam === 'en' ? 'en' : 'ar';

  const rawPlaceInput = String(req.query?.placeId || req.body?.placeId || '').trim();
  const resolvedInput = rawPlaceInput
    ? await resolveMapsUrlToPlaceOrQuery(rawPlaceInput)
    : { placeId: '', fallbackQuery: '' };
  const extractedPlaceId = resolvedInput.placeId;
  const rawQuery = String(req.query?.query || req.body?.query || '').trim() || resolvedInput.fallbackQuery;

  // Mode 1: Text Search (New) — used for admin place discovery/binding or explicit query lookup
  if (action === 'search' || (!extractedPlaceId && rawQuery)) {
    const searchQuery = rawQuery || rawPlaceInput;
    if (!searchQuery) {
      return res.status(400).json({
        ok: false,
        error: 'يرجى إدخال اسم النشاط التجاري أو رابط خرائط جوجل للبحث.'
      });
    }

    const pageSize = action === 'search' ? 5 : 1;
    const cacheKey = `search:${languageCode}:${pageSize}:${searchQuery.toLowerCase()}`;
    const cached = responseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600');
      return res.status(cached.status).json({ ...cached.payload, cached: true });
    }

    try {
      const fieldMask = [
        'places.id',
        'places.displayName',
        'places.formattedAddress',
        'places.rating',
        'places.userRatingCount',
        'places.reviews',
        'places.googleMapsUri',
        'places.googleMapsLinks.writeAReviewUri',
        'places.googleMapsLinks.reviewsUri',
        'places.googleMapsLinks.placeUri'
      ].join(',');

      const upstreamRes = await fetch(`${PLACES_BASE_URL}/places:searchText`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': fieldMask,
          'X-Goog-Maps-Solution-ID': SOLUTION_ATTRIBUTION_ID
        },
        body: JSON.stringify({
          textQuery: searchQuery,
          languageCode,
          regionCode: 'SA',
          pageSize
        })
      });

      const data = await upstreamRes.json().catch(() => ({}));

      if (!upstreamRes.ok) {
        const quotaExceeded = isQuotaError(upstreamRes.status, data);
        return res.status(quotaExceeded ? 429 : upstreamRes.status).json({
          ok: false,
          quotaExceeded,
          error: data?.error?.message || `Places Text Search error (${upstreamRes.status})`,
          status: data?.error?.status || upstreamRes.status
        });
      }

      const normalizedPlaces = Array.isArray(data?.places)
        ? data.places.map(normalizePlaceResult).filter(Boolean)
        : [];

      const payload = {
        ok: true,
        mode: action === 'search' ? 'search' : 'single',
        places: normalizedPlaces,
        place: normalizedPlaces[0] || null
      };

      responseCache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        status: 200,
        payload
      });

      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600');
      return res.status(200).json(payload);
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Failed to query Google Places Text Search'
      });
    }
  }

  // Mode 2: Place Details (New) by verified Place ID
  if (!extractedPlaceId) {
    return res.status(200).json({
      ok: true,
      configured: false,
      place: null,
      places: []
    });
  }

  const cacheKey = `details:${languageCode}:${extractedPlaceId}`;
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600');
    return res.status(cached.status).json({ ...cached.payload, cached: true });
  }

  try {
    const fieldMask = [
      'id',
      'displayName',
      'formattedAddress',
      'rating',
      'userRatingCount',
      'reviews',
      'googleMapsUri',
      'googleMapsLinks.writeAReviewUri',
      'googleMapsLinks.reviewsUri',
      'googleMapsLinks.placeUri'
    ].join(',');

    const url = `${PLACES_BASE_URL}/places/${encodeURIComponent(extractedPlaceId)}?languageCode=${encodeURIComponent(languageCode)}`;
    const upstreamRes = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': fieldMask,
        'X-Goog-Maps-Solution-ID': SOLUTION_ATTRIBUTION_ID
      }
    });

    const data = await upstreamRes.json().catch(() => ({}));

    if (!upstreamRes.ok) {
      const quotaExceeded = isQuotaError(upstreamRes.status, data);
      return res.status(quotaExceeded ? 429 : upstreamRes.status).json({
        ok: false,
        quotaExceeded,
        error: data?.error?.message || `Place Details error (${upstreamRes.status})`,
        status: data?.error?.status || upstreamRes.status
      });
    }

    const normalized = normalizePlaceResult(data);
    const payload = {
      ok: true,
      configured: true,
      mode: 'details',
      place: normalized,
      places: normalized ? [normalized] : []
    };

    responseCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      status: 200,
      payload
    });

    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600');
    return res.status(200).json(payload);
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Failed to fetch Place Details from Google Maps'
    });
  }
}
