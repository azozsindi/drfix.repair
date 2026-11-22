import React, { useEffect, useState } from 'react';
import {
  Star,
  ExternalLink,
  MapPin,
  Loader2,
  MessageSquarePlus,
  AlertCircle,
  Settings2,
  ChevronDown,
  Info
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../lib/utils';
import type { AppSettings } from '../types';

export interface GoogleReviewAuthorAttribution {
  displayName: string;
  uri?: string;
  photoUri?: string;
}

export interface GoogleReviewOwnerReply {
  comment: string;
  updateTime?: string;
}

export interface GoogleMapReviewItem {
  id: string;
  name?: string;
  rating: number;
  text: string;
  languageCode?: string;
  relativePublishTimeDescription?: string;
  publishTime?: string;
  createTime?: string;
  updateTime?: string;
  googleMapsUri?: string;
  flagContentUri?: string;
  authorAttribution?: GoogleReviewAuthorAttribution;
  reply?: GoogleReviewOwnerReply | null;
}

export interface GooglePlaceReviewSummary {
  id: string;
  displayName: string;
  formattedAddress?: string;
  rating: number | null;
  userRatingCount: number;
  googleMapsUri: string;
  reviewsUri: string;
  writeAReviewUri: string;
  reviews: GoogleMapReviewItem[];
}

type ReviewsDataSource = 'gbp' | 'places_fallback';

interface GoogleMapsReviewsProps {
  settings: Partial<AppSettings>;
  lang: 'ar' | 'en';
  isAdmin?: boolean;
}

const GoogleBadgeSvg: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={cn('w-5 h-5 shrink-0', className)} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

function formatReviewDate(
  isoDate: string | undefined,
  relativeFallback: string | undefined,
  lang: 'ar' | 'en'
): string {
  if (isoDate) {
    const parsed = new Date(isoDate);
    if (!Number.isNaN(parsed.getTime())) {
      try {
        return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        }).format(parsed);
      } catch {
        return parsed.toISOString().slice(0, 10);
      }
    }
  }
  return relativeFallback || (lang === 'ar' ? 'تقييم جوجل' : 'Google Review');
}

const GoogleReviewCard: React.FC<{
  review: GoogleMapReviewItem;
  lang: 'ar' | 'en';
}> = ({ review, lang }) => {
  const [expanded, setExpanded] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const authorName =
    review.authorAttribution?.displayName?.trim() ||
    (lang === 'ar' ? 'عميل خرائط جوجل' : 'Google Reviewer');
  const initial = authorName.charAt(0).toUpperCase();
  const safeRating =
    typeof review.rating === 'number' && review.rating >= 1 && review.rating <= 5
      ? Math.round(review.rating)
      : 5;
  const authorUri = review.authorAttribution?.uri;
  const photoUri = !avatarFailed ? review.authorAttribution?.photoUri : '';
  const reviewLink = review.googleMapsUri;
  const rawText = (review.text || '').trim();
  const isLongText = rawText.length > 220;
  const formattedDate = formatReviewDate(
    review.createTime || review.publishTime,
    review.relativePublishTimeDescription,
    lang
  );

  return (
    <article className="bg-[#111111] border border-white/10 hover:border-brand-red/40 rounded-2xl p-5 flex flex-col justify-between transition-colors duration-200 h-full">
      <div className="flex-1 flex flex-col">
        {/* Author Header + Stars */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            {photoUri ? (
              <img
                src={photoUri}
                alt={authorName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-10 h-10 rounded-full object-cover border border-white/15 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-white/10 border border-white/15 flex items-center justify-center font-bold text-white text-sm shrink-0">
                {initial}
              </div>
            )}

            <div className="min-w-0">
              {authorUri ? (
                <a
                  href={authorUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-sm text-white hover:text-brand-red transition-colors truncate block"
                >
                  {authorName}
                </a>
              ) : (
                <span className="font-bold text-sm text-white truncate block">
                  {authorName}
                </span>
              )}
              <div className="flex items-center gap-1.5 text-xs text-gray-400 mt-0.5 tabular-nums">
                <GoogleBadgeSvg className="w-3.5 h-3.5" />
                <span className="truncate">{formattedDate}</span>
              </div>
            </div>
          </div>

          <div
            className="flex items-center gap-1 shrink-0 pt-0.5"
            aria-label={`${safeRating} / 5`}
          >
            {[...Array(5)].map((_, i) => (
              <Star
                key={i}
                className={cn(
                  'w-3.5 h-3.5',
                  i < safeRating ? 'text-amber-400 fill-amber-400' : 'text-gray-700'
                )}
              />
            ))}
          </div>
        </div>

        {/* Genuine Customer Review Body */}
        {rawText ? (
          <div className="text-gray-200 text-sm leading-relaxed break-words">
            <p className={cn(!expanded && isLongText && 'line-clamp-4')}>
              &ldquo;{rawText}&rdquo;
            </p>
            {isLongText && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="mt-1.5 text-xs font-bold text-brand-red hover:underline cursor-pointer"
              >
                {expanded
                  ? lang === 'ar'
                    ? 'عرض أقل'
                    : 'Show less'
                  : lang === 'ar'
                    ? 'قراءة المزيد'
                    : 'Read more'}
              </button>
            )}
          </div>
        ) : (
          <p className="text-xs text-gray-400 italic">
            {lang === 'ar'
              ? `تقييم ${safeRating} من 5 نجوم عبر جوجل.`
              : `Rated ${safeRating} out of 5 stars on Google.`}
          </p>
        )}

        {/* Genuine Owner Reply (from Google Business Profile API when available) */}
        {review.reply?.comment && (
          <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs text-gray-400">
              <span className="font-bold text-white">
                {lang === 'ar' ? 'رد إدارة DR.FIX' : 'Response from DR.FIX'}
              </span>
              {review.reply.updateTime && (
                <span className="tabular-nums">
                  {formatReviewDate(review.reply.updateTime, '', lang)}
                </span>
              )}
            </div>
            <p className="text-xs text-gray-300 leading-relaxed break-words">
              {review.reply.comment}
            </p>
          </div>
        )}
      </div>

      {/* Footer Attribution */}
      <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-2 text-xs text-gray-400">
        <span>{lang === 'ar' ? 'تقييم عميل عبر Google' : 'Google Customer Review'}</span>
        {reviewLink && (
          <a
            href={reviewLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-gray-300 hover:text-white font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <span>{lang === 'ar' ? 'عرض على جوجل' : 'View on Google'}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    </article>
  );
};

export const GoogleMapsReviews: React.FC<GoogleMapsReviewsProps> = ({
  settings,
  lang,
  isAdmin
}) => {
  const [placeData, setPlaceData] = useState<GooglePlaceReviewSummary | null>(null);
  const [reviews, setReviews] = useState<GoogleMapReviewItem[]>([]);
  const [dataSource, setDataSource] = useState<ReviewsDataSource | null>(null);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.removeItem('drfix_cached_testimonials');
    } catch {}
  }, []);

  const configuredPlaceRef =
    (settings.googlePlaceId || '').trim() ||
    (/(?:ChIJ|place_?id[:=])/i.test(settings.location || '')
      ? (settings.location || '').trim()
      : '') ||
    'ChIJs96CGJpO_icRgnDESTdR6g8';

  useEffect(() => {
    let isCancelled = false;

    const loadPrimaryOrFallback = async () => {
      setLoading(true);
      setErrorMsg(null);
      setLoadMoreError(null);
      setNextPageToken(null);

      // Phase 1 Primary: Try Google Business Profile API v4 first
      try {
        const gbpRes = await fetch(
          `/api/gbp-reviews?pageSize=12&orderBy=${encodeURIComponent('updateTime desc')}&lang=${lang}`
        );
        const gbpData = await gbpRes.json().catch(() => ({}));

        if (gbpRes.ok && gbpData?.ok && gbpData?.place) {
          if (!isCancelled) {
            setDataSource('gbp');
            setPlaceData(gbpData.place);
            setReviews(Array.isArray(gbpData.place.reviews) ? gbpData.place.reviews : []);
            setNextPageToken(gbpData.pagination?.nextPageToken || null);
            setLoading(false);
          }
          return;
        }
      } catch {
        // Proceed to Phase 2 Places API Fallback cleanly
      }

      // Phase 2 Fallback: Places API (New) if GBP credentials missing or pending approval
      if (!configuredPlaceRef) {
        if (!isCancelled) {
          setDataSource(null);
          setPlaceData(null);
          setReviews([]);
          setLoading(false);
        }
        return;
      }

      try {
        const res = await fetch(
          `/api/google-reviews?placeId=${encodeURIComponent(configuredPlaceRef)}&lang=${lang}`
        );
        const data = await res.json().catch(() => ({}));

        if (
          res.status === 429 ||
          data?.quotaExceeded ||
          data?.error?.status === 'RESOURCE_EXHAUSTED'
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          if (!isCancelled) {
            setErrorMsg(
              lang === 'ar'
                ? 'تم بلوغ الحد اليومي المؤقت لطلبات خرائط جوجل.'
                : 'Google Maps Platform request quota reached.'
            );
            setPlaceData(null);
            setReviews([]);
          }
          return;
        }

        if (!res.ok || !data?.ok || !data?.place) {
          if (!isCancelled) {
            setErrorMsg(
              data?.error ||
                (lang === 'ar'
                  ? 'تعذر تحميل تقييمات خرائط جوجل حالياً.'
                  : 'Unable to load Google Maps reviews right now.')
            );
            setPlaceData(null);
            setReviews([]);
          }
          return;
        }

        if (!isCancelled) {
          setDataSource('places_fallback');
          setPlaceData(data.place);
          setReviews(Array.isArray(data.place.reviews) ? data.place.reviews : []);
          setNextPageToken(null);
        }
      } catch {
        if (!isCancelled) {
          setErrorMsg(
            lang === 'ar'
              ? 'تعذر الاتصال بخدمة تقييمات جوجل.'
              : 'Network error loading Google reviews.'
          );
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    loadPrimaryOrFallback();
    return () => {
      isCancelled = true;
    };
  }, [configuredPlaceRef, lang]);

  const handleLoadMore = async () => {
    if (!nextPageToken || loadingMore || dataSource !== 'gbp') return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const res = await fetch(
        `/api/gbp-reviews?pageSize=12&pageToken=${encodeURIComponent(nextPageToken)}&orderBy=${encodeURIComponent('updateTime desc')}&lang=${lang}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.place) {
        setLoadMoreError(
          data?.error ||
            (lang === 'ar'
              ? 'تعذر تحميل المزيد من التقييمات حالياً.'
              : 'Unable to load more reviews right now.')
        );
        return;
      }

      const incoming: GoogleMapReviewItem[] = Array.isArray(data.place.reviews)
        ? data.place.reviews
        : [];
      setReviews((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        const uniqueIncoming = incoming.filter((r) => !seen.has(r.id));
        return [...prev, ...uniqueIncoming];
      });
      setNextPageToken(data.pagination?.nextPageToken || null);
    } catch {
      setLoadMoreError(
        lang === 'ar'
          ? 'حدث خطأ في الاتصال أثناء جلب التقييمات الإضافية.'
          : 'Network error loading additional reviews.'
      );
    } finally {
      setLoadingMore(false);
    }
  };

  const writeReviewHref =
    settings.googleMapsReviewUrl ||
    placeData?.writeAReviewUri ||
    'https://g.page/r/CYJwxEk3UeoPEAI/review';

  const viewAllReviewsHref =
    placeData?.reviewsUri ||
    placeData?.googleMapsUri ||
    settings.googleMapsReviewUrl ||
    'https://g.page/r/CYJwxEk3UeoPEAI/review';

  const totalCount = placeData?.userRatingCount || reviews.length;

  return (
    <section
      id="testimonials"
      className="py-12 sm:py-16 md:py-20 bg-brand-dark relative overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-6 relative z-10 space-y-8">
        {/* Section Heading */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
              <GoogleBadgeSvg className="w-4 h-4" />
              <span>
                {dataSource === 'places_fallback'
                  ? lang === 'ar'
                    ? 'Google Places API · عرض تمهيدي محدود'
                    : 'Google Places API · Limited Preview'
                  : lang === 'ar'
                    ? 'Google Business Profile · تقييمات عملاء حقيقية'
                    : 'Google Business Profile · Genuine Customer Reviews'}
              </span>
            </div>
            <h2 className="text-2xl md:text-4xl font-display font-black italic tracking-tight text-white text-balance">
              {lang === 'ar' ? 'تقييمات عملائنا على' : 'Customer Reviews on'}{' '}
              <span className="text-brand-red">
                {lang === 'ar' ? 'جوجل' : 'Google'}
              </span>
            </h2>
            <div className="w-20 h-1 bg-brand-red rounded-full" />
          </div>

          {/* Primary & Secondary Action Buttons */}
          {placeData && (
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              {viewAllReviewsHref && (
                <a
                  href={viewAllReviewsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/15 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>
                    {lang === 'ar'
                      ? 'عرض كل التقييمات على جوجل'
                      : 'View All Reviews on Google'}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {writeReviewHref && (
                <a
                  href={writeReviewHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2.5 rounded-xl bg-brand-red hover:bg-red-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'أضف تقييمك' : 'Write a Review'}</span>
                </a>
              )}
            </div>
          )}
        </div>

        {/* Overall Google Summary Bar */}
        {placeData && (
          <div className="bg-[#111111] border border-white/10 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0">
                <GoogleBadgeSvg className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base sm:text-lg font-bold text-white">
                  {placeData.displayName || settings.googlePlaceName || settings.siteName || 'DR.FIX'}
                </h3>
                {placeData.formattedAddress && (
                  <p className="text-xs text-gray-400 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-brand-red shrink-0" />
                    <span>{placeData.formattedAddress}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 border-t lg:border-t-0 pt-4 lg:pt-0 border-white/10 w-full lg:w-auto lg:justify-end">
              {typeof placeData.rating === 'number' && (
                <div className="flex items-center gap-3">
                  <span className="text-3xl sm:text-4xl font-black text-white font-mono tabular-nums">
                    {placeData.rating.toFixed(1)}
                  </span>
                  <div className="space-y-1">
                    <div className="flex items-center gap-0.5">
                      {[...Array(5)].map((_, idx) => (
                        <Star
                          key={idx}
                          className={cn(
                            'w-4 h-4',
                            idx < Math.round(placeData.rating || 0)
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-gray-700'
                          )}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-gray-300 tabular-nums">
                      {totalCount}{' '}
                      {lang === 'ar' ? 'تقييم على جوجل' : 'total Google reviews'}
                    </p>
                  </div>
                </div>
              )}

              {reviews.length > 0 && (
                <div className="text-xs text-gray-400 tabular-nums">
                  {lang === 'ar'
                    ? `المعروض حالياً: ${reviews.length} من ${totalCount}`
                    : `Showing ${reviews.length} of ${totalCount}`}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Phase 2 Transparent Fallback Notice when using Places API (max 5 reviews) */}
        {!loading && dataSource === 'places_fallback' && placeData && (
          <div className="bg-amber-500/[0.06] border border-amber-500/25 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-200">
            <div className="flex items-start sm:items-center gap-2.5">
              <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                {lang === 'ar'
                  ? `يتم حالياً عرض أحدث ${reviews.length} تقييمات عبر Google Places API كوضع بديل (الحد الأقصى 5 تقييمات من Places API). لعرض كافة التقييمات مع زر تحميل المزيد، يلزم تفعيل ربط Google Business Profile API.`
                  : `Showing up to ${reviews.length} reviews via Google Places API fallback (Google Places API is limited to 5 reviews). Connect & approve Google Business Profile API to paginate all reviews.`}
              </span>
            </div>
            {viewAllReviewsHref && (
              <a
                href={viewAllReviewsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-white hover:text-brand-red inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
              >
                <span>{lang === 'ar' ? 'تصفح جميع التقييمات' : 'See all on Google'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="py-12 text-center bg-[#111111] rounded-2xl border border-white/10">
            <Loader2 className="w-7 h-7 animate-spin text-brand-red mx-auto mb-3" />
            <p className="text-sm text-gray-300">
              {lang === 'ar'
                ? 'جاري تحميل تقييمات العملاء من جوجل...'
                : 'Loading customer reviews from Google...'}
            </p>
          </div>
        )}

        {/* Error State */}
        {!loading && errorMsg && (
          <div className="py-8 px-5 text-center bg-[#111111] rounded-2xl border border-amber-500/25 space-y-3">
            <AlertCircle className="w-7 h-7 text-amber-400 mx-auto" />
            <p className="text-sm text-amber-200">{errorMsg}</p>
            {viewAllReviewsHref && (
              <a
                href={viewAllReviewsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold transition-colors"
              >
                <GoogleBadgeSvg className="w-4 h-4" />
                <span>
                  {lang === 'ar'
                    ? 'عرض تقييماتنا على خرائط جوجل مباشرة'
                    : 'Open Reviews on Google Maps'}
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        {/* Unconfigured State (Neither GBP nor Place ID configured — Never shows fake reviews) */}
        {!loading && !errorMsg && !placeData && (
          <div className="bg-[#111111] p-6 sm:p-8 rounded-2xl border border-white/10 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center mx-auto">
              <GoogleBadgeSvg className="w-7 h-7" />
            </div>
            <div className="space-y-1.5 max-w-lg mx-auto">
              <h3 className="text-base sm:text-lg font-bold text-white">
                {lang === 'ar'
                  ? 'ربط تقييمات Google Business Profile'
                  : 'Google Business Profile Reviews Integration'}
              </h3>
              <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
                {lang === 'ar'
                  ? 'تم تجهيز الربط الرسمي مع Google Business Profile API والوضع البديل Places API. بمجرد ربط حساب النشاط التجاري أو معرف المكان من لوحة الإدارة ستظهر تقييمات العملاء الحقيقية هنا تلقائياً.'
                  : 'Official Google Business Profile API and Places API fallback are ready. Configure GBP credentials or bind your Google Place ID in the Admin Dashboard to display genuine reviews here.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {isAdmin && (
                <Link
                  to="/ADMINDRFIX/reviews"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-red hover:bg-red-700 text-white text-xs sm:text-sm font-bold transition-colors"
                >
                  <Settings2 className="w-4 h-4" />
                  <span>
                    {lang === 'ar'
                      ? 'إعداد ربط تقييمات جوجل'
                      : 'Configure Google Reviews'}
                  </span>
                </Link>
              )}
              {settings.location && settings.location.startsWith('http') && (
                <a
                  href={settings.location}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs sm:text-sm font-bold transition-colors"
                >
                  <span>
                    {lang === 'ar'
                      ? 'زيارة موقعنا على خرائط جوجل'
                      : 'Visit Us on Google Maps'}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        )}

        {/* Responsive 1 / 2 / 3 Column Reviews Grid */}
        {!loading && !errorMsg && placeData && reviews.length > 0 && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch">
              {reviews.map((review, idx) => (
                <GoogleReviewCard
                  key={review.id || `review-${idx}`}
                  review={review}
                  lang={lang}
                />
              ))}
            </div>

            {/* Pagination: Load More Reviews (GBP API nextPageToken) */}
            {dataSource === 'gbp' && nextPageToken && (
              <div className="flex flex-col items-center gap-3 pt-2">
                {loadMoreError && (
                  <p className="text-xs text-amber-300">{loadMoreError}</p>
                )}
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="px-6 py-3 rounded-xl bg-white/[0.06] hover:bg-brand-red border border-white/15 hover:border-brand-red text-white text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {lang === 'ar'
                          ? 'جاري تحميل المزيد...'
                          : 'Loading more reviews...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        {lang === 'ar'
                          ? 'عرض المزيد من التقييمات'
                          : 'Load More Reviews'}
                      </span>
                      <ChevronDown className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Empty Reviews Array State (Distinguishes 0 total reviews vs API-key filtered review text) */}
        {!loading && !errorMsg && placeData && reviews.length === 0 && (
          <div className="bg-[#111111] p-6 rounded-2xl border border-white/10 text-center space-y-4">
            {totalCount > 0 ? (
              <>
                <p className="text-sm text-gray-200 max-w-xl mx-auto leading-relaxed">
                  {lang === 'ar'
                    ? `يوجد ${totalCount} تقييم حقيقي لعملائنا على خرائط جوجل بمتوسط ${typeof placeData.rating === 'number' ? placeData.rating.toFixed(1) : '5.0'} من 5. يمكنك تصفح جميع التعليقات مباشرة على خرائط جوجل.`
                    : `We have ${totalCount} real customer reviews on Google Maps (${typeof placeData.rating === 'number' ? placeData.rating.toFixed(1) : '5.0'}/5). Browse all reviews directly on Google Maps.`}
                </p>
                {isAdmin && (
                  <p className="text-xs text-amber-300/90 max-w-xl mx-auto">
                    {lang === 'ar'
                      ? 'ملاحظة للإدارة: المفتاح التجريبي لخرائط جوجل يعيد التقييم العام فقط بدون نصوص التعليقات. لعرض النصوص هنا، أضف مفتاح GOOGLE_MAPS_API_KEY الخاص بمشروعك في Google Cloud أو فعّل ربط Google Business Profile API.'
                      : 'Admin note: The prototype demo Maps key returns rating totals without review text. Add your Google Cloud GOOGLE_MAPS_API_KEY or complete Google Business Profile API setup to display full review texts.'}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {viewAllReviewsHref && (
                    <a
                      href={viewAllReviewsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-bold transition-colors"
                    >
                      <span>{lang === 'ar' ? `اقرأ جميع الـ ${totalCount} تقييم على جوجل` : `Read all ${totalCount} reviews on Google`}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {writeReviewHref && (
                    <a
                      href={writeReviewHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-red hover:bg-red-700 text-white text-xs sm:text-sm font-bold transition-colors"
                    >
                      <MessageSquarePlus className="w-4 h-4" />
                      <span>{lang === 'ar' ? 'أضف تقييمك على جوجل' : 'Write a Google Review'}</span>
                    </a>
                  )}
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-300">
                  {lang === 'ar'
                    ? 'لا توجد تقييمات منشورة لهذا النشاط على جوجل بعد. كن أول من يشارك تجربته!'
                    : 'No customer reviews are published on this Google profile yet.'}
                </p>
                {writeReviewHref && (
                  <a
                    href={writeReviewHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-red hover:bg-red-700 text-white text-xs sm:text-sm font-bold transition-colors"
                  >
                    <MessageSquarePlus className="w-4 h-4" />
                    <span>
                      {lang === 'ar'
                        ? 'أضف تقييمك على جوجل'
                        : 'Write a Google Review'}
                    </span>
                  </a>
                )}
              </>
            )}
          </div>
        )}

        {/* Mandatory Google Attribution Footer */}
        <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400">
          <span>
            {dataSource === 'gbp'
              ? lang === 'ar'
                ? 'بيانات التقييمات متزامنة مباشرة عبر Google Business Profile API'
                : 'Synced via official Google Business Profile API'
              : lang === 'ar'
                ? 'البيانات المعروضة عبر Google Maps Platform'
                : 'Displayed via Google Maps Platform'}
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium" dir="ltr">
            <span>Powered by</span>
            <GoogleBadgeSvg className="w-3.5 h-3.5" />
            <span className="font-semibold text-gray-300">Google</span>
          </span>
        </div>
      </div>
    </section>
  );
};
