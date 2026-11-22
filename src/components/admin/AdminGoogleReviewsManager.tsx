import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Search,
  Star,
  MapPin,
  ExternalLink,
  CheckCircle2,
  Loader2,
  Link2,
  Unlink,
  AlertCircle,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  KeyRound,
  Compass,
  Clock,
  AlertTriangle
} from 'lucide-react';
import { cn } from '../../lib/utils';
import type { GooglePlaceReviewSummary } from '../GoogleMapsReviews';

interface GbpStatusResponse {
  ok: boolean;
  source: 'gbp';
  connectionStatus: string;
  apiApprovalStatus: string;
  code?: string;
  error?: string;
  accountId?: string;
  locationId?: string;
  lastSyncAt?: string | null;
  hasOAuthClientConfigured?: boolean;
  missingVars?: string[];
  troubleshooting?: {
    ar: string[];
    en: string[];
  };
  place?: GooglePlaceReviewSummary;
}

interface DiscoveredLocation {
  locationId: string;
  title: string;
  formattedAddress?: string;
  websiteUri?: string;
  placeId?: string;
}

interface DiscoveredAccount {
  accountId: string;
  accountName: string;
  type?: string;
  verificationState?: string;
  locations: DiscoveredLocation[];
  locationError?: string;
}

interface AdminGoogleReviewsManagerProps {
  lang: 'ar' | 'en';
  googlePlaceId?: string;
  googlePlaceName?: string;
  googleMapsReviewUrl?: string;
  onSavePlaceBinding: (payload: {
    googlePlaceId: string;
    googlePlaceName: string;
    googleMapsReviewUrl: string;
  }) => Promise<void>;
}

function getConnectionStatusDisplay(status: string, lang: 'ar' | 'en') {
  switch (status) {
    case 'connected':
      return {
        label: lang === 'ar' ? 'متصل بنجاح (GBP API v4)' : 'Connected (GBP API v4)',
        colorClass: 'text-emerald-400',
        Icon: CheckCircle2
      };
    case 'connected_quota_blocked':
      return {
        label:
          lang === 'ar'
            ? 'متصل — بانتظار اعتماد الحصة (0 QPM)'
            : 'Connected — Quota Pending (0 QPM)',
        colorClass: 'text-amber-400',
        Icon: AlertTriangle
      };
    case 'oauth_error':
      return {
        label: lang === 'ar' ? 'خطأ في رمز OAuth 2.0' : 'OAuth 2.0 Token Error',
        colorClass: 'text-red-400',
        Icon: AlertCircle
      };
    case 'permission_denied':
      return {
        label:
          lang === 'ar'
            ? 'صلاحيات مرفوضة أو API معطلة'
            : 'Permission Denied / API Disabled',
        colorClass: 'text-red-400',
        Icon: AlertCircle
      };
    case 'invalid_ids':
      return {
        label:
          lang === 'ar'
            ? 'معرف الحساب أو الموقع غير صالح'
            : 'Invalid Account / Location ID',
        colorClass: 'text-amber-400',
        Icon: AlertTriangle
      };
    case 'not_configured':
    default:
      return {
        label:
          lang === 'ar'
            ? 'غير مهيأ (Places API يعمل كبديل)'
            : 'Not Configured (Places Fallback Active)',
        colorClass: 'text-amber-300',
        Icon: KeyRound
      };
  }
}

function getApprovalStatusDisplay(status: string, lang: 'ar' | 'en') {
  switch (status) {
    case 'approved':
      return {
        label: lang === 'ar' ? 'معتمد ومفعّل (300 QPM)' : 'Approved (300 QPM)',
        colorClass: 'text-emerald-400'
      };
    case 'pending_approval':
      return {
        label:
          lang === 'ar'
            ? 'بانتظار موافقة Basic API Access (0 QPM)'
            : 'Pending Basic API Access Approval (0 QPM)',
        colorClass: 'text-amber-400'
      };
    case 'api_disabled':
      return {
        label:
          lang === 'ar'
            ? 'الواجهات غير مفعّلة في Google Cloud'
            : 'APIs Disabled in Google Cloud',
        colorClass: 'text-red-400'
      };
    case 'permission_denied':
      return {
        label:
          lang === 'ar'
            ? 'الحساب لا يملك صلاحية Owner/Manager'
            : 'Missing Owner/Manager Permission',
        colorClass: 'text-red-400'
      };
    case 'awaiting_credentials':
      return {
        label:
          lang === 'ar'
            ? 'بانتظار متغيرات OAuth على الخادم'
            : 'Awaiting Server OAuth Credentials',
        colorClass: 'text-gray-300'
      };
    default:
      return {
        label: lang === 'ar' ? 'قيد الفحص / غير محدد' : 'Unknown / Unverified',
        colorClass: 'text-gray-400'
      };
  }
}

function formatSyncTimestamp(iso: string | null | undefined, lang: 'ar' | 'en'): string {
  if (!iso) {
    return lang === 'ar' ? 'لم تتم المزامنة بعد' : 'Not synced yet';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  } catch {
    return iso;
  }
}

export const AdminGoogleReviewsManager: React.FC<AdminGoogleReviewsManagerProps> = ({
  lang,
  googlePlaceId,
  googlePlaceName,
  googleMapsReviewUrl,
  onSavePlaceBinding
}) => {
  // Primary: Google Business Profile API state
  const [gbpStatus, setGbpStatus] = useState<GbpStatusResponse | null>(null);
  const [loadingGbp, setLoadingGbp] = useState<boolean>(true);
  const [discovering, setDiscovering] = useState<boolean>(false);
  const [discoveredAccounts, setDiscoveredAccounts] = useState<DiscoveredAccount[] | null>(null);
  const [oauthNotice, setOauthNotice] = useState<string | null>(null);

  // Fallback: Places API state
  const [searchQuery, setSearchQuery] = useState(googlePlaceName || '');
  const [directPlaceId, setDirectPlaceId] = useState(googlePlaceId || '');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<GooglePlaceReviewSummary[]>([]);

  const [linkedPlace, setLinkedPlace] = useState<GooglePlaceReviewSummary | null>(null);
  const [loadingLinked, setLoadingLinked] = useState(false);
  const [linkedError, setLinkedError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadGbpStatus = async (bypassCache = false) => {
    setLoadingGbp(true);
    try {
      const res = await fetch(
        `/api/gbp-reviews?action=status${bypassCache ? '&refresh=1' : ''}`
      );
      const data = await res.json().catch(() => ({}));
      setGbpStatus(data);
    } catch {
      setGbpStatus({
        ok: false,
        source: 'gbp',
        connectionStatus: 'upstream_error',
        apiApprovalStatus: 'unknown',
        error:
          lang === 'ar'
            ? 'تعذر الاتصال بنقطة فحص Google Business Profile على الخادم.'
            : 'Failed to reach /api/gbp-reviews status endpoint.'
      });
    } finally {
      setLoadingGbp(false);
    }
  };

  useEffect(() => {
    loadGbpStatus(false);
  }, []);

  useEffect(() => {
    const handleOAuthMessage = (event: MessageEvent) => {
      if (event.data?.type === 'GBP_OAUTH_COMPLETE') {
        setOauthNotice(
          event.data.hasRefreshToken
            ? lang === 'ar'
              ? 'تم توليد رمز التحديث (Refresh Token) بنجاح في النافذة المنبثقة. انسخه وأضفه إلى متغيرات البيئة في Vercel ثم اضغط "فحص ومزامنة الآن".'
              : 'Refresh token generated in popup. Add GOOGLE_GBP_REFRESH_TOKEN to your server environment variables, then click Test & Sync Now.'
            : lang === 'ar'
              ? 'تمت المصادقة ولكن لم يُرجع جوجل Refresh Token جديد؛ ألغِ إذن التطبيق من حساب جوجل ثم أعد المحاولة.'
              : 'Authorized, but Google did not issue a new refresh token. Revoke app access in your Google Account permissions and retry.'
        );
        loadGbpStatus(true);
      }
    };
    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [lang]);

  const handleDiscoverIds = async () => {
    setDiscovering(true);
    setDiscoveredAccounts(null);
    try {
      const res = await fetch('/api/gbp-reviews?action=discover');
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && Array.isArray(data.accounts)) {
        setDiscoveredAccounts(data.accounts);
      } else {
        setGbpStatus((prev) => ({
          ...(prev || { source: 'gbp' }),
          ...data,
          ok: false
        }));
      }
    } finally {
      setDiscovering(false);
    }
  };

  const handleStartOAuthPopup = async () => {
    setOauthNotice(null);
    try {
      const res = await fetch('/api/gbp-reviews?action=oauth-url');
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        setOauthNotice(
          data?.error ||
            (lang === 'ar'
              ? 'يجب ضبط GOOGLE_GBP_CLIENT_ID و GOOGLE_GBP_CLIENT_SECRET على الخادم أولاً.'
              : 'Configure GOOGLE_GBP_CLIENT_ID and GOOGLE_GBP_CLIENT_SECRET on the server first.')
        );
        return;
      }
      const popup = window.open(data.url, 'gbp_oauth', 'width=640,height=720');
      if (!popup) {
        setOauthNotice(
          lang === 'ar'
            ? 'يرجى السماح للنوافذ المنبثقة (Popups) لفتح شاشة موافقة جوجل.'
            : 'Please allow popups in your browser to complete Google OAuth authorization.'
        );
      }
    } catch {
      setOauthNotice(
        lang === 'ar'
          ? 'تعذر فتح رابط تفويض Google OAuth.'
          : 'Unable to initiate Google OAuth flow.'
      );
    }
  };

  useEffect(() => {
    setDirectPlaceId(googlePlaceId || '');
  }, [googlePlaceId]);

  const loadLinkedPlace = async (placeIdToFetch: string) => {
    const cleanId = placeIdToFetch.trim();
    if (!cleanId) {
      setLinkedPlace(null);
      setLinkedError(null);
      return;
    }

    setLoadingLinked(true);
    setLinkedError(null);
    try {
      const res = await fetch(
        `/api/google-reviews?placeId=${encodeURIComponent(cleanId)}&lang=${lang}`
      );
      const data = await res.json().catch(() => ({}));

      if (
        res.status === 429 ||
        data?.quotaExceeded ||
        data?.error?.status === 'RESOURCE_EXHAUSTED'
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setLinkedError(
          lang === 'ar'
            ? 'تم بلوغ الحد اليومي المؤقت لطلبات خرائط جوجل.'
            : 'Google Maps Platform request quota reached.'
        );
        return;
      }

      if (!res.ok || !data?.ok || !data?.place) {
        setLinkedError(
          data?.error ||
            (lang === 'ar'
              ? 'تعذر جلب تفاصيل ملف خرائط جوجل.'
              : 'Failed to load place details.')
        );
        return;
      }

      setLinkedPlace(data.place);
    } catch {
      setLinkedError(
        lang === 'ar'
          ? 'خطأ في الاتصال بخادم التقييمات.'
          : 'Network error loading place details.'
      );
    } finally {
      setLoadingLinked(false);
    }
  };

  useEffect(() => {
    if (googlePlaceId && googlePlaceId.trim()) {
      loadLinkedPlace(googlePlaceId);
    } else {
      setLinkedPlace(null);
      setLinkedError(null);
    }
  }, [googlePlaceId, lang]);

  const handleSearchPlaces = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(
        `/api/google-reviews?action=search&query=${encodeURIComponent(q)}&lang=${lang}`
      );
      const data = await res.json().catch(() => ({}));

      if (
        res.status === 429 ||
        data?.quotaExceeded ||
        data?.error?.status === 'RESOURCE_EXHAUSTED'
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setSearchError(
          lang === 'ar'
            ? 'تم بلوغ الحد اليومي المؤقت لطلبات خرائط جوجل.'
            : 'Google Maps Platform request quota reached.'
        );
        setCandidates([]);
        return;
      }

      if (!res.ok || !data?.ok) {
        setSearchError(
          data?.error ||
            (lang === 'ar' ? 'تعذر البحث في خرائط جوجل.' : 'Search failed.')
        );
        setCandidates([]);
        return;
      }

      const list: GooglePlaceReviewSummary[] = Array.isArray(data.places)
        ? data.places
        : [];
      setCandidates(list);
      if (list.length === 0) {
        setSearchError(
          lang === 'ar'
            ? 'لم يتم العثور على نتائج مطابقة في خرائط جوجل. جرّب كتابة الاسم التجاري مع المدينة (مثال: Dr.Fix جدة).'
            : 'No matching businesses found on Google Maps.'
        );
      }
    } catch {
      setSearchError(
        lang === 'ar' ? 'تعذر الاتصال بخدمة البحث.' : 'Network error during search.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handleBindCandidate = async (place: GooglePlaceReviewSummary) => {
    setSavingId(place.id);
    try {
      await onSavePlaceBinding({
        googlePlaceId: place.id,
        googlePlaceName: place.displayName || '',
        googleMapsReviewUrl:
          place.writeAReviewUri || place.reviewsUri || place.googleMapsUri || ''
      });
      setCandidates([]);
    } finally {
      setSavingId(null);
    }
  };

  const handleBindDirectPlaceId = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = directPlaceId.trim();
    if (!clean) return;
    setSavingId('direct');
    try {
      const res = await fetch(
        `/api/google-reviews?placeId=${encodeURIComponent(clean)}&lang=${lang}`
      );
      const data = await res.json().catch(() => ({}));
      if (
        res.status === 429 ||
        data?.quotaExceeded ||
        data?.error?.status === 'RESOURCE_EXHAUSTED'
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setSearchError(
          lang === 'ar' ? 'تم بلوغ الحد اليومي لطلبات خرائط جوجل.' : 'Quota reached.'
        );
        return;
      }
      if (!res.ok || !data?.ok || !data?.place) {
        setSearchError(
          data?.error ||
            (lang === 'ar'
              ? 'تعذر التحقق من معرف المكان (Place ID).'
              : 'Invalid Place ID.')
        );
        return;
      }
      await onSavePlaceBinding({
        googlePlaceId: data.place.id || clean,
        googlePlaceName: data.place.displayName || '',
        googleMapsReviewUrl:
          data.place.writeAReviewUri ||
          data.place.reviewsUri ||
          data.place.googleMapsUri ||
          ''
      });
      setSearchError(null);
    } finally {
      setSavingId(null);
    }
  };

  const handleUnlink = async () => {
    setSavingId('unlink');
    try {
      await onSavePlaceBinding({
        googlePlaceId: '',
        googlePlaceName: '',
        googleMapsReviewUrl: ''
      });
      setLinkedPlace(null);
      setDirectPlaceId('');
    } finally {
      setSavingId(null);
    }
  };

  const connDisplay = getConnectionStatusDisplay(
    gbpStatus?.connectionStatus || 'not_configured',
    lang
  );
  const approvalDisplay = getApprovalStatusDisplay(
    gbpStatus?.apiApprovalStatus || 'awaiting_credentials',
    lang
  );
  const ConnIcon = connDisplay.Icon;
  const troubleshootingList =
    lang === 'ar'
      ? gbpStatus?.troubleshooting?.ar || []
      : gbpStatus?.troubleshooting?.en || [];

  return (
    <motion.div
      key="google-reviews-admin"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* =====================================================================
          PHASE 4: GOOGLE BUSINESS PROFILE API CONNECTION & DIAGNOSTICS
          ===================================================================== */}
      <div className="bg-[#111111] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <ShieldCheck className="w-4 h-4 text-brand-red shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'المصدر الرئيسي · Google Business Profile API v4'
                  : 'Primary Source · Google Business Profile API v4'}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white">
              {lang === 'ar'
                ? 'حالة الربط مع ملف النشاط التجاري على جوجل'
                : 'Google Business Profile Connection'}
            </h2>
            <p className="text-xs text-gray-400">
              {lang === 'ar'
                ? 'يعرض جميع تقييمات العملاء الحقيقية مع الترقيم (50/صفحة) والردود الرسمية. جميع أسرار OAuth محفوظة في متغيرات البيئة على الخادم فقط.'
                : 'Fetches all genuine reviews with pagination (up to 50/page) and owner replies. OAuth credentials remain strictly server-side.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadGbpStatus(true)}
              disabled={loadingGbp}
              className="px-4 py-2 rounded-xl bg-brand-red hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', loadingGbp && 'animate-spin')} />
              <span>
                {lang === 'ar' ? 'فحص ومزامنة الآن' : 'Test & Sync Now'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDiscoverIds}
              disabled={discovering}
              className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            >
              {discovering ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Compass className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>
                {lang === 'ar'
                  ? 'اكتشاف الحساب والموقع'
                  : 'Discover Account & Location'}
              </span>
            </button>

            {gbpStatus?.hasOAuthClientConfigured && (
              <button
                type="button"
                onClick={handleStartOAuthPopup}
                className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {lang === 'ar' ? 'توليد رمز OAuth' : 'Authorize OAuth'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Status Grid (Single-Elevation, Tabular Numerals, Hairline Separators) */}
        {loadingGbp && !gbpStatus ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin text-brand-red" />
            <span>
              {lang === 'ar'
                ? 'جاري فحص حالة Google Business Profile API...'
                : 'Checking Google Business Profile API status...'}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 border-b border-white/10 pb-5">
            <div className="space-y-1">
              <div className="text-[11px] text-gray-400">
                {lang === 'ar' ? 'حالة الاتصال' : 'Connection Status'}
              </div>
              <div
                className={cn(
                  'text-xs sm:text-sm font-bold flex items-center gap-1.5',
                  connDisplay.colorClass
                )}
              >
                <ConnIcon className="w-4 h-4 shrink-0" />
                <span>{connDisplay.label}</span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] text-gray-400">
                {lang === 'ar' ? 'حالة اعتماد API' : 'API Approval Status'}
              </div>
              <div className={cn('text-xs sm:text-sm font-bold', approvalDisplay.colorClass)}>
                {approvalDisplay.label}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] text-gray-400">
                {lang === 'ar' ? 'معرّف الحساب (Account ID)' : 'Account ID'}
              </div>
              <div
                className="text-xs sm:text-sm font-mono tabular-nums text-white truncate"
                dir="ltr"
              >
                {gbpStatus?.accountId || (lang === 'ar' ? 'غير مضبوط' : 'Not set')}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] text-gray-400">
                {lang === 'ar' ? 'معرّف الموقع (Location ID)' : 'Location ID'}
              </div>
              <div
                className="text-xs sm:text-sm font-mono tabular-nums text-white truncate"
                dir="ltr"
              >
                {gbpStatus?.locationId || (lang === 'ar' ? 'غير مضبوط' : 'Not set')}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] text-gray-400">
                {lang === 'ar' ? 'آخر مزامنة ناجحة' : 'Last Successful Sync'}
              </div>
              <div className="text-xs sm:text-sm font-medium tabular-nums text-gray-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                <span>{formatSyncTimestamp(gbpStatus?.lastSyncAt, lang)}</span>
              </div>
            </div>
          </div>
        )}

        {oauthNotice && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200">
            {oauthNotice}
          </div>
        )}

        {/* Error & Troubleshooting Instructions */}
        {gbpStatus && !gbpStatus.ok && (
          <div className="bg-black/40 border border-amber-500/25 rounded-xl p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-200">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-white">
                  {lang === 'ar'
                    ? 'تفاصيل الحالة وإجراءات التفعيل المطلوبة'
                    : 'Diagnostic Message & Troubleshooting Steps'}
                </div>
                {gbpStatus.error && (
                  <p className="font-mono text-[11px] text-amber-200 break-words" dir="ltr">
                    {gbpStatus.error}
                  </p>
                )}
              </div>
            </div>

            {troubleshootingList.length > 0 && (
              <ul className="space-y-1.5 text-xs text-gray-300 list-disc list-inside">
                {troubleshootingList.map((step, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Discovered GBP Accounts & Locations List */}
        {discoveredAccounts && discoveredAccounts.length > 0 && (
          <div className="bg-black/40 border border-white/10 rounded-xl p-4 space-y-3">
            <h3 className="text-xs font-bold text-white">
              {lang === 'ar'
                ? 'الحسابات والمواقع المكتشفة (انسخ المعرّفات إلى متغيرات الخادم):'
                : 'Discovered GBP Accounts & Locations (Copy IDs to Server Env Vars):'}
            </h3>
            <div className="space-y-2.5">
              {discoveredAccounts.map((acc) => (
                <div key={acc.accountId} className="space-y-1.5 border-b border-white/10 pb-2.5 last:border-b-0 last:pb-0">
                  <div className="text-xs font-bold text-white flex flex-wrap items-center gap-2">
                    <span>{acc.accountName}</span>
                    <span className="font-mono text-[11px] text-amber-300" dir="ltr">
                      GOOGLE_GBP_ACCOUNT_ID={acc.accountId}
                    </span>
                  </div>
                  {acc.locationError ? (
                    <p className="text-[11px] text-amber-300">{acc.locationError}</p>
                  ) : (
                    <div className="space-y-1">
                      {acc.locations.map((loc) => (
                        <div
                          key={loc.locationId}
                          className="text-[11px] text-gray-300 flex flex-wrap items-center gap-3"
                        >
                          <span className="font-semibold text-white">{loc.title}</span>
                          <span className="font-mono text-emerald-400" dir="ltr">
                            GOOGLE_GBP_LOCATION_ID={loc.locationId}
                          </span>
                          {loc.placeId && (
                            <span className="font-mono text-gray-400" dir="ltr">
                              PlaceID: {loc.placeId}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Live GBP Summary + Latest Reviews Preview when Connected */}
        {gbpStatus?.ok && gbpStatus.place && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-gray-300">
              <div className="flex items-center gap-3">
                <span className="font-bold text-white text-sm">
                  {gbpStatus.place.displayName}
                </span>
                {typeof gbpStatus.place.rating === 'number' && (
                  <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-400 tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-amber-400" />
                    {gbpStatus.place.rating.toFixed(1)}
                  </span>
                )}
                <span className="tabular-nums">
                  ({gbpStatus.place.userRatingCount}{' '}
                  {lang === 'ar' ? 'تقييم حقيقي إجمالي' : 'total genuine reviews'})
                </span>
              </div>
              {gbpStatus.place.googleMapsUri && (
                <a
                  href={gbpStatus.place.googleMapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand-red hover:underline font-bold inline-flex items-center gap-1"
                >
                  <span>{lang === 'ar' ? 'إدارة الردود في جوجل' : 'Manage Replies on Google'}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            {gbpStatus.place.reviews.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {gbpStatus.place.reviews.slice(0, 4).map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white truncate">
                        {rev.authorAttribution?.displayName}
                      </span>
                      <span className="text-amber-400 font-mono font-bold tabular-nums">
                        {rev.rating}/5 ★
                      </span>
                    </div>
                    {rev.text && (
                      <p className="text-gray-300 line-clamp-3 leading-relaxed">
                        &ldquo;{rev.text}&rdquo;
                      </p>
                    )}
                    {rev.reply?.comment && (
                      <p className="text-[11px] text-gray-400 border-t border-white/10 pt-1.5">
                        <strong className="text-gray-200">
                          {lang === 'ar' ? 'رد DR.FIX: ' : 'Reply: '}
                        </strong>
                        {rev.reply.comment}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* =====================================================================
          PHASE 2 FALLBACK: GOOGLE MAPS PLACES API (NEW) PLACE ID BINDING
          ===================================================================== */}
      <div className="bg-[#111111] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs text-gray-400 mb-1">
              {lang === 'ar'
                ? 'الوضع البديل التلقائي · Google Places API (New)'
                : 'Automatic Fallback · Google Places API (New)'}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
              <span>
                {lang === 'ar'
                  ? 'ربط خرائط جوجل البديل (حتى 5 تقييمات)'
                  : 'Google Maps Places Fallback Binding'}
              </span>
            </h2>
            <p className="text-xs text-gray-400 mt-1">
              {lang === 'ar'
                ? 'يُستخدم تلقائياً عند غياب بيانات GBP OAuth أو أثناء انتظار موافقة Basic API Access، ويوفّر روابط التقييم المباشرة.'
                : 'Used automatically when GBP credentials are not yet set or pending approval, and supplies fallback review links.'}
            </p>
          </div>
          <span className="text-[11px] text-gray-400 font-medium shrink-0" dir="ltr">
            Powered by Google
          </span>
        </div>

        {/* Search Business Form */}
        <form onSubmit={handleSearchPlaces} className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'ابحث باسم نشاطك في خرائط جوجل (مثال: Dr.Fix صيانة سيارات جدة)...'
                  : 'Search your business name on Google Maps...'
              }
              className="w-full bg-black/50 border border-white/10 rounded-xl pr-10 pl-4 py-3 text-xs sm:text-sm text-white outline-none focus:border-brand-red"
            />
          </div>
          <button
            type="submit"
            disabled={searching || !searchQuery.trim()}
            className="px-5 py-3 rounded-xl bg-brand-red hover:bg-red-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{lang === 'ar' ? 'بحث في خرائط جوجل' : 'Search Google Maps'}</span>
          </button>
        </form>

        {/* Direct Place ID Binding */}
        <form onSubmit={handleBindDirectPlaceId} className="pt-3 border-t border-white/10 grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3">
          <div className="relative">
            <Link2 className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={directPlaceId}
              onChange={(e) => setDirectPlaceId(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'الصق رابط موقعك في خرائط جوجل (maps.app.goo.gl أو g.page) أو معرف المكان (ChIJ...)'
                  : 'Paste your Google Maps share link (maps.app.goo.gl / g.page) or Place ID (ChIJ...)'
              }
              className="w-full bg-black/40 border border-white/10 rounded-xl pr-10 pl-4 py-2.5 text-xs text-white font-mono outline-none focus:border-brand-red"
              dir="ltr"
            />
          </div>
          <button
            type="submit"
            disabled={savingId === 'direct' || !directPlaceId.trim()}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {savingId === 'direct' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
            <span>{lang === 'ar' ? 'تحقق وربط المعرّف' : 'Verify & Bind ID'}</span>
          </button>
        </form>

        {searchError && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{searchError}</span>
          </div>
        )}
      </div>

      {/* Candidate Search Results */}
      {candidates.length > 0 && (
        <div className="bg-[#111111] p-5 border border-brand-red/30 rounded-2xl space-y-4">
          <h3 className="text-sm font-bold text-white">
            {lang === 'ar' ? 'نتائج البحث من خرائط جوجل — اختر نشاطك:' : 'Google Maps Search Results:'}
          </h3>
          <div className="space-y-3">
            {candidates.map((cand) => (
              <div
                key={cand.id}
                className="p-4 rounded-xl bg-black/40 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="font-bold text-white text-sm sm:text-base">{cand.displayName}</div>
                  {cand.formattedAddress && (
                    <div className="text-xs text-gray-400 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-brand-red shrink-0" />
                      <span>{cand.formattedAddress}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-gray-300 pt-1 tabular-nums">
                    {typeof cand.rating === 'number' && (
                      <span className="inline-flex items-center gap-1 font-bold text-amber-400">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        {cand.rating.toFixed(1)}
                      </span>
                    )}
                    <span>({cand.userRatingCount} {lang === 'ar' ? 'تقييم' : 'reviews'})</span>
                    <span className="font-mono text-[10px] text-gray-500" dir="ltr">ID: {cand.id}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {cand.googleMapsUri && (
                    <a
                      href={cand.googleMapsUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-gray-200 font-bold inline-flex items-center gap-1.5"
                    >
                      <span>{lang === 'ar' ? 'معاينة' : 'Preview'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={savingId === cand.id}
                    onClick={() => handleBindCandidate(cand)}
                    className="px-4 py-2 rounded-xl bg-brand-red hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {savingId === cand.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>{lang === 'ar' ? 'اعتماد وربط بالموقع' : 'Link to Website'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Currently Linked Place Status & Fallback Preview */}
      {googlePlaceId && (
        <div className="bg-[#111111] p-5 sm:p-6 border border-white/10 rounded-2xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-emerald-400 font-bold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {lang === 'ar' ? 'معرف المكان البديل مربوط' : 'Fallback Place Linked'}
                </span>
                <span className="text-gray-600">·</span>
                <span className="font-mono text-[11px] text-gray-400" dir="ltr">{googlePlaceId}</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-white mt-1.5">
                {linkedPlace?.displayName || googlePlaceName || 'Google Maps Business'}
              </h3>
              {linkedPlace?.formattedAddress && (
                <p className="text-xs text-gray-400 mt-0.5">{linkedPlace.formattedAddress}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => loadLinkedPlace(googlePlaceId)}
                disabled={loadingLinked}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-gray-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', loadingLinked && 'animate-spin')} />
                <span>{lang === 'ar' ? 'تحديث' : 'Refresh'}</span>
              </button>

              {(linkedPlace?.reviewsUri || googleMapsReviewUrl) && (
                <a
                  href={linkedPlace?.reviewsUri || googleMapsReviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-gray-200 inline-flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'الرد عبر خرائط جوجل' : 'Manage on Google Maps'}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}

              <button
                type="button"
                onClick={handleUnlink}
                disabled={savingId === 'unlink'}
                className="px-3 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-xs font-bold text-red-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Unlink className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'إلغاء الربط' : 'Unlink'}</span>
              </button>
            </div>
          </div>

          {loadingLinked && (
            <div className="py-8 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-brand-red mx-auto mb-2" />
              <p className="text-xs text-gray-400">{lang === 'ar' ? 'جاري جلب التقييمات...' : 'Loading reviews...'}</p>
            </div>
          )}

          {linkedError && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs">
              {linkedError}
            </div>
          )}

          {!loadingLinked && linkedPlace && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4 p-4 rounded-xl bg-black/40 border border-white/10">
                <div className="text-2xl font-black text-white font-mono tabular-nums">
                  {typeof linkedPlace.rating === 'number' ? linkedPlace.rating.toFixed(1) : '—'}
                </div>
                <div className="flex items-center gap-1">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={cn(
                        'w-4 h-4',
                        i < Math.round(linkedPlace.rating || 0)
                          ? 'text-amber-400 fill-amber-400'
                          : 'text-gray-700'
                      )}
                    />
                  ))}
                </div>
                <span className="text-xs text-gray-300 font-bold tabular-nums">
                  {linkedPlace.userRatingCount} {lang === 'ar' ? 'تقييم إجمالي على خرائط جوجل' : 'total Google reviews'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {linkedPlace.reviews.map((rev, idx) => (
                  <div
                    key={rev.id || idx}
                    className="p-4 rounded-xl bg-black/35 border border-white/10 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {rev.authorAttribution?.photoUri && (
                          <img
                            src={rev.authorAttribution.photoUri}
                            alt={rev.authorAttribution.displayName}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover border border-white/15 shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {rev.authorAttribution?.displayName || 'Google User'}
                          </div>
                          <div className="text-[10px] text-gray-400">
                            {rev.relativePublishTimeDescription}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={cn(
                              'w-3 h-3',
                              i < rev.rating ? 'text-amber-400 fill-amber-400' : 'text-gray-700'
                            )}
                          />
                        ))}
                      </div>
                    </div>

                    {rev.text && (
                      <p className="text-xs text-gray-200 leading-relaxed">
                        &ldquo;{rev.text}&rdquo;
                      </p>
                    )}

                    {rev.googleMapsUri && (
                      <div className="pt-1 flex justify-end">
                        <a
                          href={rev.googleMapsUri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-brand-red hover:underline inline-flex items-center gap-1 font-bold"
                        >
                          <span>{lang === 'ar' ? 'فتح والرد على خرائط جوجل' : 'View / Reply on Google Maps'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
};
