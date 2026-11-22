import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, MessageSquarePlus } from 'lucide-react';
import { cn } from '../lib/utils';
import type { AppSettings } from '../types';

const ELFSIGHT_SCRIPT_SRC = 'https://elfsightcdn.com/platform.js';
const ELFSIGHT_APP_CLASS = 'elfsight-app-cd62d066-fda8-449a-977f-60c850993edc';
const IN_VIEW_FAILURE_TIMEOUT_MS = 12000;

type ScriptState = 'idle' | 'loading' | 'loaded' | 'error';
type WidgetRenderStatus = 'loading' | 'ready' | 'failed';

let elfsightScriptState: ScriptState = 'idle';
let elfsightLoadPromise: Promise<void> | null = null;

function loadElfsightScriptOnce(): Promise<void> {
  if (typeof document === 'undefined') {
    return Promise.reject(new Error('Document unavailable'));
  }

  if (elfsightScriptState === 'loaded') {
    return Promise.resolve();
  }

  if (elfsightScriptState === 'error') {
    return Promise.reject(new Error('Elfsight script previously failed to load'));
  }

  if (elfsightLoadPromise) {
    return elfsightLoadPromise;
  }

  elfsightLoadPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${ELFSIGHT_SCRIPT_SRC}"]`
    );

    if (existingScript) {
      const existingStatus = existingScript.getAttribute('data-elfsight-status');
      if (existingStatus === 'loaded') {
        elfsightScriptState = 'loaded';
        resolve();
        return;
      }
      if (existingStatus === 'error') {
        elfsightScriptState = 'error';
        reject(new Error('Elfsight script failed'));
        return;
      }

      const handleLoad = () => {
        elfsightScriptState = 'loaded';
        existingScript.setAttribute('data-elfsight-status', 'loaded');
        resolve();
      };
      const handleError = () => {
        elfsightScriptState = 'error';
        existingScript.setAttribute('data-elfsight-status', 'error');
        reject(new Error('Elfsight script load error'));
      };

      existingScript.addEventListener('load', handleLoad, { once: true });
      existingScript.addEventListener('error', handleError, { once: true });
      return;
    }

    elfsightScriptState = 'loading';
    const script = document.createElement('script');
    script.src = ELFSIGHT_SCRIPT_SRC;
    script.async = true;
    script.setAttribute('data-elfsight-status', 'loading');

    script.onload = () => {
      elfsightScriptState = 'loaded';
      script.setAttribute('data-elfsight-status', 'loaded');
      resolve();
    };

    script.onerror = () => {
      elfsightScriptState = 'error';
      script.setAttribute('data-elfsight-status', 'error');
      reject(new Error('Failed to load Elfsight platform script'));
    };

    document.head.appendChild(script);
  });

  return elfsightLoadPromise;
}

function hasElfsightRendered(container: HTMLElement | null): boolean {
  if (!container) return false;
  if (container.getAttribute('data-elfsight-app-loaded') === 'true') return true;
  if (container.shadowRoot && container.shadowRoot.childNodes.length > 0) return true;
  if (container.querySelector('iframe')) return true;
  if (container.children.length > 0) return true;
  return (container.textContent || '').trim().length > 0;
}

const GoogleBadgeSvg: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={cn('w-4 h-4 shrink-0', className)} aria-hidden="true">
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

interface ElfsightReviewsProps {
  settings: Partial<AppSettings>;
  lang: 'ar' | 'en';
}

export const ElfsightReviews: React.FC<ElfsightReviewsProps> = ({ settings, lang }) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const embedRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<WidgetRenderStatus>('loading');

  useEffect(() => {
    let isCancelled = false;
    let failureTimer: number | null = null;
    const container = embedRef.current;
    const sectionEl = sectionRef.current;

    if (!container) {
      setStatus('failed');
      return;
    }

    const cleanupObservers = () => {
      mutationObserver.disconnect();
      intersectionObserver?.disconnect();
      window.clearInterval(pollInterval);
      if (failureTimer !== null) {
        window.clearTimeout(failureTimer);
        failureTimer = null;
      }
    };

    const markReadyIfPopulated = (): boolean => {
      if (hasElfsightRendered(container)) {
        if (!isCancelled) {
          setStatus('ready');
        }
        cleanupObservers();
        return true;
      }
      return false;
    };

    const startInViewFailureTimer = () => {
      if (failureTimer !== null || isCancelled) return;
      failureTimer = window.setTimeout(() => {
        if (!isCancelled && !hasElfsightRendered(container)) {
          console.warn('[ElfsightReviews] Widget did not populate after entering viewport; hiding section.');
          setStatus('failed');
          cleanupObservers();
        }
      }, IN_VIEW_FAILURE_TIMEOUT_MS);
    };

    const mutationObserver = new MutationObserver(() => {
      markReadyIfPopulated();
    });

    const pollInterval = window.setInterval(() => {
      markReadyIfPopulated();
    }, 300);

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && sectionEl) {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            startInViewFailureTimer();
            intersectionObserver?.disconnect();
          }
        },
        { rootMargin: '200px 0px' }
      );
      intersectionObserver.observe(sectionEl);
    } else {
      startInViewFailureTimer();
    }

    if (markReadyIfPopulated()) {
      return cleanupObservers;
    }

    mutationObserver.observe(container, {
      childList: true,
      subtree: true,
      attributes: true
    });

    loadElfsightScriptOnce()
      .then(() => {
        if (!isCancelled) {
          markReadyIfPopulated();
        }
      })
      .catch(() => {
        if (!isCancelled) {
          console.warn('[ElfsightReviews] Failed to load Elfsight platform script; hiding section.');
          setStatus('failed');
        }
        cleanupObservers();
      });

    return () => {
      isCancelled = true;
      cleanupObservers();
    };
  }, []);

  if (status === 'failed') {
    return null;
  }

  const writeReviewHref =
    (settings.googleMapsReviewUrl || '').trim() || 'https://g.page/r/CYJwxEk3UeoPEAI/review';

  return (
    <section
      ref={sectionRef}
      id="testimonials"
      className="py-12 sm:py-16 md:py-20 bg-brand-dark relative overflow-x-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-6 relative z-10 space-y-8">
        {/* Section Heading */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <GoogleBadgeSvg className="w-4 h-4" />
              <span>
                {lang === 'ar'
                  ? 'تقييمات حقيقية لعملاء DR.FIX على خرائط جوجل'
                  : 'Verified DR.FIX Customer Reviews on Google'}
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

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <a
              href={writeReviewHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 rounded-xl bg-brand-red hover:bg-red-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>{lang === 'ar' ? 'أضف تقييمك على جوجل' : 'Write a Google Review'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Elfsight Google Reviews Container */}
        <div className="bg-[#111111] border border-white/10 rounded-2xl p-4 sm:p-6 md:p-8 relative overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-brand-red/70 to-transparent pointer-events-none" />

          {status === 'loading' && (
            <div
              className="py-10 flex flex-col items-center justify-center gap-3 text-center"
              role="status"
              aria-live="polite"
            >
              <Loader2 className="w-7 h-7 animate-spin text-brand-red" />
              <p className="text-sm text-gray-300">
                {lang === 'ar'
                  ? 'جاري تحميل تقييمات العملاء من جوجل...'
                  : 'Loading customer reviews from Google...'}
              </p>
            </div>
          )}

          {/* Elfsight Google Reviews | Untitled Google Reviews */}
          <div
            ref={embedRef}
            className={`${ELFSIGHT_APP_CLASS} w-full min-w-0`}
            data-elfsight-app-lazy=""
          />
        </div>
      </div>
    </section>
  );
};
