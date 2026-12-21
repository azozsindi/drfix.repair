/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
console.log("App.tsx module is being evaluated");

import React, { useState, useCallback, useMemo, useEffect, useRef, createContext, useContext, Component, Suspense } from 'react';
import { Helmet, HelmetProvider } from 'react-helmet-async';
import { motion, AnimatePresence } from 'framer-motion';
import { BrowserRouter as Router, Routes, Route, Link, useLocation, useNavigate, Navigate } from 'react-router-dom';
import { 
  Wrench, 
  Zap, 
  Car, 
  Shield, 
  Cpu, 
  Phone, 
  MapPin, 
  Clock,
  Mail,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  CheckCircle2,
  X,
  Hammer,
  Menu,
  Instagram,
  MessageCircle,
  Star,
  Quote,
  HelpCircle,
  Tag,
  Camera,
  Send,
  Loader2,
  History,
  Search,
  FileText,
  Calendar,
  BookOpen,
  Settings,
  LogOut,
  LogIn,
  Trash2,
  Plus,
  PlusCircle,
  User,
  MessageSquare,
  AlertCircle,
  Bell,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Globe,
  Palette,
  Layout,
  Share2,
  Eye,
  EyeOff,
  AlignLeft,
  ShieldAlert,
  Youtube,
  MousePointer2,
  Edit3,
  Filter,
  Check,
  ExternalLink,
  PhoneCall,
  Image as ImageIcon,
  Volume2,
  VolumeX,
  Download,
  Sparkles,
  Radio,
  Save,
  TrendingUp,
  Navigation,
  Compass,
  CalendarCheck,
  Printer,
  DollarSign,
  ShieldCheck,
  Users,
  UserCheck,
  KeyRound,
  ZoomIn,
  Handshake,
  FileCheck
} from 'lucide-react';
import { 
  CustomerProvider, 
  CustomerNavButton, 
  useCustomer,
  cleanCarMake,
  cleanCarYear,
  cleanCarModel,
  areCarsEqual,
  getCarSignature,
  deduplicateCarsList,
  validateCarYear,
  MIN_CAR_YEAR,
  getMaxCarYear
} from './components/CustomerAccountSystem';
import { BookingTimeSlotPicker } from './components/BookingTimeSlotPicker';
import { BookingCtaSection } from './components/BookingCtaSection';
import { GoogleMapsReviews } from './components/GoogleMapsReviews';
import { generateTechnicianAssignmentWhatsAppUrl } from './lib/whatsappUtils';
import { 
  MaintenanceRecord,
  StaffUser, 
  StaffRole, 
  StaffPermissions, 
  DEFAULT_SUPER_ADMIN_PERMISSIONS, 
  ROLE_PRESETS,
  Partner,
  DEFAULT_PARTNERS,
  Contract,
  ContractVehicle,
  DEFAULT_SAMPLE_CONTRACTS,
  getBookingTimestamp,
  sortBookingsNewestFirst,
  BookingStatus,
  PricingBreakdown,
  CustomerRepairApproval,
  AuditLogEntry,
  WarrantyDetails,
  ServiceComplaint,
  TechnicianDetailedReview
} from './types';
import { useForm } from 'react-hook-form';
import { cn } from './lib/utils';
import { phoneMatchesSearch, unifySaudiPhone, formatSaudiPhoneForWhatsApp } from './lib/phoneUtils';
import { areCustomerNamesMatching, areCustomerPhonesMatching, isGenericCustomerName } from './lib/customerDeduplication';
import { useScrollLock } from './lib/scrollLock';
import { DEFAULT_PRIVACY_POLICY, DEFAULT_TERMS_OF_SERVICE } from './components/LegalModal';
import { LanguageProvider, useLanguage, LanguageToggle, type Language } from './context/LanguageContext';
import { trackBookingSubmit, trackWhatsAppClick } from './lib/gtm';


// Code-Splitting: Lazy Loaded Admin Dashboard, Routes, and Modals
const AdminDashboard = React.lazy(() => import('./components/AdminDashboard'));
const AccountingPortal = React.lazy(() => import('./pages/AccountingPortal'));
const ServiceTimelineModal = React.lazy(() => import('./components/ServiceTimelineModal').then(m => ({ default: m.ServiceTimelineModal })));
const PartnersPage = React.lazy(() => import('./components/PartnersPage').then(m => ({ default: m.PartnersPage })));
const LegalModal = React.lazy(() => import('./components/LegalModal').then(m => ({ default: m.LegalModal })));
const ServiceWorkflowGuideModal = React.lazy(() => import('./components/ServiceWorkflowGuideModal').then(m => ({ default: m.ServiceWorkflowGuideModal })));
const InteractiveLocationPicker = React.lazy(() => import('./components/InteractiveLocationPicker').then(m => ({ default: m.InteractiveLocationPicker })));

const ComponentLoadingFallback = () => (
  <div className="min-h-[50vh] flex flex-col items-center justify-center p-8 text-center" dir="rtl">
    <div className="w-12 h-12 rounded-2xl bg-brand-red/10 border border-brand-red/20 flex items-center justify-center mb-4 shadow-lg shadow-brand-red/5">
      <Loader2 className="w-6 h-6 text-brand-red animate-spin" />
    </div>
    <div className="text-sm font-bold text-gray-300">جاري تحميل البيانات...</div>
  </div>
);

const scrollToElementWithOffset = (id: string) => {
  const el = document.getElementById(id);
  if (!el) return false;
  const headerOffset = 112;
  const targetTop = Math.max(0, el.getBoundingClientRect().top + window.scrollY - headerOffset);
  window.scrollTo({ top: targetTop, behavior: 'smooth' });
  return true;
};

const ScrollManager = () => {
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      let attempts = 0;
      const maxAttempts = 30;
      const interval = setInterval(() => {
        attempts++;
        if (scrollToElementWithOffset(id) || attempts >= maxAttempts) {
          clearInterval(interval);
        }
      }, 60);

      return () => clearInterval(interval);
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  }, [location.pathname, location.hash]);

  return null;
};
import { 
  collection, 
  addDoc, 
  onSnapshot, 
  query, 
  orderBy, 
  serverTimestamp,
  Timestamp,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  increment,
  where,
  getDocs,
  deleteDoc,
  limit 
} from 'firebase/firestore';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut,
  signInWithEmailAndPassword,
  User as FirebaseUser
} from 'firebase/auth';
import { auth, db } from './firebase';
import { translations } from './translations';

// --- Firebase Utilities ---
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

export function isFirestoreQuotaError(error: unknown): boolean {
  if (!error) return false;
  const str = error instanceof Error ? error.message : typeof error === 'string' ? error : JSON.stringify(error);
  return (
    str.includes('Quota limit exceeded') ||
    str.includes('Quota exceeded') ||
    str.includes('quota metric') ||
    str.includes('RESOURCE_EXHAUSTED') ||
    str.includes('exceeded free quota') ||
    str.includes('Free daily read units per project') ||
    str.includes('INTERNAL ASSERTION FAILED')
  );
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errStr = error instanceof Error ? error.message : String(error);

  if (isFirestoreQuotaError(error)) {
    try {
      sessionStorage.setItem('drfix_firestore_quota_exceeded', 'true');
    } catch {}
    console.warn(`[Firestore Quota Fallback] Free daily quota reached for path: ${path || 'unknown'}. Smoothly operating in local cached mode.`);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('firestore-quota-exceeded', { 
        detail: { path, error: errStr } 
      }));
    }
    return;
  }

  const errInfo: FirestoreErrorInfo = {
    error: errStr,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
}



// --- UI Components ---



// --- Types ---
interface TestimonialData {
  id?: string;
  name: string;
  comment: string;
  rating: number;
  reply?: string;
  createdAt: Timestamp | any;
}
interface BookingFormData {
  customerName?: string;
  carMake: string;
  carModel: string;
  carYear: string;
  serviceType: string;
  description: string;
  phone: string;
}

// --- Global Auth Guard ---
const ADMIN_CREDENTIALS = {
  username: 'DRFIX',
  password: 'ADMIN2468'
};

export const safeFormatDate = (dateVal: any, locale = 'ar-SA', options?: Intl.DateTimeFormatOptions): string => {
  if (!dateVal) return '';
  if (typeof dateVal === 'string') return dateVal;
  if (dateVal.toDate && typeof dateVal.toDate === 'function') {
    try {
      return dateVal.toDate().toLocaleDateString(locale, options);
    } catch {
      return '';
    }
  }
  if (dateVal.seconds) {
    try {
      return new Date(dateVal.seconds * 1000).toLocaleDateString(locale, options);
    } catch {
      return '';
    }
  }
  if (dateVal instanceof Date) {
    return isNaN(dateVal.getTime()) ? '' : dateVal.toLocaleDateString(locale, options);
  }
  return '';
};

// --- Components ---

const normalizeCredentialsInput = (str: string): string => {
  if (!str) return '';
  return str
    .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
    .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)])
    .trim();
};

const LoginPage = ({ onLogin, isAdmin }: { onLogin: (staff?: StaffUser) => void; isAdmin?: boolean }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { t, lang } = useLanguage();

  const getRedirectTarget = () => {
    const from = (location.state as any)?.from;
    if (from && typeof from === 'string' && (from.startsWith('/admin') || from.toLowerCase().startsWith('/admindrfix'))) {
      return from;
    }
    return '/ADMINDRFIX';
  };

  useEffect(() => {
    if (isAdmin) {
      navigate(getRedirectTarget(), { replace: true });
    }
  }, [isAdmin, navigate, location.state]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    const cleanUser = normalizeCredentialsInput(username);
    const cleanPass = normalizeCredentialsInput(password);

    // Secure Server-side Staff Authentication
    try {
      const response = await fetch('/api/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUser, password: cleanPass })
      });

      const data = await response.json();

      if (response.ok && data.success && data.user) {
        // Authenticate Firebase Auth in the browser if staffPortalAuth credentials are provided
        if (data.staffPortalAuth?.email && data.staffPortalAuth?.pass) {
          try {
            await signInWithEmailAndPassword(auth, data.staffPortalAuth.email, data.staffPortalAuth.pass);
          } catch (fbAuthErr) {
            console.warn('[Staff Firebase Auth Notice]:', fbAuthErr);
          }
        }

        onLogin(data.user);
        setIsSubmitting(false);
        navigate(getRedirectTarget(), { replace: true });
        return;
      }

      setError(data.message || t.login.error || 'اسم المستخدم أو كلمة المرور غير صحيحة');
    } catch (err) {
      console.error('Staff Login API error:', err);
      setError('حدث خطأ أثناء الاتصال بالخادم لتسجيل الدخول. يرجى المحاولة لاحقاً.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4 py-8">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass-card p-4.5 xs:p-6 sm:p-8 w-full max-w-md border-brand-red/20 shadow-2xl rounded-2xl sm:rounded-3xl relative"
      >
        <div className="text-center mb-6 sm:mb-8">
          <div className="w-14 h-14 bg-brand-red/20 border border-brand-red/30 rounded-2xl flex items-center justify-center mx-auto mb-4 text-brand-red shadow-lg shadow-brand-red/20">
            <KeyRound className="w-7 h-7" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-display font-black italic uppercase">
            {t.login.title} <span className="text-brand-red">{t.login.titleAccent}</span>
          </h2>
          <p className="text-gray-400 text-xs sm:text-sm mt-2">تسجيل دخول الإدارة وفريق العمل الفني</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <label className="text-xs font-bold text-gray-300 uppercase tracking-widest block">
              {t.login.username}
            </label>
            <input 
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3.5 focus:outline-none focus:border-brand-red transition-all text-white text-base font-mono"
              placeholder={t.login.usernamePlaceholder || "DRFIX"}
              required
              disabled={isSubmitting}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="username"
              dir="ltr"
            />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label className="text-xs font-bold text-gray-300 uppercase tracking-widest">
                {t.login.password}
              </label>
            </div>
            <div className="relative">
              <input 
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3.5 pe-12 focus:outline-none focus:border-brand-red transition-all text-white text-base font-mono"
                placeholder={t.login.passwordPlaceholder || "••••••••"}
                required
                disabled={isSubmitting}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="current-password"
                dir="ltr"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute top-1/2 -translate-y-1/2 end-3 text-gray-400 hover:text-white p-2 transition-colors cursor-pointer"
                aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3.5 bg-brand-red/15 border border-brand-red/30 rounded-xl text-brand-red text-xs sm:text-sm text-center font-bold"
            >
              {error}
            </motion.div>
          )}

          <button 
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[48px] py-4 bg-brand-red rounded-xl font-display font-black italic uppercase tracking-widest hover:bg-red-700 transition-all shadow-lg shadow-brand-red/20 text-white cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 active:scale-98"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>جاري التحقق...</span>
              </>
            ) : (
              <>
                <LogIn className="w-5 h-5" />
                <span>{t.login.login}</span>
              </>
            )}
          </button>

          <div className="pt-2 text-center">
            <Link 
              to="/" 
              className="text-xs text-gray-400 hover:text-white transition-colors inline-flex items-center gap-1.5 py-2 px-3 rounded-lg hover:bg-white/5"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>العودة للموقع الرئيسي</span>
            </Link>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

interface AppSettings {
  logoUrl?: string;
  siteName?: string;
  tickerText?: string;
  // Branding
  primaryColor?: string;
  accentColor?: string;
  borderRadius?: string;
  fontFamily?: string;
  secondaryFont?: string;
  buttonStyle?: 'solid' | 'outline' | 'ghost' | 'brutal' | 'soft';
  // Social & Contact
  phone?: string;
  whatsapp?: string;
  instagram?: string;
  twitter?: string;
  facebook?: string;
  snapchat?: string;
  tiktok?: string;
  location?: string;
  googlePlaceId?: string;
  googlePlaceName?: string;
  googleMapsReviewUrl?: string;
  email?: string;
  // Hero Section
  heroTitle?: string;
  heroSubtitle?: string;
  heroBadge?: string;
  heroButtonText?: string;
  heroImageUrl?: string;
  heroImageFit?: 'cover' | 'contain';
  heroImageBadgeTitle?: string;
  heroImageBadgeSubtitle?: string;
  showHeroImageBadge?: boolean;
  imageUpdatedAt?: number;
  // Visibility Toggles
  showStats?: boolean;
  showOffers?: boolean;
  showGallery?: boolean;
  showTestimonials?: boolean;
  showServices?: boolean;
  showContact?: boolean;
  showPartners?: boolean;
  enableCustomerAccounts?: boolean;
  // SEO
  metaDescription?: string;
  metaKeywords?: string;
  googleAnalyticsId?: string;
  facebookPixelId?: string;
  // Footer
  footerDescription?: string;
  copyrightText?: string;
  commercialRegister?: string;
  // Maintenance
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  // Telegram & Notifications
  telegramBotToken?: string;
  telegramChatId?: string;
  enableSoundAlerts?: boolean;
  appDownloadUrl?: string;
  // Privacy Policy & Terms of Service (PDPL Compliant)
  privacyPolicyText?: string;
  termsOfServiceText?: string;
  showPrivacyPolicy?: boolean;
  showTermsOfService?: boolean;
}

// Built-in Instant Brand Defaults to completely eliminate any reload/refresh flicker
export const DEFAULT_APP_SETTINGS: AppSettings = {
  siteName: "Dr.Fix",
  heroTitle: "نصلح سيارتك",
  heroSubtitle: "في مكانك",
  heroBadge: "",
  heroImageUrl: "/hero-custom.jpg",
  heroImageFit: "contain",
  logoUrl: "/logo-custom.png",
  phone: "0546870807",
  whatsapp: "966546870807",
  email: "info@drfix.repair",
  appDownloadUrl: "https://drive.google.com/drive/folders/1dfh85Zi8ZELc7EfUkIPcTlPJjiM9kflh?usp=sharing",
  snapchat: "https://www.snapchat.com",
  tiktok: "https://www.tiktok.com",
  instagram: "https://www.instagram.com",
  heroButtonText: "احجز الآن",
  heroImageBadgeTitle: "خدمة متنقلة وسريعة",
  heroImageBadgeSubtitle: "نصلك أينما كنت بجدة",
  tickerText: "",
  primaryColor: "#E31837",
  accentColor: "#0A0A0A",
  borderRadius: "1rem",
  fontFamily: "Cairo",
  secondaryFont: "Inter",
  buttonStyle: "solid",
  showHeroImageBadge: true,
  showServices: true,
  showOffers: false,
  showGallery: true,
  showTestimonials: true,
  showContact: true,
  showStats: true,
  showPartners: false,
  enableCustomerAccounts: true,
  showPrivacyPolicy: true,
  showTermsOfService: true,
  copyrightText: "© 2026 جميع الحقوق محفوظة لدى DRFIX",
  commercialRegister: "7055517838",
  privacyPolicyText: "",
  termsOfServiceText: "",
  googlePlaceId: "ChIJs96CGJpO_icRgnDESTdR6g8",
  googlePlaceName: "dr.fix",
  googleMapsReviewUrl: "https://g.page/r/CYJwxEk3UeoPEAI/review"
};

// Audio synthesized notification chimes for bookings and technician assignments
import { 
  playNewBookingSound, 
  playTaskAssignedSound, 
  playNotificationSound,
  initAudioUnlocker 
} from './lib/audioAlerts';
export { 
  playNewBookingSound, 
  playTaskAssignedSound, 
  playNotificationSound,
  initAudioUnlocker 
};

// Permanent Fixed Telegram Bot Configuration
export const DEFAULT_TELEGRAM_BOT_TOKEN = '8172576765:AAHhOYxpOlaX-Ly0FlN4dHtbHx9t4QYNLQE';
export const DEFAULT_TELEGRAM_CHAT_ID = '867105778';

export const escapeTelegramHtml = (text: any): string => {
  if (text === undefined || text === null) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
};

// Telegram instant message dispatcher with support for multiple Chat IDs and group chats
export const sendTelegramNotification = async (
  messageText: string, 
  botToken?: string, 
  chatId?: string,
  replyMarkup?: any
): Promise<boolean> => {
  const activeToken = (botToken || DEFAULT_TELEGRAM_BOT_TOKEN).trim();
  const rawChatId = (chatId || DEFAULT_TELEGRAM_CHAT_ID).trim();
  if (!activeToken || !rawChatId) return false;

  // Split multiple chat IDs if separated by commas, newlines, semicolons, or spaces
  const chatIds = rawChatId
    .split(/[\n,;\s]+/)
    .map(id => id.trim())
    .filter(Boolean);

  if (chatIds.length === 0) return false;

  const results = await Promise.allSettled(
    chatIds.map(async (singleChatId) => {
      try {
        const payload: Record<string, any> = {
          chat_id: singleChatId,
          text: messageText,
          parse_mode: 'HTML'
        };
        if (replyMarkup) {
          payload.reply_markup = replyMarkup;
        }
        const url = `https://api.telegram.org/bot${activeToken}/sendMessage`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        
        if (res.ok) {
          const data = await res.json();
          if (data.ok) return true;
        }

        // Fallback without HTML parse_mode if Telegram rejected formatting
        const plainPayload: Record<string, any> = {
          chat_id: singleChatId,
          text: String(messageText).replace(/<[^>]*>/g, '')
        };
        if (replyMarkup) {
          plainPayload.reply_markup = replyMarkup;
        }
        const retryRes = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(plainPayload)
        });
        return retryRes.ok;
      } catch (err) {
        console.error(`Telegram notification error for ID ${singleChatId}:`, err);
        return false;
      }
    })
  );

  return results.some(r => r.status === 'fulfilled' && r.value === true);
};

export const formatBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '0 بايت';
  if (bytes < 1024) return `${bytes} بايت`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} كيلوبايت`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} ميجابايت`;
};

export const getBase64SizeInBytes = (base64: string): number => {
  if (!base64 || !base64.startsWith('data:')) return 0;
  const parts = base64.split(',');
  if (!parts[1]) return 0;
  const padding = parts[1].endsWith('==') ? 2 : parts[1].endsWith('=') ? 1 : 0;
  return Math.max(0, Math.round((parts[1].length * 3) / 4) - padding);
};

export const getImageWithCacheBust = (url?: string, timestamp?: number | string): string => {
  if (!url) return '';
  let cleanUrl = url.trim();
  if (cleanUrl.startsWith('data:') || cleanUrl.startsWith('blob:')) return cleanUrl;
  
  // Clean trailing slashes on image extensions e.g. .jpg/ -> .jpg
  cleanUrl = cleanUrl.replace(/(\.(jpe?g|png|webp|gif|svg|avif))\/*$/i, '$1');
  // Ensure leading slash if relative image/upload path
  if (/^(images|uploads)\//i.test(cleanUrl)) {
    cleanUrl = '/' + cleanUrl;
  }

  if (!timestamp) return cleanUrl;
  try {
    const isAbsolute = cleanUrl.startsWith('http://') || cleanUrl.startsWith('https://');
    const dummyBase = 'http://localhost';
    const parsed = new URL(cleanUrl, isAbsolute ? undefined : dummyBase);
    parsed.searchParams.set('v', String(timestamp));
    if (isAbsolute) {
      return parsed.toString();
    } else {
      return parsed.pathname + parsed.search + parsed.hash;
    }
  } catch {
    const stripped = cleanUrl.replace(/([?&])v=[^&]*(&|$)/g, '$1').replace(/[?&]$/, '');
    const sep = stripped.includes('?') ? '&' : '?';
    return `${stripped}${sep}v=${timestamp}`;
  }
};

export interface UploadedImageInfo {
  name: string;
  origSize: string;
  origSizeBytes: number;
  compSize: string;
  compSizeBytes: number;
  origDim: string;
  compDim: string;
  savings?: string;
}

const compressImage = (
  base64Str: string, 
  maxWidth = 1200, 
  maxHeight = 1200, 
  quality = 0.75,
  preservePng = false
): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;

      if (width > height) {
        if (width > maxWidth) {
          height = Math.round(height * (maxWidth / width));
          width = maxWidth;
        }
      } else {
        if (height > maxHeight) {
          width = Math.round(width * (maxHeight / height));
          height = maxHeight;
        }
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const isPng = preservePng || base64Str.startsWith('data:image/png');
        if (!isPng) {
          ctx.fillStyle = '#FFFFFF';
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', quality));
      } else {
        resolve(base64Str);
      }
    };
    img.onerror = () => resolve(base64Str);
  });
};

const ImageUploadSizeBadge = ({ 
  meta, 
  imageUrl, 
  recommended 
}: { 
  meta?: UploadedImageInfo; 
  imageUrl?: string; 
  recommended: { dimensions: string; idealSize: string; formats: string } 
}) => {
  const [liveInfo, setLiveInfo] = useState<{ dim?: string; size?: string } | null>(null);

  useEffect(() => {
    if (!imageUrl) {
      setLiveInfo(null);
      return;
    }
    if (meta) {
      setLiveInfo(null);
      return;
    }

    const img = new Image();
    img.src = imageUrl;
    img.onload = () => {
      const dim = img.naturalWidth ? `${img.naturalWidth} × ${img.naturalHeight} بكسل` : undefined;
      const size = imageUrl.startsWith('data:') ? formatBytes(getBase64SizeInBytes(imageUrl)) : undefined;
      setLiveInfo({ dim, size });
    };
    img.onerror = () => {
      setLiveInfo(null);
    };
  }, [imageUrl, meta]);

  return (
    <div className="space-y-2 mt-2 w-full text-right" dir="rtl">
      {/* Recommended Specs Box */}
      <div className="bg-white/5 border border-white/10 rounded-xl p-3 text-[11px] text-gray-300">
        <div className="flex items-center gap-1.5 font-bold text-gray-200 mb-1.5">
          <HelpCircle className="w-3.5 h-3.5 text-brand-red shrink-0" />
          <span>المقاسات والمواصفات الموصى بها:</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[10px]">
          <div className="bg-black/40 px-2.5 py-1.5 rounded-lg border border-white/5">
            <span className="text-gray-400 block">الأبعاد الموصى بها:</span>
            <span className="font-bold text-white font-mono">{recommended.dimensions}</span>
          </div>
          <div className="bg-black/40 px-2.5 py-1.5 rounded-lg border border-white/5">
            <span className="text-gray-400 block">الحجم الأقصى المثالي:</span>
            <span className="font-bold text-emerald-400 font-mono">{recommended.idealSize}</span>
          </div>
          <div className="bg-black/40 px-2.5 py-1.5 rounded-lg border border-white/5">
            <span className="text-gray-400 block">الصيغ المفضلة:</span>
            <span className="font-bold text-gray-300 font-mono">{recommended.formats}</span>
          </div>
        </div>
      </div>

      {/* Selected Image Information Badge */}
      {meta ? (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="flex items-center gap-1.5 font-bold text-emerald-400">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="line-clamp-1">بيانات الصورة المرفوعة: {meta.name}</span>
            </div>
            {meta.savings && (
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full text-[10px] font-bold font-mono">
                توفير {meta.savings} عبر التحسين والضغط الذكي
              </span>
            )}
          </div>
          
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
            <div className="bg-black/50 p-2 rounded-lg border border-white/5">
              <span className="text-gray-400 block text-[10px]">الحجم الأصلي قبل الرفع:</span>
              <span className="font-bold text-white font-mono text-xs">{meta.origSize}</span>
              <span className="text-gray-400 text-[9px] block font-mono">({meta.origDim})</span>
            </div>
            <div className="bg-black/50 p-2 rounded-lg border border-brand-red/20">
              <span className="text-brand-red block text-[10px] font-bold">الحجم الفعلي المحفوظ:</span>
              <span className="font-bold text-white font-mono text-xs">{meta.compSize}</span>
              <span className="text-gray-400 text-[9px] block font-mono">({meta.compDim})</span>
            </div>
            <div className="bg-black/50 p-2 rounded-lg border border-white/5 col-span-2 sm:col-span-1 flex flex-col justify-center">
              <span className="text-gray-400 block text-[10px]">سرعة العرض والتصفح:</span>
              <span className="font-bold text-white text-xs flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-brand-red animate-pulse"></span>
                فائقة السرعة ومثالية ✓
              </span>
            </div>
          </div>
        </div>
      ) : liveInfo ? (
        <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 text-gray-300">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-brand-red" />
            <span className="text-[11px] text-gray-400">بيانات الصورة الحالية:</span>
            {liveInfo.dim && <span className="font-mono text-white text-[11px] bg-black/40 px-1.5 py-0.5 rounded border border-white/5">{liveInfo.dim}</span>}
          </div>
          {liveInfo.size ? (
            <span className="font-mono font-bold text-white bg-brand-red/15 px-2 py-0.5 rounded text-[11px] border border-brand-red/30">
              حجم الملف: {liveInfo.size} (محسّنة للويب)
            </span>
          ) : (
            <span className="text-gray-400 text-[10px]">رابط صورة خارجي مباشر</span>
          )}
        </div>
      ) : null}
    </div>
  );
};

const Ticker = ({ settings }: { settings: AppSettings }) => {
  const { t, lang } = useLanguage();
  
  const items = (lang === 'ar' && settings.tickerText)
    ? settings.tickerText.split('•').map(s => s.trim()).filter(Boolean)
    : lang === 'en'
    ? [
        '24/7 Mobile Car Maintenance',
        'Free Car Wash with Every Service',
        'Available Round the Clock',
        'DR. FIX AUTO SERVICES',
        'Certified Technicians to Your Doorstep',
        'Fast Response & Reliable Service'
      ]
    : [
        'خدمة صيانة متنقلة 24/7',
        'غسيل مجاني مع كل صيانة',
        'متاح 24 ساعة طوال الأسبوع',
        'DR. FIX AUTO SERVICES',
        'فنيون معتمدون حتى موقعك',
        'خدمة سريعة وموثوقة'
      ];

  const renderList = (keyPrefix: string) => (
    <div className="animate-ticker flex shrink-0 items-center justify-around gap-6 select-none will-change-transform">
      {items.map((item, idx) => (
        <span
          key={`${keyPrefix}-${idx}`}
          className="text-white font-display font-black text-xs sm:text-xs md:text-sm italic tracking-wide inline-flex items-center gap-3 drop-shadow-sm whitespace-nowrap px-2"
        >
          <span>{item}</span>
          <span className="w-1.5 h-1.5 rounded-full bg-white/80 shrink-0 inline-block" />
        </span>
      ))}
    </div>
  );

  return (
    <div 
      dir="ltr"
      className="bg-brand-red py-2 fixed top-0 left-0 right-0 z-[60] shadow-md overflow-hidden flex items-center border-b border-red-600/40 pointer-events-none select-none touch-none"
    >
      {renderList('set1')}
      {renderList('set2')}
    </div>
  );
};

const Navbar = ({ 
  settings, 
  isAdmin, 
  isMaintenance 
}: { 
  settings: AppSettings; 
  isAdmin?: boolean; 
  isMaintenance?: boolean;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { t, lang } = useLanguage();
  const { customer, setIsPortalOpen, setIsAuthOpen } = useCustomer();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Secret keyboard shortcut: Alt + L or Ctrl + Shift + A
      if ((e.altKey && (e.key === 'L' || e.key === 'l')) ||
          (e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a'))) {
        e.preventDefault();
        navigate(isAdmin ? '/ADMINDRFIX' : '/login');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAdmin, navigate]);

  const handleLogoClick = (e: React.MouseEvent) => {
    // In maintenance mode, prevent default navigation for unauthenticated users
    if (isMaintenance && !isAdmin) {
      e.preventDefault();
    }
  };

  const navLinks = [
    { name: t.nav.home, path: '/' },
    ...(settings.showServices !== false ? [{ name: t.nav.services, path: '/#services' }] : []),
    ...(settings.showPartners === true ? [{ name: t.nav.partners || 'شركاء النجاح', path: '/partners' }] : []),
    ...(settings.showGallery !== false ? [{ name: t.nav.gallery, path: '/#gallery' }] : []),
  ];

  const handleNavClick = (path: string) => {
    setIsOpen(false);
    if (path.startsWith('/#')) {
      const id = path.replace('/#', '');
      if (location.pathname === '/') {
        // Delay slightly so mobile dropdown collapses before calculating offset
        window.setTimeout(() => {
          if (scrollToElementWithOffset(id)) {
            window.history.replaceState(null, '', `/#${id}`);
          } else {
            navigate({ pathname: '/', hash: `#${id}` });
          }
        }, 140);
      } else {
        navigate({ pathname: '/', hash: `#${id}` });
      }
    } else if (path === '/' && location.pathname === '/') {
      window.setTimeout(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 100);
    } else {
      navigate(path);
    }
  };

  const handleBookNow = () => {
    setIsOpen(false);
    navigate('/booking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <nav className="fixed top-8 md:top-8.5 left-0 right-0 z-50 bg-brand-black/95 backdrop-blur-xl border-b border-white/10" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 sm:py-3 flex justify-between items-center gap-4">
        {/* Brand Logo */}
        <Link to="/" onClick={handleLogoClick} className="flex items-center gap-2.5 sm:gap-3 group select-none shrink-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 bg-black rounded-xl p-1 flex items-center justify-center border border-white/10 shadow-lg overflow-hidden group-hover:border-brand-red/50 transition-colors shrink-0">
            <img 
              src={getImageWithCacheBust(settings.logoUrl || '/logo-custom.png', settings.imageUpdatedAt)} 
              alt={settings.siteName || "DR.FIX"} 
              className="w-full h-full object-contain" 
              referrerPolicy="no-referrer" 
              loading="eager"
              decoding="async"
            />
          </div>
          <div className="flex flex-col">
            <span className="font-display font-black text-sm md:text-base tracking-tight group-hover:text-brand-red transition-colors whitespace-nowrap">
              {settings.siteName || 'Dr. Fix'}
            </span>
            <span className="text-[10px] text-gray-400 hidden sm:inline-block whitespace-nowrap">
              {lang === 'ar' ? 'صيانة سيارات احترافية' : 'Mobile Auto Care'}
            </span>
          </div>
        </Link>
        
        {/* Desktop Menu */}
        {isMaintenance && !isAdmin ? (
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <LanguageToggle />
          </div>
        ) : (
          <div className="hidden lg:flex items-center gap-3 xl:gap-5 text-xs xl:text-sm font-bold uppercase tracking-wider shrink-0">
            {navLinks.map((link) => (
              <button 
                key={link.path} 
                onClick={() => handleNavClick(link.path)}
                className={cn(
                  "transition-colors hover:text-brand-red cursor-pointer py-1 px-1.5 whitespace-nowrap", 
                  location.pathname === link.path ? "text-brand-red font-black" : "text-gray-200"
                )}
              >
                {link.name}
              </button>
            ))}

            <div className="h-4 w-px bg-white/15 mx-0.5 shrink-0" />

            <CustomerNavButton />

            <LanguageToggle />

            <div className="flex items-center gap-1.5 shrink-0">
              <a 
                href={`tel:${settings.phone || '0546870807'}`} 
                className="p-2 rounded-full bg-white/5 border border-white/10 text-white hover:bg-brand-red hover:border-brand-red transition-all shrink-0"
                title={lang === 'ar' ? 'اتصال هاتفي' : 'Phone Call'}
              >
                <Phone className="w-3.5 h-3.5" />
              </a>
              <a 
                href={`https://wa.me/${(settings.whatsapp || '966546870807').replace(/\+/g, '')}?text=${encodeURIComponent(lang === 'ar' ? 'السلام عليكم، لدي استفسار بخصوص خدمات DR.FIX' : 'Hello, I have an inquiry about DR.FIX services')}`} 
                target="_blank" 
                rel="noopener noreferrer" 
                onClick={() => trackWhatsAppClick('header_whatsapp')}
                className="p-2 rounded-full bg-white/5 border border-white/10 text-white hover:bg-brand-red hover:border-brand-red transition-all shadow-sm shrink-0 group"
                title={lang === 'ar' ? 'واتساب للاستفسارات' : 'WhatsApp Inquiries'}
              >
                <MessageCircle className="w-3.5 h-3.5 text-brand-red group-hover:text-white transition-colors" />
              </a>
            </div>

            <button 
              onClick={handleBookNow} 
              className="px-4 py-2 bg-brand-red hover:bg-red-700 rounded-full text-white font-display font-black text-xs red-glow-hover transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-md shadow-brand-red/30"
            >
              <Car className="w-3.5 h-3.5" />
              <span>{t.nav.bookNow}</span>
            </button>
          </div>
        )}

        {/* Mobile / Tablet Menu Toggle */}
        {isMaintenance && !isAdmin ? (
          <div className="flex items-center gap-2 lg:hidden shrink-0">
            <LanguageToggle />
          </div>
        ) : (
          <div className="flex items-center gap-2 lg:hidden shrink-0">
            <LanguageToggle />
            <button 
              onClick={() => setIsOpen(!isOpen)}
              className="p-2 rounded-xl bg-white/5 border border-white/10 text-white hover:text-brand-red hover:border-brand-red/30 transition-all cursor-pointer"
              aria-label="Toggle menu"
            >
              {isOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        )}
      </div>

      {/* Mobile Menu Overlay */}
      {!isMaintenance && (
        <AnimatePresence>
          {isOpen && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="lg:hidden bg-brand-dark/98 backdrop-blur-2xl border-b border-white/10 overflow-hidden shadow-2xl"
            >
              <div className="flex flex-col p-5 sm:p-6 gap-4 text-base font-bold">
                {navLinks.map((link) => (
                  <button 
                    key={link.path} 
                    onClick={() => handleNavClick(link.path)}
                    className={cn(
                      "text-start py-2.5 px-3 rounded-xl transition-all flex items-center justify-between hover:bg-white/5 cursor-pointer",
                      location.pathname === link.path ? "text-brand-red bg-brand-red/10" : "text-white"
                    )}
                  >
                    <span>{link.name}</span>
                    {lang === 'ar' ? (
                      <ChevronLeft className="w-4 h-4 opacity-50 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 opacity-50 shrink-0" />
                    )}
                  </button>
                ))}

                <div className="pt-1">
                  <CustomerNavButton isMobile onAction={() => setIsOpen(false)} />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <a 
                    href={`tel:${settings.phone || '0546870807'}`} 
                    onClick={() => setIsOpen(false)}
                    className="py-3 px-4 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center gap-2 text-sm text-white hover:bg-white/10 transition-colors"
                  >
                    <Phone className="w-4 h-4 text-brand-red" />
                    <span>{lang === 'ar' ? 'اتصال هاتفي' : 'Phone Call'}</span>
                  </a>
                  <a 
                    href={`https://wa.me/${(settings.whatsapp || '966546870807').replace(/\+/g, '')}?text=${encodeURIComponent(lang === 'ar' ? 'السلام عليكم، لدي استفسار بخصوص خدمات DR.FIX' : 'Hello, I have an inquiry about DR.FIX services')}`} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    onClick={() => {
                      trackWhatsAppClick('mobile_menu_whatsapp');
                      setIsOpen(false);
                    }}
                    className="py-3 px-4 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center gap-2 text-sm text-white hover:bg-white/10 hover:border-brand-red transition-colors group"
                  >
                    <MessageCircle className="w-4 h-4 text-brand-red" />
                    <span>{lang === 'ar' ? 'استفسار واتساب' : 'WhatsApp Inquiry'}</span>
                  </a>
                </div>

                <button 
                  onClick={handleBookNow} 
                  className="bg-brand-red py-3.5 px-6 rounded-xl text-center font-display text-white font-black text-sm shadow-lg shadow-brand-red/20 flex items-center justify-center gap-2"
                >
                  <Car className="w-4 h-4" />
                  {t.nav.bookNow}
                </button>

                <div className="flex justify-between items-center text-[10px] text-gray-500 pt-2 px-1 font-mono border-t border-white/5">
                  <span>Dr. Fix Auto Services</span>
                  <span>v2.5 • Verified</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </nav>
  );
};

const MobileQuickBar = ({ settings }: { settings: AppSettings }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, lang } = useLanguage();
  const { customer, setIsAuthOpen, setIsPortalOpen } = useCustomer();
  const [hasActiveModal, setHasActiveModal] = useState(false);

  useEffect(() => {
    const checkModal = () => {
      const activeModal = document.querySelector(
        '.fixed.inset-0:not(.pointer-events-none):not([aria-hidden="true"]), [role="dialog"], .modal-backdrop'
      );
      setHasActiveModal(!!activeModal);
    };

    const observer = new MutationObserver(checkModal);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    checkModal();

    return () => observer.disconnect();
  }, []);

  if (hasActiveModal) return null;

  const handleBookClick = () => {
    navigate('/booking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAccountClick = () => {
    if (customer) {
      setIsPortalOpen(true);
    } else {
      setIsAuthOpen(true);
    }
  };

  const whatsappNumber = (settings.whatsapp || '966546870807').replace(/\+/g, '').replace(/[^0-9]/g, '');
  const phoneNumber = settings.phone || '0546870807';

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-brand-black/95 backdrop-blur-xl border-t border-white/10 px-2.5 py-2 pb-safe shadow-[0_-10px_30px_rgba(0,0,0,0.8)]">
      <div className="grid grid-cols-4 gap-1.5 max-w-md mx-auto items-center">
        {/* Book Button */}
        <button
          onClick={handleBookClick}
          className="flex flex-col items-center justify-center py-1.5 px-1 rounded-xl bg-brand-red text-white font-bold transition-transform active:scale-95 shadow-md shadow-brand-red/30 cursor-pointer"
        >
          <Car className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] whitespace-nowrap font-display font-black">{t.nav.bookNow}</span>
        </button>

        {/* Customer Account / Login Button */}
        <button
          onClick={handleAccountClick}
          className={cn(
            "flex flex-col items-center justify-center py-1.5 px-1 rounded-xl border transition-all active:scale-95 cursor-pointer relative",
            customer
              ? "bg-brand-red/15 border-brand-red/40 text-white"
              : "bg-white/5 border-white/10 text-white hover:bg-white/10"
          )}
        >
          <User className="w-5 h-5 mb-0.5 text-brand-red" />
          <span className="text-[10px] whitespace-nowrap font-bold">
            {customer ? (lang === 'ar' ? 'حسابي' : 'Account') : (lang === 'ar' ? 'دخول' : 'Sign In')}
          </span>
        </button>

        {/* WhatsApp Inquiry Button */}
        <a
          href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(lang === 'ar' ? 'السلام عليكم، لدي استفسار بخصوص خدمات DR.FIX' : 'Hello, I have an inquiry about DR.FIX services')}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackWhatsAppClick('mobile_quickbar_whatsapp')}
          title={lang === 'ar' ? 'واتساب للاستفسارات فقط' : 'WhatsApp for inquiries only'}
          className="flex flex-col items-center justify-center py-1.5 px-1 rounded-xl bg-white/5 border border-white/10 text-white hover:bg-brand-red transition-all active:scale-95 group"
        >
          <MessageCircle className="w-5 h-5 mb-0.5 text-brand-red" />
          <span className="text-[10px] whitespace-nowrap font-bold">{lang === 'ar' ? 'استفسار' : 'Inquire'}</span>
        </a>

        {/* Call Button */}
        <a
          href={`tel:${phoneNumber}`}
          className="flex flex-col items-center justify-center py-1.5 px-1 rounded-xl bg-white/5 border border-white/10 text-white hover:bg-brand-red transition-all active:scale-95"
        >
          <Phone className="w-5 h-5 mb-0.5 text-brand-red" />
          <span className="text-[10px] whitespace-nowrap font-bold">{lang === 'ar' ? 'اتصال' : 'Call'}</span>
        </a>
      </div>
    </div>
  );
};

const Hero = ({ settings }: { settings: AppSettings }) => {
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);

  // Lock background scrolling when image zoom modal is open
  useScrollLock(isImageModalOpen);

  // Close modal on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsImageModalOpen(false);
    };
    if (isImageModalOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isImageModalOpen]);

  const handleBookNow = () => {
    navigate('/booking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className="relative min-h-[auto] sm:min-h-[85vh] lg:min-h-screen flex items-center pt-4 sm:pt-10 md:pt-20 pb-8 sm:pb-12 md:pb-16 overflow-hidden">
      {/* Background Pattern */}
      <div className="absolute inset-0 z-0 opacity-10 md:opacity-20 pointer-events-none overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-brand-red/25 via-transparent to-transparent" />
        <div className="grid grid-cols-6 md:grid-cols-12 h-full w-full border-x border-white/5">
          {[...Array(12)].map((_, i) => (
            <div key={i} className="border-r border-white/5 h-full" />
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8 relative z-10 grid lg:grid-cols-2 gap-8 lg:gap-12 items-center w-full">
        <motion.div 
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className={cn("text-center lg:text-right", lang === 'en' && "lg:text-left")}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3 }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-red/10 border border-brand-red/30 text-brand-red text-xs sm:text-sm font-bold mb-4 sm:mb-6 shadow-sm"
          >
            <span className="w-2 h-2 rounded-full bg-brand-red animate-pulse" />
            {lang === 'ar' ? (settings.heroBadge || t.hero.badge) : t.hero.badge}
          </motion.div>

          <h1 className="text-[1.65rem] xs:text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-display font-black leading-[1.25] sm:leading-tight md:leading-[1.15] mb-4 sm:mb-6 italic uppercase tracking-tight">
            {lang === 'ar' ? (settings.heroTitle || t.hero.title) : t.hero.title}{' '}<br className="hidden sm:inline" />
            <span className="text-brand-red relative inline-block mt-1 sm:mt-0">
              {lang === 'ar' ? (settings.heroSubtitle || t.hero.titleAccent) : t.hero.titleAccent}
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: '100%' }}
                transition={{ delay: 0.8, duration: 0.8 }}
                className="absolute -bottom-1 left-0 h-1 sm:h-1.5 bg-brand-red/30 rounded-full"
              />
            </span>
          </h1>

          <p className="text-xs sm:text-base md:text-lg text-gray-300 mb-6 sm:mb-8 max-w-xl mx-auto lg:mx-0 leading-relaxed font-normal">
            {t.hero.description}
          </p>

          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 sm:gap-4 justify-center lg:justify-start w-full">
            <button 
              onClick={handleBookNow} 
              className="w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 bg-brand-red text-white font-display font-black rounded-xl red-glow-hover transition-all flex items-center justify-center gap-2.5 sm:gap-3 text-sm sm:text-lg shadow-lg shadow-brand-red/20 active:scale-95 cursor-pointer min-h-[48px]"
            >
              <Car className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
              <span>{t.hero.ctaBook}</span>
            </button>
            <div className="grid grid-cols-2 sm:flex gap-2 sm:gap-3 w-full sm:w-auto">
              <a 
                href={`tel:${settings.phone || '0546870807'}`} 
                className="min-w-0 px-3 sm:px-6 py-3 sm:py-4 bg-white/5 border border-white/10 rounded-xl font-bold flex items-center justify-center gap-2 text-xs sm:text-base hover:bg-white/10 transition-all active:scale-95 cursor-pointer min-h-[48px] text-white" 
                title="اتصال هاتفي"
              >
                <Phone className="w-4 h-4 sm:w-5 sm:h-5 text-brand-red shrink-0" />
                <span className="truncate">{t.hero.ctaServices}</span>
              </a>
              <a 
                href={`https://wa.me/${(settings.whatsapp || '966546870807').replace(/\+/g, '')}?text=${encodeURIComponent(lang === 'ar' ? 'السلام عليكم، لدي استفسار بخصوص خدمات DR.FIX' : 'Hello, I have an inquiry about DR.FIX services')}`} 
                target="_blank" 
                rel="noopener noreferrer" 
                onClick={() => trackWhatsAppClick('hero_whatsapp')}
                className="min-w-0 px-3 sm:px-6 py-3 sm:py-4 bg-white/5 border border-white/10 rounded-xl font-bold flex items-center justify-center gap-2 text-xs sm:text-base hover:bg-white/10 hover:border-brand-red transition-all active:scale-95 cursor-pointer group text-white min-h-[48px]" 
                title={lang === 'ar' ? 'واتساب للاستفسارات فقط' : 'WhatsApp for inquiries only'}
              >
                <MessageCircle className="w-4 h-4 sm:w-5 sm:h-5 text-brand-red group-hover:scale-110 transition-transform shrink-0" />
                <span className="truncate">{lang === 'ar' ? 'استفسار واتساب' : 'WhatsApp Inquiry'}</span>
              </a>
            </div>
          </div>
          
          <motion.p 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.2 }}
            className="mt-6 sm:mt-10 text-[11px] sm:text-xs text-gray-500 italic font-medium"
          >
            {t.hero.prayer}
          </motion.p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 1, y: 0 }}
          animate={{ 
            y: [0, -8, 0]
          }}
          transition={{ 
            y: {
              duration: 6,
              repeat: Infinity,
              ease: "easeInOut"
            }
          }}
          className="relative px-0 sm:px-4 md:px-0 w-full"
        >
          <div 
            onClick={() => setIsImageModalOpen(true)}
            className="relative z-10 rounded-2xl sm:rounded-3xl overflow-hidden border border-white/10 red-glow shadow-2xl cursor-pointer group select-none transition-all duration-300 active:scale-[0.99] hover:border-brand-red/60"
            title={lang === 'ar' ? "انقر لعرض الصورة كاملة" : "Click to view full image"}
          >
            <img 
              src={getImageWithCacheBust(settings.heroImageUrl || "/hero-custom.jpg", settings.imageUpdatedAt)} 
              alt="Dr. Fix Car Maintenance" 
              width={1200}
              height={675}
              className={cn(
                "w-full aspect-[16/10] sm:aspect-auto h-[220px] xs:h-[260px] sm:h-[320px] md:h-[380px] lg:h-[440px] bg-neutral-950 transition-transform duration-500 group-hover:scale-105",
                settings.heroImageFit === 'contain' ? 'object-contain' : 'object-cover object-center'
              )}
              onError={(e) => {
                const target = e.target as HTMLImageElement;
                if (!target.src.includes('/hero-custom.jpg')) {
                  target.src = '/hero-custom.jpg';
                }
              }}
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="async"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-brand-black/90 via-transparent to-transparent opacity-60 pointer-events-none" />

            {/* Tap to zoom hint badge */}
            <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 bg-black/70 backdrop-blur-md border border-white/20 rounded-full px-2.5 py-1 flex items-center gap-1.5 text-white/90 text-[10px] sm:text-[11px] font-medium shadow-lg opacity-90 group-hover:opacity-100 group-hover:bg-brand-red transition-all">
              <ZoomIn className="w-3.5 h-3.5 text-white" />
              <span>{lang === 'ar' ? 'عرض كامل' : 'Full view'}</span>
            </div>
            
            {/* Quick floating stat badge on image */}
            {settings.showHeroImageBadge !== false && (
              <div className="absolute bottom-2.5 right-2.5 sm:bottom-6 sm:right-6 bg-brand-black/90 backdrop-blur-md border border-white/15 rounded-xl px-2.5 py-1 sm:px-3.5 sm:py-2 flex items-center gap-2 sm:gap-3 shadow-xl pointer-events-none max-w-[85%]">
                <div className="w-2 h-2 sm:w-3 sm:h-3 rounded-full bg-green-500 animate-ping shrink-0" />
                <div className={cn("min-w-0", lang === 'ar' ? "text-right" : "text-left")}>
                  <div className="text-[10px] sm:text-xs font-bold text-white leading-tight truncate">
                    {lang === 'ar'
                      ? (settings.heroImageBadgeTitle || "خدمة متنقلة وسريعة")
                      : "Fast & Mobile Service"}
                  </div>
                  <div className="text-[9px] sm:text-[10px] text-gray-400 mt-0.5 truncate">
                    {lang === 'ar'
                      ? (settings.heroImageBadgeSubtitle || "نصلك أينما كنت بجدة")
                      : "We reach you anywhere in Jeddah"}
                  </div>
                </div>
              </div>
            )}
          </div>
          
          <div className="absolute -top-5 -right-5 md:-top-10 md:-right-10 w-28 h-28 md:w-48 md:h-48 bg-brand-red/20 blur-3xl rounded-full pointer-events-none" />
          <div className="absolute -bottom-5 -left-5 md:-bottom-10 md:-left-10 w-36 h-36 md:w-64 md:h-64 bg-brand-red/15 blur-3xl rounded-full pointer-events-none" />
        </motion.div>
      </div>

      {/* Full Image Lightbox Modal */}
      <AnimatePresence>
        {isImageModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setIsImageModalOpen(false)}
            className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-xl flex flex-col items-center justify-center p-2.5 sm:p-6 cursor-zoom-out overscroll-contain"
          >
            {/* Top action bar */}
            <div className="absolute top-4 sm:top-6 left-4 sm:left-6 right-4 sm:right-6 flex justify-between items-center z-20 pointer-events-auto">
              <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md rounded-full px-3.5 py-1.5 border border-white/15 text-xs text-white/90 font-medium">
                <ZoomIn className="w-4 h-4 text-brand-red" />
                <span>{lang === 'ar' ? 'عرض الصورة كاملة' : 'Full Image View'}</span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsImageModalOpen(false);
                }}
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-brand-red text-white flex items-center justify-center transition-all duration-200 border border-white/20 active:scale-95 shadow-lg"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Full Image Box */}
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-5xl max-h-[85vh] w-full flex items-center justify-center"
            >
              <img
                src={getImageWithCacheBust(settings.heroImageUrl || "/hero-custom.jpg", settings.imageUpdatedAt)}
                alt="Dr. Fix Full"
                className="max-h-[82vh] max-w-full w-auto h-auto object-contain rounded-xl sm:rounded-2xl border border-white/15 shadow-2xl"
              />
            </motion.div>

            {/* Bottom helper tip */}
            <div className="absolute bottom-4 sm:bottom-6 text-center text-xs text-gray-400 pointer-events-none">
              {lang === 'ar' ? 'انقر في أي مكان للإغلاق' : 'Click anywhere to close'}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

const ServiceCard = React.memo(({ icon: Icon, title, description, onClick }: { icon: any, title: string, description: string, onClick?: () => void }) => {
  const { t, lang } = useLanguage();
  return (
    <motion.div 
      whileHover={{ 
        y: -15,
        rotateX: 8,
        rotateY: -8,
        scale: 1.05,
        transition: { type: "spring", stiffness: 400, damping: 20 }
      }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="glass-card p-4 md:p-5 group hover:border-brand-red/50 transition-all cursor-pointer relative overflow-hidden h-full flex flex-col whitespace-normal"
      style={{ transformStyle: 'preserve-3d', perspective: '1000px' }}
    >
      <div className="absolute top-0 right-0 w-32 h-32 bg-brand-red/5 blur-3xl rounded-full -mr-16 -mt-16 group-hover:bg-brand-red/10 transition-colors" />
      
      <div className="w-8 h-8 bg-white/5 rounded-lg flex items-center justify-center mb-2 group-hover:bg-brand-red transition-all duration-500 relative z-10 shadow-xl shadow-black/20">
        <Icon className="w-4 h-4 text-brand-red group-hover:text-white transition-colors" />
      </div>
      <h3 className="text-base font-display font-black mb-2 italic uppercase tracking-tight relative z-10 group-hover:text-brand-red transition-colors whitespace-normal">{title}</h3>
      <p className="text-gray-400 text-[11px] leading-relaxed relative z-10 flex-1 whitespace-normal line-clamp-3">{description}</p>

      <div className="mt-3 pt-2.5 border-t border-white/10 text-[10px] text-gray-400/90 font-medium relative z-10">
        {t.services.pricingNote}
      </div>
      
      <div className={cn("mt-3 flex items-center gap-2 text-brand-red font-bold italic text-xs opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-all sm:group-hover:translate-x-2", lang === 'en' && "sm:group-hover:-translate-x-2")} style={{ transform: 'translateZ(15px)' }}>
        <span>{t.services.bookNow}</span>
        <ArrowLeft className={cn("w-3.5 h-3.5 transition-transform", lang === 'en' && "rotate-180")} />
      </div>
    </motion.div>
  );
});

const STATIC_SERVICES = [
  { id: 's1', title: 'خدمة من الباب للباب', titleEn: 'Door to Door Service', description: 'نستلم سيارتك من موقعك، ونجري الصيانة اللازمة لها، ونغسلها، ثم نعيدها إليك جاهزة.', descriptionEn: 'We pick up your car, perform maintenance, wash it, and deliver it back.', icon: 'Car' },
  { id: 's2', title: 'ميكانيكا عامة', titleEn: 'General Mechanics', description: 'إصلاح المحركات، الجيربوكس، وأنظمة التعليق بأعلى معايير الجودة.', descriptionEn: 'Engine, gearbox, and suspension repairs with high quality standards.', icon: 'Wrench' },
  { id: 's3', title: 'كهرباء وبرمجة', titleEn: 'Electrical & Programming', description: 'فحص كمبيوتر، برمجة مفاتيح، وإصلاح كافة المشاكل الكهربائية المعقدة.', descriptionEn: 'Computer diagnostics, key programming, and complex electrical repairs.', icon: 'Zap' },
  { id: 's4', title: 'تكييف وتبريد', titleEn: 'AC & Cooling', description: 'فحص تسريب الفريون، تعبئة فريون أصلي، وإصلاح الكمبروسر.', descriptionEn: 'Freon leak check, original freon refill, and compressor repair.', icon: 'Cpu' },
  { id: 's5', title: 'سمكرة وطلاء', titleEn: 'Body & Paint', description: 'إصلاح الصدمات وطلاء فرن حراري بأجود أنواع البويات العالمية.', descriptionEn: 'Accident repair and thermal oven painting with top-quality paints.', icon: 'Hammer' },
  { id: 's6', title: 'فحص قبل الشراء', titleEn: 'Pre-purchase Inspection', description: 'فحص شامل للسيارة (ميكانيكا، كهرباء، بودي) مع تقرير مفصل.', descriptionEn: 'Comprehensive car inspection (mechanics, electrical, body) with a detailed report.', icon: 'Shield' },
];

const Services = ({ onServiceSelect }: { onServiceSelect: (type: string) => void }) => {
  const [services, setServices] = useState<ServiceItem[]>(() => {
    try {
      const cached = localStorage.getItem('drfix_cached_services');
      if (cached) return JSON.parse(cached);
    } catch {}
    return STATIC_SERVICES as any;
  });
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isMouseDown, setIsMouseDown] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeftState, setScrollLeftState] = useState(0);
  const { t, lang } = useLanguage();

  useEffect(() => {
    let cancelled = false;
    try {
      const cachedAt = Number(localStorage.getItem('drfix_cached_services_ts') || '0');
      const hasCached = Boolean(localStorage.getItem('drfix_cached_services'));
      if (hasCached && Date.now() - cachedAt < 10 * 60 * 1000) return;
    } catch {}

    const q = query(collection(db, 'services'), limit(24));
    getDocs(q)
      .then((snapshot) => {
        if (cancelled) return;
        const results: ServiceItem[] = [];
        snapshot.forEach((d) => {
          results.push({ id: d.id, ...d.data() } as ServiceItem);
        });
        if (results.length > 0) {
          setServices(results);
          try {
            localStorage.setItem('drfix_cached_services', JSON.stringify(results));
            localStorage.setItem('drfix_cached_services_ts', String(Date.now()));
          } catch {}
        }
        setLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        handleFirestoreError(error, OperationType.LIST, 'services');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!scrollRef.current) return;
    setIsMouseDown(true);
    setStartX(e.pageX - scrollRef.current.offsetLeft);
    setScrollLeftState(scrollRef.current.scrollLeft);
  };

  const handleMouseLeaveOrUp = () => {
    setIsMouseDown(false);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDown || !scrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollRef.current.offsetLeft;
    const walk = (x - startX) * 1.5;
    scrollRef.current.scrollLeft = scrollLeftState - walk;
  };

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const { clientWidth } = scrollRef.current;
      const scrollAmount = direction === 'left' ? -clientWidth / 2 : clientWidth / 2;
      
      scrollRef.current.scrollBy({
        left: scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  const getIcon = (iconName: string) => {
    const icons: Record<string, any> = {
      Car, Wrench, Zap, Cpu, Hammer, Shield, Star, Tool: Wrench
    };
    return icons[iconName] || Wrench;
  };

  const allServices = React.useMemo(() => {
    const seen = new Set<string>();
    const merged: ServiceItem[] = [];

    services.forEach(s => {
      const key = s.id || s.title;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(s);
      }
    });

    STATIC_SERVICES.forEach(staticS => {
      const key = staticS.id || staticS.title;
      if (!seen.has(key) && !merged.some(m => m.title === staticS.title)) {
        seen.add(key);
        merged.push(staticS as any);
      }
    });

    return merged.length > 0 ? merged : (STATIC_SERVICES as any);
  }, [services]);

  const resolveServiceCopy = (service: ServiceItem) => {
    if (lang === 'ar') {
      return { title: service.title, description: service.description };
    }
    const matchedStatic = STATIC_SERVICES.find(
      (s) => s.title === service.title || s.id === service.id
    );
    const hasArabic = (txt?: string) => /[\u0600-\u06FF]/.test(txt || '');
    const titleEn = (service.titleEn && !hasArabic(service.titleEn))
      ? service.titleEn
      : (matchedStatic?.titleEn || (!hasArabic(service.title) ? service.title : 'Auto Maintenance Service'));
    const descEn = (service.descriptionEn && !hasArabic(service.descriptionEn))
      ? service.descriptionEn
      : (matchedStatic?.descriptionEn || (!hasArabic(service.description) ? service.description : 'Professional mobile and workshop maintenance across Jeddah.'));
    return { title: titleEn, description: descEn };
  };

  if (loading) return null;

  return (
    <section id="services" className="scroll-mt-28 py-10 sm:py-16 md:py-24 bg-brand-dark relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 md:px-6">
        <div className="flex flex-col md:flex-row justify-between items-center mb-12 md:mb-16 gap-4">
          <div className={cn("text-center md:text-right", lang === 'en' && "md:text-left")}>
            <h2 className="text-2xl md:text-4xl font-display font-black mb-4 italic uppercase">
              {t.services.title}{' '}<span className="text-brand-red">{t.services.titleAccent}</span>
            </h2>
            <div className={cn("w-20 md:w-24 h-1.5 bg-brand-red mx-auto md:mx-0 rounded-full", lang === 'en' && "md:mr-0 md:ml-auto")} />
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => scroll(lang === 'ar' ? 'right' : 'left')}
              className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white hover:bg-brand-red hover:border-brand-red transition-all cursor-pointer"
              aria-label="Previous services"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              onClick={() => scroll(lang === 'ar' ? 'left' : 'right')}
              className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white hover:bg-brand-red hover:border-brand-red transition-all cursor-pointer"
              aria-label="Next services"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div 
          ref={scrollRef}
          onMouseDown={handleMouseDown}
          onMouseLeave={handleMouseLeaveOrUp}
          onMouseUp={handleMouseLeaveOrUp}
          onMouseMove={handleMouseMove}
          className={cn(
            "flex overflow-x-auto gap-4 md:gap-6 pb-8 no-scrollbar touch-pan-x select-none",
            isMouseDown ? "cursor-grabbing" : "cursor-grab"
          )}
        >
          {allServices.map((service) => {
            const copy = resolveServiceCopy(service);
            return (
              <div key={service.id} className="w-[85vw] max-w-[280px] sm:max-w-[320px] md:max-w-[340px] shrink-0 h-full">
                <ServiceCard 
                  icon={getIcon(service.icon)} 
                  title={copy.title} 
                  description={copy.description}
                  onClick={() => onServiceSelect(service.title)}
                />
              </div>
            );
          })}
        </div>

        {/* All 13 services clarity strip */}
        <div className="mt-2 pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-start">
          <p className="text-xs sm:text-sm text-gray-400">
            {t.services.moreServicesNote}
          </p>
          <Link
            to="/booking"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-brand-red border border-white/10 hover:border-brand-red text-white text-xs font-bold transition-all shrink-0"
          >
            <span>{t.services.viewAllInBooking}</span>
            <ArrowLeft className={cn("w-3.5 h-3.5", lang === 'en' && "rotate-180")} />
          </Link>
        </div>
      </div>
    </section>
  );
};

interface Offer {
  id: string;
  title: string;
  titleEn?: string;
  price: string;
  subtitle?: string;
  subtitleEn?: string;
  features: string[];
  featuresEn?: string[];
  icon: 'tag' | 'zap';
  active?: boolean;
  createdAt: Timestamp;
}

const STATIC_OFFERS: Offer[] = [];

const Offers = ({ onOfferSelect }: { onOfferSelect?: (offer: Offer) => void }) => {
  const [offers, setOffers] = useState<Offer[]>(() => {
    try {
      const cached = localStorage.getItem('drfix_cached_offers');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          return parsed.filter((o: any) => !o.id?.startsWith('off-'));
        }
      }
    } catch {}
    return [];
  });
  const [loading, setLoading] = useState(false);
  const { t, lang } = useLanguage();
  const navigate = useNavigate();

  useEffect(() => {
    const q = query(collection(db, 'offers'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const results: Offer[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data() as Offer;
        if (data.active !== false) { // Default to active if not specified
          results.push({ id: doc.id, ...data } as Offer);
        }
      });
      setOffers(results);
      try { localStorage.setItem('drfix_cached_offers', JSON.stringify(results)); } catch {}
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'offers');
      if (isFirestoreQuotaError(error)) {
        try { unsubscribe(); } catch {}
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const allOffers = offers;

  if (loading || allOffers.length === 0) return null;

  const handleClaim = (offer: Offer) => {
    if (onOfferSelect) {
      onOfferSelect(offer);
    } else {
      navigate('/booking');
    }
  };

  return (
    <section id="offers" className="py-10 sm:py-16 md:py-24 bg-brand-black relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 md:px-6 relative z-10">
        <div className={cn("text-center mb-16", lang === 'en' && "md:text-left")}>
          <h2 className="text-2xl md:text-4xl font-display font-black mb-4 italic uppercase">
            {t.offers.title} <span className="text-brand-red">{t.offers.titleAccent}</span>
          </h2>
          <div className={cn("w-20 md:w-24 h-1.5 bg-brand-red mx-auto rounded-full", lang === 'en' && "md:mr-0 md:ml-auto")} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 md:gap-8">
          {allOffers.map((offer) => (
            <motion.div 
              key={offer.id}
              whileHover={{ 
                y: -15,
                rotateX: 5,
                rotateY: 5,
                scale: 1.03,
                transition: { type: "spring", stiffness: 400, damping: 20 }
              }}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              className="glass-card p-5 sm:p-6 md:p-8 border-brand-red/20 relative overflow-hidden group h-full flex flex-col"
              style={{ transformStyle: 'preserve-3d', perspective: '1000px' }}
            >
              <div className="absolute top-0 left-0 w-full h-1.5 bg-brand-red shadow-[0_0_15px_rgba(255,51,51,0.5)]" />
              <div className="flex justify-between items-start mb-6">
                <div className="w-12 h-12 bg-brand-red/10 rounded-xl flex items-center justify-center group-hover:bg-brand-red transition-all duration-500 shadow-xl shadow-black/20">
                  {offer.icon === 'zap' ? <Zap className="w-6 h-6 text-brand-red group-hover:text-white transition-colors" /> : <Tag className="w-6 h-6 text-brand-red group-hover:text-white transition-colors" />}
                </div>
                <div className={cn("text-left", lang === 'ar' && "text-right")}>
                  <span className="text-3xl font-display font-black text-brand-red italic drop-shadow-2xl">{offer.price}</span>
                  {offer.subtitle && (
                    <div className="text-[10px] text-brand-red font-bold uppercase mt-1 tracking-widest">
                      {lang === 'ar' 
                        ? offer.subtitle 
                        : (offer.subtitleEn || offer.subtitle.replace(/ريال فقط/g, 'SAR only').replace(/ريال شامل/g, 'SAR inclusive').replace(/ريال/g, 'SAR'))}
                    </div>
                  )}
                </div>
              </div>
              <h3 className="text-lg font-display font-black mb-4 italic uppercase tracking-tight">
                {lang === 'ar' ? offer.title : (offer.titleEn || offer.title)}
              </h3>
              <ul className="space-y-3 text-gray-400 mb-8 flex-1">
                {(lang === 'ar' ? offer.features : (offer.featuresEn || offer.features)).map((feature: string, idx: number) => (
                  <li key={idx} className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-brand-red flex-shrink-0" />
                    <span className="text-xs">{feature}</span>
                  </li>
                ))}
              </ul>
              <button 
                type="button"
                onClick={() => handleClaim(offer)}
                className="w-full py-4 bg-white/5 border border-white/10 rounded-xl font-display font-black italic text-center hover:bg-brand-red hover:border-brand-red transition-all group-hover:shadow-lg group-hover:shadow-brand-red/20 cursor-pointer active:scale-95" 
                style={{ transform: 'translateZ(25px)' }}
              >
                {t.offers.claimOffer}
              </button>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

const STATIC_GALLERY: GalleryItem[] = [
  { id: 'g1', title: 'صيانة محركات', titleEn: 'Engine Maintenance', imageUrl: 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&q=80&w=1000', category: 'صيانة', categoryEn: 'Maintenance', createdAt: Timestamp.now() },
  { id: 'g2', title: 'فحص كمبيوتر', titleEn: 'Computer Diagnostics', imageUrl: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&q=80&w=1000', category: 'صيانة', categoryEn: 'Diagnostics', createdAt: Timestamp.now() },
  { id: 'g3', title: 'تعديل بودي', titleEn: 'Body Repair', imageUrl: 'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&q=80&w=1000', category: 'سمكرة', categoryEn: 'Bodywork', createdAt: Timestamp.now() },
  { id: 'g4', title: 'تلميع ساطع', titleEn: 'Deep Detailing', imageUrl: 'https://images.unsplash.com/photo-1520340356584-f9917d1eea6f?auto=format&fit=crop&q=80&w=1000', category: 'تلميع', categoryEn: 'Detailing', createdAt: Timestamp.now() },
];

const Gallery = ({ settings }: { settings?: AppSettings }) => {
  const [items, setItems] = useState<GalleryItem[]>(() => {
    try {
      const cached = localStorage.getItem('drfix_cached_gallery');
      if (cached) return JSON.parse(cached);
    } catch {}
    return STATIC_GALLERY;
  });
  const [loading, setLoading] = useState(false);
  const { t, lang } = useLanguage();

  useEffect(() => {
    let cancelled = false;
    try {
      const cachedAt = Number(localStorage.getItem('drfix_cached_gallery_ts') || '0');
      const hasCached = Boolean(localStorage.getItem('drfix_cached_gallery'));
      if (hasCached && Date.now() - cachedAt < 10 * 60 * 1000) return;
    } catch {}

    const q = query(collection(db, 'gallery'), orderBy('createdAt', 'desc'), limit(8));
    getDocs(q)
      .then((snapshot) => {
        if (cancelled) return;
        const results: GalleryItem[] = [];
        snapshot.forEach((d) => {
          results.push({ id: d.id, ...d.data() } as GalleryItem);
        });
        if (results.length > 0) {
          setItems(results);
          try {
            localStorage.setItem('drfix_cached_gallery', JSON.stringify(results));
            localStorage.setItem('drfix_cached_gallery_ts', String(Date.now()));
          } catch {}
        }
        setLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        handleFirestoreError(error, OperationType.LIST, 'gallery');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const allItems = React.useMemo(() => {
    const seen = new Set<string>();
    const merged: GalleryItem[] = [];

    items.forEach(item => {
      const key = item.id || item.title;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    });

    STATIC_GALLERY.forEach(staticItem => {
      const key = staticItem.id || staticItem.title;
      if (!seen.has(key) && !merged.some(item => item.title === staticItem.title)) {
        seen.add(key);
        merged.push(staticItem);
      }
    });

    return merged.length > 0 ? merged : STATIC_GALLERY;
  }, [items]);

  const [lightboxItem, setLightboxItem] = useState<{ src: string; title: string; category: string } | null>(null);
  useScrollLock(Boolean(lightboxItem));

  useEffect(() => {
    if (!lightboxItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem]);

  const translateGalleryField = (value: string, explicitEn?: string, kind: 'title' | 'category' = 'title'): string => {
    if (lang === 'ar') return value;
    const hasArabic = (txt?: string) => /[\u0600-\u06FF]/.test(txt || '');
    if (explicitEn && !hasArabic(explicitEn)) return explicitEn;
    if (!hasArabic(value)) return value;

    const normalized = (value || '').trim();
    const exactMap: Record<string, string> = {
      'صيانة محركات': 'Engine Maintenance',
      'فحص كمبيوتر': 'Computer Diagnostics',
      'تعديل بودي': 'Body Repair',
      'تلميع ساطع': 'Deep Detailing',
      'صيانة': 'Maintenance',
      'سمكرة': 'Bodywork',
      'سمكرة وطلاء': 'Body & Paint',
      'تلميع': 'Detailing',
      'كهرباء': 'Electrical',
      'كهرباء وبرمجة': 'Electrical & Programming',
      'برمجة': 'Programming',
      'تكييف': 'AC & Cooling',
      'تكييف وتبريد': 'AC & Cooling',
      'ميكانيكا': 'Mechanics',
      'ميكانيكا عامة': 'General Mechanics',
      'فحص': 'Inspection',
      'فحص قبل الشراء': 'Pre-Purchase Inspection',
      'فرامل': 'Brakes',
      'بطاريات': 'Battery Service',
      'إطارات': 'Tires & Alignment',
      'صيانة دورية': 'Routine Maintenance',
      'خدمة متنقلة': 'Mobile Service',
      'غسيل': 'Car Wash'
    };
    if (exactMap[normalized]) return exactMap[normalized];

    if (normalized.includes('محرك')) return 'Engine Repair & Care';
    if (normalized.includes('كمبيوتر') || normalized.includes('فحص')) return 'Diagnostic Inspection';
    if (normalized.includes('بودي') || normalized.includes('سمكر') || normalized.includes('طلاء') || normalized.includes('دهان')) return 'Body & Paint Craftsmanship';
    if (normalized.includes('تلميع') || normalized.includes('غسيل')) return 'Premium Detailing';
    if (normalized.includes('تكييف') || normalized.includes('فريون')) return 'AC & Cooling Service';
    if (normalized.includes('كهرب') || normalized.includes('بطار')) return 'Electrical & Battery Service';
    if (normalized.includes('فرامل') || normalized.includes('فحمات')) return 'Brake System Service';
    return kind === 'category' ? 'Maintenance' : 'Workshop Showcase';
  };

  if (loading) return null;

  return (
    <section id="gallery" className="scroll-mt-28 py-10 sm:py-16 md:py-24 bg-brand-dark">
      <div className="max-w-7xl mx-auto px-4 md:px-6">
        <div className={cn("text-center mb-12 sm:mb-16", lang === 'en' && "md:text-left")}>
          <h2 className="text-2xl md:text-4xl font-display font-black mb-3 italic uppercase">
            {t.gallery.title}{' '}<span className="text-brand-red">{t.gallery.titleAccent}</span>
          </h2>
          <div className={cn("w-20 md:w-24 h-1.5 bg-brand-red mx-auto rounded-full", lang === 'en' && "md:mr-0 md:ml-auto")} />
          <p className="mt-3 text-xs sm:text-sm text-gray-400/80 font-normal max-w-xl mx-auto tracking-wide leading-relaxed">
            {t.gallery.description}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
          {allItems.map((item, idx) => {
            const displayTitle = translateGalleryField(item.title, item.titleEn, 'title');
            const displayCategory = translateGalleryField(item.category, item.categoryEn, 'category');
            const imgSrc = getImageWithCacheBust(item.imageUrl, (item as any).updatedAt || settings?.imageUpdatedAt);
            return (
              <motion.button
                type="button"
                key={item.id}
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.05 }}
                viewport={{ once: true, margin: "-50px" }}
                onClick={() => setLightboxItem({ src: imgSrc, title: displayTitle, category: displayCategory })}
                className="group relative aspect-square rounded-2xl overflow-hidden border border-white/10 hover:border-brand-red/60 shadow-lg cursor-zoom-in text-start w-full"
                aria-label={lang === 'ar' ? `تكبير صورة: ${displayTitle}` : `Zoom image: ${displayTitle}`}
              >
                <img 
                  src={imgSrc} 
                  alt={displayTitle} 
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute top-2.5 left-2.5 bg-black/70 backdrop-blur-md border border-white/20 rounded-full p-1.5 text-white/90 opacity-0 group-hover:opacity-100 transition-opacity">
                  <ZoomIn className="w-3.5 h-3.5" />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent flex flex-col justify-end p-3.5 sm:p-4 transition-all">
                  <span className="text-brand-red text-[10px] sm:text-xs font-bold uppercase tracking-wider mb-0.5">
                    {displayCategory}
                  </span>
                  <h4 className="text-white text-xs sm:text-sm font-bold line-clamp-2 leading-snug drop-shadow-md">
                    {displayTitle}
                  </h4>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Gallery Image Lightbox Modal */}
      <AnimatePresence>
        {lightboxItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setLightboxItem(null)}
            className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-xl flex flex-col items-center justify-center p-3 sm:p-6 cursor-zoom-out overscroll-contain"
          >
            <div className="absolute top-4 sm:top-6 left-4 sm:left-6 right-4 sm:right-6 flex justify-between items-center z-20 pointer-events-auto">
              <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md rounded-full px-3.5 py-1.5 border border-white/15 text-xs text-white/90 font-medium">
                <ZoomIn className="w-4 h-4 text-brand-red" />
                <span>{lightboxItem.category}</span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxItem(null);
                }}
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-brand-red text-white flex items-center justify-center transition-all duration-200 border border-white/20 active:scale-95 shadow-lg cursor-pointer"
                aria-label={lang === 'ar' ? 'إغلاق الصورة' : 'Close image'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl w-full flex flex-col items-center justify-center gap-3 cursor-default"
            >
              <img
                src={lightboxItem.src}
                alt={lightboxItem.title}
                className="max-h-[78vh] max-w-full w-auto h-auto object-contain rounded-2xl border border-white/15 shadow-2xl"
                referrerPolicy="no-referrer"
              />
              <div className="text-center space-y-0.5">
                <span className="text-brand-red text-xs font-bold uppercase tracking-wider block">
                  {lightboxItem.category}
                </span>
                <h4 className="text-white text-sm sm:text-base font-bold">
                  {lightboxItem.title}
                </h4>
              </div>
            </motion.div>

            <div className="absolute bottom-4 sm:bottom-6 text-center text-xs text-gray-400 pointer-events-none">
              {lang === 'ar' ? 'انقر في أي مكان أو اضغط Esc للإغلاق' : 'Click anywhere or press Esc to close'}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

const BookingForm = ({ 
  selectedService, 
  settings,
  existingBookings = [],
  onOpenWorkflowGuide
}: { 
  selectedService?: string; 
  settings?: AppSettings;
  existingBookings?: MaintenanceRecord[];
  onOpenWorkflowGuide?: () => void;
}) => {
  const BOOKING_DRAFT_KEY = 'drfix_booking_draft_v1';
  const loadBookingDraft = () => {
    try {
      const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(BOOKING_DRAFT_KEY) : null;
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const initialDraft = React.useMemo(() => loadBookingDraft(), []);

  const [isSubmitted, setIsSubmitted] = useState(false);
  const [bookingCompletedLock, setBookingCompletedLock] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [validationSummary, setValidationSummary] = useState<string[]>([]);
  const [locationFieldError, setLocationFieldError] = useState<string | null>(null);
  const [confirmedBookingId, setConfirmedBookingId] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(() => initialDraft?.coords || null);
  const [locating, setLocating] = useState(false);
  const [locationName, setLocationName] = useState<string>(() => initialDraft?.locationName || '');
  const [locationError, setLocationError] = useState<string | null>(null);
  const [showLocationHelp, setShowLocationHelp] = useState(false);

  // Booking Date Selection States
  const [selectedServiceDate, setSelectedServiceDate] = useState<string>(() => initialDraft?.selectedServiceDate || new Date().toISOString().split('T')[0]);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>(() => initialDraft?.selectedTimeSlot || '');
  const [isImmediateBooking, setIsImmediateBooking] = useState<boolean>(() => Boolean(initialDraft?.isImmediateBooking));

  // Step 2: Inline Vehicle Registration & Saved Vehicle Selection States
  const [selectedCarId, setSelectedCarId] = useState<string>(() => initialDraft?.selectedCarId || '');
  const [showInlineAddCar, setShowInlineAddCar] = useState<boolean>(false);
  const [newCarMake, setNewCarMake] = useState<string>('');
  const [newCarModel, setNewCarModel] = useState<string>('');
  const [newCarYear, setNewCarYear] = useState<string>('');
  const [newCarPlate, setNewCarPlate] = useState<string>('');
  const [savingCar, setSavingCar] = useState<boolean>(false);
  const [carFormError, setCarFormError] = useState<string | null>(null);
  const [carFieldErrors, setCarFieldErrors] = useState<{ make?: string; model?: string; year?: string }>({});
  const [hasAttemptedCarSubmit, setHasAttemptedCarSubmit] = useState<boolean>(false);
  
  const { t, lang } = useLanguage();
  const { customer, openAuthModal, setIsPortalOpen, addCar } = useCustomer();
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<BookingFormData>({
    mode: 'onChange',
    defaultValues: {
      serviceType: initialDraft?.serviceType || '',
      description: initialDraft?.description || '',
      customerName: initialDraft?.customerName || '',
      phone: initialDraft?.phone || ''
    }
  });

  const watchedServiceType = watch('serviceType');
  const watchedDescription = watch('description');
  const watchedCustomerName = watch('customerName');
  const watchedPhone = watch('phone');

  // Live-update Step 3 validation summary on every field change after the first submit attempt
  React.useEffect(() => {
    if (!hasAttemptedSubmit) return;
    const msgs: string[] = [];
    if (!watchedServiceType) {
      msgs.push(lang === 'ar' ? 'يرجى اختيار نوع الخدمة المطلوبة.' : 'Please select a service type.');
    }
    const descTrimmed = String(watchedDescription || '').trim();
    if (!descTrimmed) {
      msgs.push(lang === 'ar' ? 'يرجى كتابة وصف مختصر للمشكلة أو الصيانة المطلوبة.' : 'Please describe the issue or service needed.');
    } else if (descTrimmed.length < 5) {
      msgs.push(lang === 'ar' ? 'يرجى كتابة وصف أوضح (5 أحرف على الأقل).' : 'Please enter at least 5 characters.');
    }
    if (!coords && locationName.trim().length < 3) {
      const locMsg = lang === 'ar'
        ? 'يرجى تحديد موقع السيارة عبر GPS أو قائمة الأحياء أو كتابة اسم الحي والعنوان.'
        : 'Please set your vehicle location via GPS, district picker, or address.';
      setLocationFieldError(locMsg);
      msgs.push(locMsg);
    } else {
      setLocationFieldError(null);
    }
    if (!String(watchedCustomerName || '').trim()) {
      msgs.push(lang === 'ar' ? 'يرجى إدخال اسم العميل.' : 'Please enter your name.');
    }
    if (!String(watchedPhone || customer?.phone || '').trim()) {
      msgs.push(lang === 'ar' ? 'رقم الجوال مطلوب لتأكيد الموعد.' : 'Mobile number is required.');
    }
    setValidationSummary(msgs);
  }, [
    hasAttemptedSubmit,
    watchedServiceType,
    watchedDescription,
    watchedCustomerName,
    watchedPhone,
    customer?.phone,
    locationName,
    coords,
    lang
  ]);

  // Live-update Step 2 / Inline Add Car errors whenever inputs change
  React.useEffect(() => {
    if (!hasAttemptedCarSubmit) return;
    const nextErrors: { make?: string; model?: string; year?: string } = {};
    if (!newCarMake.trim()) nextErrors.make = lang === 'ar' ? 'يرجى إدخال ماركة السيارة (مثال: تويوتا).' : 'Please enter car make.';
    if (!newCarModel.trim()) nextErrors.model = lang === 'ar' ? 'يرجى إدخال موديل السيارة (مثال: كامري).' : 'Please enter car model.';
    const yrCheck = validateCarYear(newCarYear, lang);
    if (!yrCheck.valid) nextErrors.year = yrCheck.error;
    setCarFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) {
      setCarFormError(null);
    } else {
      setCarFormError(
        lang === 'ar'
          ? 'يرجى تصحيح الحقول الموضحة أدناه قبل حفظ السيارة.'
          : 'Please fix the highlighted fields below before saving.'
      );
    }
  }, [hasAttemptedCarSubmit, newCarMake, newCarModel, newCarYear, lang]);

  // Auto-save form draft to sessionStorage so no input is lost on accidental reload or error
  React.useEffect(() => {
    if (isSubmitted || bookingCompletedLock) return;
    try {
      sessionStorage.setItem(
        BOOKING_DRAFT_KEY,
        JSON.stringify({
          serviceType: watchedServiceType || '',
          description: watchedDescription || '',
          customerName: watchedCustomerName || '',
          locationName,
          coords,
          selectedServiceDate,
          selectedTimeSlot,
          isImmediateBooking,
          selectedCarId
        })
      );
    } catch {}
  }, [
    isSubmitted,
    watchedServiceType,
    watchedDescription,
    watchedCustomerName,
    locationName,
    coords,
    selectedServiceDate,
    selectedTimeSlot,
    isImmediateBooking,
    selectedCarId
  ]);

  const notifiedBookingIdsRef = React.useRef<Set<string>>(new Set());
  const validationSummaryRef = React.useRef<HTMLDivElement | null>(null);
  const isAccountVerified = Boolean(customer && customer.phoneVerified !== false);
  const savedCars = React.useMemo(() => (Array.isArray(customer?.cars) ? customer!.cars : []), [customer]);

  const applySavedCarToForm = React.useCallback((car: { id: string; make: string; model: string; year: string; plateNumber?: string }) => {
    setSelectedCarId(car.id);
    setValue('carMake', car.make);
    setValue('carModel', car.model);
    setValue('carYear', car.year);
  }, [setValue]);

  React.useEffect(() => {
    if (customer) {
      if (customer.name) setValue('customerName', customer.name);
      if (customer.phone) setValue('phone', customer.phone);
    }
  }, [customer, setValue]);

  // Automatically select first saved vehicle whenever verified customer has saved cars
  React.useEffect(() => {
    if (!isAccountVerified || savedCars.length === 0) {
      setSelectedCarId('');
      return;
    }
    const stillExists = savedCars.find(c => c.id === selectedCarId);
    if (!stillExists) {
      applySavedCarToForm(savedCars[0]);
    }
  }, [isAccountVerified, savedCars, selectedCarId, applySavedCarToForm]);

  const handleSaveInlineCar = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasAttemptedCarSubmit(true);
    setCarFormError(null);
    const mk = newCarMake.trim();
    const md = newCarModel.trim();
    const yr = newCarYear.trim();
    const pl = newCarPlate.trim();

    const nextFieldErrors: { make?: string; model?: string; year?: string } = {};
    if (!mk) nextFieldErrors.make = lang === 'ar' ? 'يرجى إدخال ماركة السيارة (مثال: تويوتا).' : 'Please enter car make.';
    if (!md) nextFieldErrors.model = lang === 'ar' ? 'يرجى إدخال موديل السيارة (مثال: كامري).' : 'Please enter car model.';
    const yrCheck = validateCarYear(yr, lang);
    if (!yrCheck.valid || !yrCheck.normalized) {
      nextFieldErrors.year = yrCheck.error || (lang === 'ar'
        ? `يرجى إدخال سنة صنع صحيحة بين ${MIN_CAR_YEAR} و ${getMaxCarYear()}.`
        : `Please enter a valid year between ${MIN_CAR_YEAR} and ${getMaxCarYear()}.`);
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setCarFieldErrors(nextFieldErrors);
      setCarFormError(
        lang === 'ar'
          ? 'يرجى تصحيح الحقول الموضحة أدناه قبل حفظ السيارة.'
          : 'Please fix the highlighted fields below before saving.'
      );
      return;
    }
    setCarFieldErrors({});

    setSavingCar(true);
    const ok = await addCar({
      make: mk,
      model: md,
      year: yrCheck.normalized!,
      plateNumber: pl
    });
    setSavingCar(false);

    if (!ok) {
      setCarFormError(
        lang === 'ar'
          ? 'تعذر حفظ السيارة حالياً. يرجى التأكد من البيانات والمحاولة مجدداً.'
          : 'Could not save vehicle right now. Please try again.'
      );
      return;
    }

    setValue('carMake', mk);
    setValue('carModel', md);
    setValue('carYear', yrCheck.normalized!);
    setNewCarMake('');
    setNewCarModel('');
    setNewCarYear('');
    setNewCarPlate('');
    setHasAttemptedCarSubmit(false);
    setCarFieldErrors({});
    setCarFormError(null);
    setShowInlineAddCar(false);
  };

  React.useEffect(() => {
    const handlePrefill = (e: any) => {
      if (e.detail) {
        if (e.detail.customerName) setValue('customerName', e.detail.customerName);
        if (e.detail.customerPhone) setValue('phone', e.detail.customerPhone);
        if (e.detail.carMake) setValue('carMake', e.detail.carMake);
        if (e.detail.carModel) setValue('carModel', e.detail.carModel);
        if (e.detail.carYear) setValue('carYear', e.detail.carYear);
      }
    };
    window.addEventListener('drfix_prefill_booking', handlePrefill);
    return () => window.removeEventListener('drfix_prefill_booking', handlePrefill);
  }, [setValue]);

  const normalizeServiceType = (val?: string): string => {
    if (!val) return '';
    const lower = val.toLowerCase();
    if (lower.includes('باب') || lower.includes('door')) return 'home-service';
    if (lower.includes('ميكانيك') || lower.includes('mechanic')) return 'mechanic';
    if (lower.includes('كهرب') || lower.includes('electric')) return 'electric';
    if (lower.includes('برمج') || lower.includes('program')) return 'programming';
    if (lower.includes('سمكر') || lower.includes('بودي') || lower.includes('body') || lower.includes('طلاء') || lower.includes('دهان')) return 'bodywork';
    if (lower.includes('تكييف') || lower.includes('تبريد') || lower.includes('فريون') || lower.includes('ac')) return 'ac';
    if (lower.includes('فرامل') || lower.includes('فحمات') || lower.includes('brake')) return 'brakes';
    if (lower.includes('فحص') || lower.includes('شراء') || lower.includes('inspect')) return 'inspection';
    if (lower.includes('كفر') || lower.includes('إطار') || lower.includes('tire')) return 'tires';
    if (lower.includes('بطار') || lower.includes('battery')) return 'battery';
    if (lower.includes('تلميع') || lower.includes('detail')) return 'detailing';
    if (lower.includes('دور') || lower.includes('صيان') || lower.includes('maint')) return 'maintenance';
    return val;
  };

  React.useEffect(() => {
    if (customer && selectedService) {
      const key = normalizeServiceType(selectedService);
      setValue('serviceType', key);
      if (selectedService.includes('عرض:') || selectedService.includes('باقة')) {
        setValue('description', `طلب الاستفادة من ${selectedService}`);
      }
    }
  }, [customer, selectedService, setValue]);

  // Reverse geocode lat/long to readable Saudi district or city name
  const reverseGeocode = async (lat: number, lon: number) => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=ar`, {
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (res.ok) {
        const json = await res.json();
        const addr = json.address || {};
        const district = addr.neighbourhood || addr.suburb || addr.quarter || addr.city_district || addr.district || '';
        const city = addr.city || addr.town || addr.municipality || 'جدة';
        if (district) {
          return `${city} - حي ${district.replace(/^حي\s+/, '')}`;
        } else if (json.display_name) {
          return json.display_name.split(',').slice(0, 2).join(' - ');
        }
      }
    } catch {}
    return '';
  };

  const applyLocationSuccess = async (pos: GeolocationPosition) => {
    const lat = pos.coords.latitude;
    const lon = pos.coords.longitude;
    setCoords({ latitude: lat, longitude: lon });
    setLocationError(null);
    setShowLocationHelp(false);

    const prettyAddress = await reverseGeocode(lat, lon);
    if (prettyAddress) {
      setLocationName(prettyAddress);
    } else {
      setLocationName(lang === 'ar' ? `موقع محدد عبر GPS (${lat.toFixed(4)}, ${lon.toFixed(4)})` : `GPS (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
    }
    setLocating(false);
  };

  // Resilient multi-tier geolocation specifically optimized for iPhone / iOS Safari
  const handleGetLocation = () => {
    setLocationError(null);
    const isIOS = typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

    if (!navigator || !navigator.geolocation) {
      setLocationError(lang === 'ar' ? 'خاصية تحديد الموقع غير مدعومة في متصفحك الحالي.' : 'Geolocation is not supported by your browser.');
      setShowLocationHelp(true);
      return;
    }

    if (typeof window !== 'undefined' && window.isSecureContext === false && window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
      setLocationError(lang === 'ar' ? 'يتطلب تحديد الموقع اتصالاً آمناً (HTTPS).' : 'Location requires a secure HTTPS connection.');
      setShowLocationHelp(true);
      return;
    }

    setLocating(true);

    // Tier 1: Try GPS with 8s timeout and allow recent cache (60s)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        applyLocationSuccess(pos);
      },
      (err) => {
        console.warn('Geolocation Tier 1 error:', err);

        // If user actively denied permission on iOS/Safari, guide them on how to unblock
        if (err.code === 1) { // PERMISSION_DENIED
          setLocating(false);
          const msg = isIOS
            ? (lang === 'ar' 
                ? 'تم رفض إذن الموقع في متصفح سفاري (Safari). لتفعيله: اضغط على رمز (aA) أو القفل بجانب شريط العنوان > إعدادات موقع الويب > الموقع > السماح.' 
                : 'Location denied in Safari. Tap (aA) next to address bar > Website Settings > Location > Allow.')
            : (lang === 'ar' 
                ? 'تم رفض إذن الوصول للموقع في متصفحك. يرجى تفعيل إذن الموقع من شريط العنوان أو كتابة الحي يدوياً.' 
                : 'Location access denied. Please allow location in browser or type district manually.');
          setLocationError(msg);
          setShowLocationHelp(true);
          return;
        }

        // Tier 2 Fallback: If TIMEOUT (code 3) or POSITION_UNAVAILABLE (code 2), retry with low accuracy & longer cache!
        // This resolves the classic iPhone Safari timeout indoors by using Wi-Fi / Cell tower triangulation.
        navigator.geolocation.getCurrentPosition(
          (fallbackPos) => {
            applyLocationSuccess(fallbackPos);
          },
          (fallbackErr) => {
            console.warn('Geolocation Tier 2 error:', fallbackErr);
            setLocating(false);
            if (fallbackErr.code === 1) {
              const msg = isIOS
                ? (lang === 'ar' 
                    ? 'تم رفض إذن الموقع. لتفعيله: اضغط على (aA) بجانب شريط العنوان > إعدادات موقع الويب > الموقع > السماح.' 
                    : 'Location denied. Tap (aA) > Website Settings > Location > Allow.')
                : (lang === 'ar' ? 'تم رفض إذن الموقع في المتصفح.' : 'Location permission denied.');
              setLocationError(msg);
            } else {
              const msg = lang === 'ar'
                ? 'تعذر التقاط إشارة GPS بدقة حالياً. يمكنك كتابة الحي أو العنوان في الخانة أدناه بسهولة.'
                : 'Could not acquire GPS signal. You can type your district or address below.';
              setLocationError(msg);
            }
            setShowLocationHelp(true);
          },
          {
            enableHighAccuracy: false,
            timeout: 15000,
            maximumAge: 300000 // 5 minutes cache
          }
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 60000 // 1 minute cache
      }
    );
  };

  const onInvalidSubmit = (formErrors: Record<string, any>) => {
    setHasAttemptedSubmit(true);
    const msgs: string[] = [];
    if (formErrors.serviceType?.message) msgs.push(String(formErrors.serviceType.message));
    if (formErrors.description?.message) msgs.push(String(formErrors.description.message));
    if (!coords && locationName.trim().length < 3) {
      const locMsg = lang === 'ar'
        ? 'يرجى تحديد موقع السيارة عبر GPS أو قائمة الأحياء أو كتابة اسم الحي والعنوان.'
        : 'Please set your vehicle location via GPS, district picker, or address.';
      setLocationFieldError(locMsg);
      msgs.push(locMsg);
    } else {
      setLocationFieldError(null);
    }
    if (formErrors.customerName?.message) msgs.push(String(formErrors.customerName.message));
    if (formErrors.phone?.message) msgs.push(String(formErrors.phone.message));
    setValidationSummary(msgs);
    window.setTimeout(() => {
      validationSummaryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const onSubmit = async (data: BookingFormData) => {
    if (isLoading || isSubmitted || bookingCompletedLock) return;
    setHasAttemptedSubmit(true);
    setValidationSummary([]);
    setLocationFieldError(null);

    if (!customer || customer.phoneVerified === false) {
      setBookingError(
        lang === 'ar'
          ? 'يرجى تسجيل الدخول وتوثيق حسابك برقم الجوال أولاً قبل حجز الموعد.'
          : 'Please sign in and verify your mobile account first before booking.'
      );
      openAuthModal('register');
      return;
    }

    if (!savedCars.length) {
      setBookingError(
        lang === 'ar'
          ? 'يرجى إضافة سيارتك في حسابك أولاً ثم اختيارها لإتمام حجز الموعد.'
          : 'Please add your vehicle to your account first before booking.'
      );
      return;
    }

    const chosenCar = savedCars.find(c => c.id === selectedCarId) || savedCars[0];
    if (!chosenCar) {
      setBookingError(
        lang === 'ar'
          ? 'يرجى اختيار سيارتك المسجلة أولاً.'
          : 'Please select one of your registered vehicles first.'
      );
      return;
    }

    if (!coords && locationName.trim().length < 3) {
      const locMsg = lang === 'ar'
        ? 'يرجى تحديد موقع السيارة عبر GPS أو الخريطة أو كتابة اسم الحي والعنوان.'
        : 'Please set your vehicle location via GPS, map, or address.';
      setLocationFieldError(locMsg);
      setValidationSummary([locMsg]);
      window.setTimeout(() => {
        validationSummaryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 50);
      return;
    }

    const rawPhone = customer.phone || data.phone || '';
    const cleanPhone = unifySaudiPhone(normalizeCredentialsInput(rawPhone)) || normalizeCredentialsInput(rawPhone);

    // Validate phone number
    if (!cleanPhone || cleanPhone.length < 8) {
      const phoneMsg = lang === 'ar'
        ? 'يرجى إدخال رقم جوال صحيح للتواصل وتأكيد موعد استلام السيارة.'
        : 'Please enter a valid mobile number.';
      setBookingError(phoneMsg);
      setValidationSummary([phoneMsg]);
      return;
    }

    setIsLoading(true);
    setBookingError(null);

    const serviceLabels: Record<string, string> = {
      'home-service': t.booking.services.doorToDoor,
      'mechanic': t.booking.services.mechanic,
      'electric': t.booking.services.electric,
      'programming': t.booking.services.programming,
      'bodywork': t.booking.services.bodywork,
      'maintenance': t.booking.services.maintenance,
      'ac': t.booking.services.ac,
      'brakes': t.booking.services.brakes,
      'inspection': t.booking.services.inspection,
      'tires': t.booking.services.tires,
      'battery': t.booking.services.battery,
      'detailing': t.booking.services.detailing,
      'other': t.booking.services.other
    };

    const serviceTitle = serviceLabels[data.serviceType] || data.serviceType || 'صيانة متنقلة';
    const uniqueBookingId = `DRF-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

    try {
      // 1. Write strictly to Firebase Firestore first
      const resolvedCustomerId = customer.id || customer.googleUid || cleanPhone;
      const resolvedCustomerName = data.customerName?.trim() || customer.name || 'عميل كريم';
      const resolvedCustomerEmail = customer.email || '';
      const resolvedGoogleUid = customer.googleUid || '';
      const normalizedMake = cleanCarMake(chosenCar.make || data.carMake, chosenCar.model || data.carModel);
      const normalizedYear = cleanCarYear(chosenCar.year || data.carYear, chosenCar.model || data.carModel) || (chosenCar.year || data.carYear || '').toString().trim() || new Date().getFullYear().toString();
      const normalizedPlate = (chosenCar.plateNumber || (data as any).plateNumber || '').trim();
      const normalizedModel = cleanCarModel(normalizedMake, (chosenCar.model || data.carModel || '').trim(), normalizedYear);

      const bookingDocData = {
        bookingId: uniqueBookingId,
        customerId: resolvedCustomerId,
        customerEmail: resolvedCustomerEmail,
        customerGoogleUid: resolvedGoogleUid,
        customerPhone: cleanPhone,
        customerName: resolvedCustomerName,
        carMake: normalizedMake,
        carModel: normalizedModel || (chosenCar.model || '').trim(),
        carYear: normalizedYear,
        plateNumber: normalizedPlate,
        serviceType: serviceTitle,
        notes: data.description.trim(),
        location: locationName || 'جدة',
        coordinates: coords || null,
        status: 'new',
        cost: 0,
        source: 'website',
        createdAt: serverTimestamp(),
        serviceDate: selectedServiceDate,
        serviceTimeSlot: selectedTimeSlot,
        isImmediate: isImmediateBooking
      };

      // Prevent duplicate rapid bookings within 45 seconds for same phone & car without unauthenticated Firestore queries
      const nowMs = Date.now();
      const submissionKey = `drfix_booking_${cleanPhone}_${(bookingDocData.carModel || '').trim().toLowerCase()}`;
      try {
        const lastSubmitted = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(submissionKey) : null;
        if (lastSubmitted && (nowMs - Number(lastSubmitted)) < 45000) {
          console.warn('[Website Booking]: Duplicate booking prevented within 45s cooldown.');
          setIsLoading(false);
          setIsSubmitted(true);
          return;
        }
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem(submissionKey, String(nowMs));
        }
      } catch (cdErr) {
        console.warn('[Website Booking Cooldown Check]:', cdErr);
      }

      await addDoc(collection(db, 'maintenance'), bookingDocData);

      setConfirmedBookingId(uniqueBookingId);

      // 2. Trigger Server-side Telegram Notification & Activepieces Webhook (strictly once per bookingId after Firestore save)
      let serverNotified = false;
      if (!notifiedBookingIdsRef.current.has(uniqueBookingId)) {
        notifiedBookingIdsRef.current.add(uniqueBookingId);
        try {
          const notifyController = new AbortController();
          const notifyTimeout = setTimeout(() => notifyController.abort(), 3500);
          const notifyRes = await fetch('/api/notify-booking', {
            method: 'POST',
            keepalive: true,
            signal: notifyController.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              bookingId: uniqueBookingId,
              customerPhone: cleanPhone,
              customerName: resolvedCustomerName,
              carMake: bookingDocData.carMake,
              carModelShort: bookingDocData.carModel,
              carYear: bookingDocData.carYear,
              carModel: `${bookingDocData.carMake} ${bookingDocData.carModel} (${bookingDocData.carYear})`,
              serviceType: serviceTitle,
              notes: data.description.trim(),
              location: locationName || 'جدة',
              coordinates: coords,
              serviceDate: selectedServiceDate,
              serviceTimeSlot: selectedTimeSlot,
              isImmediate: isImmediateBooking,
              status: bookingDocData.status,
              requestDate: new Date().toISOString()
            })
          });
          clearTimeout(notifyTimeout);
          if (notifyRes.ok) {
            const resJson = await notifyRes.json();
            if (resJson && resJson.ok && resJson.result && resJson.result.ok) {
              serverNotified = true;
            }
          }
        } catch (notifyErr) {
          console.warn('API notification error (will fallback to direct if configured):', notifyErr);
        }
      }

      // Fallback Direct Telegram only if server-side notification was not delivered
      if (!serverNotified) {
        let intPhone = cleanPhone.replace(/\D/g, '');
        if (intPhone.startsWith('00966')) {
          intPhone = intPhone.slice(2);
        } else if (intPhone.startsWith('05')) {
          intPhone = '966' + intPhone.slice(1);
        } else if (intPhone.startsWith('5') && intPhone.length === 9) {
          intPhone = '966' + intPhone;
        } else if (intPhone.startsWith('0') && !intPhone.startsWith('966')) {
          intPhone = '966' + intPhone.replace(/^0+/, '');
        } else if (!intPhone.startsWith('966') && intPhone.length === 9) {
          intPhone = '966' + intPhone;
        }
        const waLink = `https://wa.me/${intPhone}`;
        const mapsUrl = coords 
          ? `https://www.google.com/maps?q=${coords.latitude},${coords.longitude}`
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((locationName || 'جدة') + ' جدة')}`;

        const safeBkId = escapeTelegramHtml(uniqueBookingId);
        const safePhone = escapeTelegramHtml(cleanPhone);
        const safeCar = escapeTelegramHtml(`${bookingDocData.carMake} ${bookingDocData.carModel} (${bookingDocData.carYear})`);
        const safeService = escapeTelegramHtml(serviceTitle);
        const safeLoc = escapeTelegramHtml(locationName || 'جدة');
        const safeDesc = data.description ? escapeTelegramHtml(data.description) : 'بدون تفاصيل إضافية';
        const safeTime = escapeTelegramHtml(new Date().toLocaleTimeString('ar-SA'));
        const safeSlot = isImmediateBooking ? '⚡ خدمة فورية عاجلة' : escapeTelegramHtml(selectedTimeSlot ? `${selectedServiceDate} (${selectedTimeSlot})` : selectedServiceDate);

        const tgText = `🔔 <b>حجز جديد مؤكد في DR.FIX!</b> 🚗⚡\n` +
          `━━━━━━━━━━━━━━━━━━\n` +
          `🔖 <b>رقم الحجز:</b> <code>${safeBkId}</code>\n` +
          `👤 <b>العميل:</b> <code>${safePhone}</code>\n` +
          `🚘 <b>السيارة:</b> ${safeCar}\n` +
          `🔧 <b>الخدمة:</b> ${safeService}\n` +
          `📅 <b>الموعد المطلوب:</b> ${safeSlot}\n` +
          `📍 <b>الموقع:</b> ${safeLoc}\n` +
          `📝 <b>الوصف:</b> ${safeDesc}\n` +
          `⏰ <b>وقت التسجيل:</b> ${safeTime}\n` +
          `━━━━━━━━━━━━━━━━━━`;

        const rawOrigin = typeof window !== 'undefined' ? window.location.origin : '';
        const baseUrl = (!rawOrigin || rawOrigin.includes('localhost') || rawOrigin.includes('127.0.0.1') || rawOrigin.includes('run.app'))
          ? 'https://www.drfix.repair'
          : rawOrigin;

        const inline_keyboard = [
          [
            { text: '📍 موقع العميل', url: mapsUrl },
            { text: '💬 فتح واتساب العميل الآن', url: waLink }
          ],
          [
            { text: '✅ قبول الطلب', url: `${baseUrl}/api/status-redirect?id=${encodeURIComponent(uniqueBookingId)}&status=accepted` },
            { text: '❌ رفض الطلب', url: `${baseUrl}/api/status-redirect?id=${encodeURIComponent(uniqueBookingId)}&status=cancelled` }
          ],
          [
            { text: '🚗 الفني بالطريق', url: `${baseUrl}/api/status-redirect?id=${encodeURIComponent(uniqueBookingId)}&status=on_the_way` },
            { text: '🏁 تم الإنجاز', url: `${baseUrl}/api/status-redirect?id=${encodeURIComponent(uniqueBookingId)}&status=completed` }
          ]
        ];

        sendTelegramNotification(
          tgText, 
          settings?.telegramBotToken || DEFAULT_TELEGRAM_BOT_TOKEN, 
          settings?.telegramChatId || DEFAULT_TELEGRAM_CHAT_ID,
          { inline_keyboard }
        );
      }

      // Track conversion in Google Analytics 4 (G-63DGX8ECEL) & Google Tag Manager (booking_submit)
      try {
        trackBookingSubmit({
          service_type: serviceTitle
        });

        if (typeof window !== 'undefined' && (window as any).gtag) {
          (window as any).gtag('event', 'generate_lead', {
            event_category: 'Service Booking',
            event_label: serviceTitle,
            booking_id: uniqueBookingId,
            car: `${bookingDocData.carMake} ${bookingDocData.carModel}`,
            service: serviceTitle
          });
        }
      } catch (gtagErr) {
        console.warn('GTM / GA4 event tracking notice:', gtagErr);
      }

      // 3. Complete booking directly inside the customer's account and clear all form fields to prevent duplicate submission
      setIsLoading(false);
      setIsSubmitted(true);
      setBookingCompletedLock(true);
      setHasAttemptedSubmit(false);
      try { sessionStorage.removeItem(BOOKING_DRAFT_KEY); } catch {}
      reset({
        serviceType: '',
        description: '',
        customerName: customer.name || '',
        phone: customer.phone || '',
        carMake: chosenCar.make || '',
        carModel: chosenCar.model || '',
        carYear: chosenCar.year || ''
      });
      setCoords(null);
      setLocationName('');
      setSelectedTimeSlot('');
      setIsImmediateBooking(false);
      setSelectedServiceDate(new Date().toISOString().split('T')[0]);
      setLocationError(null);
      setLocationFieldError(null);
      setValidationSummary([]);
      setShowLocationHelp(false);

    } catch (dbError) {
      console.error('Failed to write booking to Firebase:', dbError);
      setIsLoading(false);
      setBookingError(lang === 'ar' 
        ? 'عذراً، حدث خطأ أثناء حفظ الحجز في قاعدة البيانات. يُرجى التحقق من اتصالك بالإنترنت والمحاولة مجدداً.' 
        : 'An error occurred while saving your booking. Please check your connection and try again.');
    }
  };

  const handleStartNewBooking = () => {
    setIsSubmitted(false);
    setBookingCompletedLock(false);
    setConfirmedBookingId(null);
    setHasAttemptedSubmit(false);
    setValidationSummary([]);
    setLocationFieldError(null);
    setBookingError(null);
    const chosenCar = savedCars.find(c => c.id === selectedCarId) || savedCars[0];
    reset({
      serviceType: '',
      description: '',
      customerName: customer?.name || '',
      phone: customer?.phone || '',
      carMake: chosenCar?.make || '',
      carModel: chosenCar?.model || '',
      carYear: chosenCar?.year || ''
    });
    setCoords(null);
    setLocationName('');
    setSelectedTimeSlot('');
    setIsImmediateBooking(false);
    try { sessionStorage.removeItem(BOOKING_DRAFT_KEY); } catch {}
  };

  return (
    <section id="booking" className="py-8 sm:py-14 md:py-24 pb-32 sm:pb-36 relative overflow-hidden">
      <div className="max-w-4xl mx-auto px-3 xs:px-4 md:px-6 relative z-10">
        <div className="glass-card p-3.5 xs:p-5 sm:p-6 md:p-10 lg:p-12 border-brand-red/20 shadow-2xl relative">
          {/* Back to Home Link */}
          <div className="mb-6 pb-4 border-b border-white/10 flex items-center justify-start">
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white text-xs sm:text-sm font-bold transition-all border border-white/10 cursor-pointer shadow-sm group"
            >
              {lang === 'ar' ? (
                <>
                  <ArrowRight className="w-4 h-4 group-hover:-translate-x-1 transition-transform text-brand-red" />
                  <span>العودة للرئيسية</span>
                </>
              ) : (
                <>
                  <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform text-brand-red" />
                  <span>Back to Home</span>
                </>
              )}
            </Link>
          </div>

          <div className={cn("text-center mb-10 md:mb-12", lang === 'en' && "md:text-left")}>
            <h2 className="text-2xl md:text-3xl font-display font-black mb-4 italic">
              {t.booking.title}{' '}<span className="text-brand-red">{t.booking.titleAccent}</span>
            </h2>
            <p className="text-gray-400">{t.booking.description}</p>
            {onOpenWorkflowGuide && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={onOpenWorkflowGuide}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-brand-red/15 hover:bg-brand-red/25 border border-brand-red/35 text-white text-xs font-bold transition-all cursor-pointer shadow-sm active:scale-98"
                >
                  <span>📖 شرح خطوات طلب وفحص الصيانة للعميل (خطوة بخطوة)</span>
                </button>
              </div>
            )}
          </div>

          {bookingError && (
            <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-center gap-3">
              <span className="text-xl">⚠️</span>
              <p>{bookingError}</p>
            </div>
          )}

          {/* 3-Step Booking Progress Indicator */}
          <div className="mb-6 sm:mb-8 grid grid-cols-3 gap-2 sm:gap-3">
            {[
              {
                num: 1,
                title: lang === 'ar' ? 'توثيق الحساب' : 'Verify Account',
                done: isAccountVerified,
                active: !isAccountVerified
              },
              {
                num: 2,
                title: lang === 'ar' ? 'إضافة سيارتك' : 'Add Vehicle',
                done: isAccountVerified && savedCars.length > 0,
                active: isAccountVerified && savedCars.length === 0
              },
              {
                num: 3,
                title: lang === 'ar' ? 'حجز الموعد' : 'Book Slot',
                done: false,
                active: isAccountVerified && savedCars.length > 0
              }
            ].map((st) => (
              <div
                key={st.num}
                className={cn(
                  "p-2.5 sm:p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all",
                  st.done
                    ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300"
                    : st.active
                    ? "bg-brand-red/15 border-brand-red/50 text-white shadow-sm shadow-brand-red/15"
                    : "bg-white/[0.02] border-white/10 text-gray-500"
                )}
              >
                <span
                  className={cn(
                    "w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center text-[11px] font-black shrink-0",
                    st.done
                      ? "bg-emerald-500 text-white"
                      : st.active
                      ? "bg-brand-red text-white"
                      : "bg-white/10 text-gray-400"
                  )}
                >
                  {st.done ? '✓' : st.num}
                </span>
                <span className="truncate">{st.title}</span>
              </div>
            ))}
          </div>

          {!isAccountVerified ? (
            <div className="py-6 sm:py-10 px-4 sm:px-8 rounded-2xl bg-white/[0.03] border border-brand-red/30 text-center space-y-5 animate-fadeIn">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-brand-red/15 border border-brand-red/35 flex items-center justify-center text-brand-red shadow-lg shadow-brand-red/15">
                <User className="w-8 h-8" />
              </div>

              <div className="space-y-2 max-w-md mx-auto">
                <span className="inline-block text-[11px] font-black text-brand-red tracking-wide">
                  {lang === 'ar' ? 'الخطوة 1 من 3' : 'Step 1 of 3'}
                </span>
                <h3 className="text-xl sm:text-2xl font-display font-black text-white">
                  {lang === 'ar'
                    ? 'وثّق حسابك أولاً لتتمكن من الحجز'
                    : 'Verify Your Account First to Book'}
                </h3>
                <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">
                  {lang === 'ar'
                    ? 'أنشئ حسابك ووثّق رقم جوالك لمرة واحدة فقط (ثم ادخل بكلمة المرور مستقبلاً)، بعدها أضف سيارتك واحجز موعدك مباشرة.'
                    : 'Create and verify your account once with SMS, then sign in with your password anytime to add your vehicle and book appointments.'}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => openAuthModal('register')}
                  className="w-full sm:w-auto px-6 py-3.5 bg-brand-red hover:bg-red-700 text-white font-display font-black rounded-xl red-glow-hover transition-all text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-brand-red/25 active:scale-95"
                >
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>{lang === 'ar' ? 'إنشاء وتوثيق حساب جديد' : 'Create & Verify Account'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="w-full sm:w-auto px-6 py-3.5 bg-white/10 hover:bg-white/15 border border-white/15 text-white font-display font-bold rounded-xl transition-all text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                >
                  <User className="w-4 h-4 shrink-0" />
                  <span>{lang === 'ar' ? 'تسجيل الدخول (لدي حساب)' : 'Sign In (Existing Account)'}</span>
                </button>
              </div>

              <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-center gap-2 text-xs text-gray-400">
                <span>
                  {lang === 'ar' ? 'لديك استفسار فقط قبل الحجز؟' : 'Have a quick question before booking?'}
                </span>
                <a
                  href={`https://wa.me/${(settings?.whatsapp || '966546870807').replace(/\+/g, '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(lang === 'ar' ? 'السلام عليكم، لدي استفسار بخصوص خدمات DR.FIX' : 'Hello, I have an inquiry about DR.FIX services')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackWhatsAppClick('booking_gate_inquiry_whatsapp')}
                  className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-bold transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'تواصل عبر واتساب للاستفسارات فقط' : 'WhatsApp for Inquiries Only'}</span>
                </a>
              </div>
            </div>
          ) : savedCars.length === 0 ? (
            <div className="py-6 sm:py-8 px-4 sm:px-8 rounded-2xl bg-white/[0.03] border border-brand-red/30 space-y-5 animate-fadeIn">
              <div className="text-center space-y-2 max-w-md mx-auto">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-brand-red/15 border border-brand-red/35 flex items-center justify-center text-brand-red">
                  <Car className="w-7 h-7" />
                </div>
                <span className="inline-block text-[11px] font-black text-brand-red tracking-wide">
                  {lang === 'ar' ? 'الخطوة 2 من 3 — حسابك موثّق بنجاح ✓' : 'Step 2 of 3 — Account Verified ✓'}
                </span>
                <h3 className="text-xl sm:text-2xl font-display font-black text-white">
                  {lang === 'ar' ? 'أضف سيارتك أولاً لحجز الموعد' : 'Add Your Vehicle First to Book'}
                </h3>
                <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">
                  {lang === 'ar'
                    ? `مرحباً ${customer?.name}، أضف بيانات سيارتك في حسابك الآن ليتم ربط جميع مواعيدك وتقارير الفحص بها.`
                    : `Welcome ${customer?.name}, add your vehicle details to your account to unlock appointment booking.`}
                </p>
              </div>

              {carFormError && (
                <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-300 text-center font-bold">
                  {carFormError}
                </div>
              )}

              <form onSubmit={handleSaveInlineCar} noValidate className="space-y-4 max-w-2xl mx-auto">
                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-300 block">{t.booking.carMake} *</label>
                    <input
                      type="text"
                      value={newCarMake}
                      onChange={(e) => {
                        setNewCarMake(e.target.value);
                        if (carFieldErrors.make) setCarFieldErrors(prev => ({ ...prev, make: undefined }));
                      }}
                      placeholder={t.booking.carMakePlaceholder}
                      aria-invalid={Boolean(carFieldErrors.make)}
                      className={cn(
                        "w-full min-h-[46px] bg-white/5 border rounded-xl px-4 py-2.5 text-sm text-white focus:border-brand-red focus:outline-none",
                        carFieldErrors.make ? "border-red-500 ring-1 ring-red-500/40" : "border-white/15"
                      )}
                    />
                    {carFieldErrors.make && <p className="text-xs text-red-400 font-bold">{carFieldErrors.make}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-300 block">{t.booking.carModel} *</label>
                    <input
                      type="text"
                      value={newCarModel}
                      onChange={(e) => {
                        setNewCarModel(e.target.value);
                        if (carFieldErrors.model) setCarFieldErrors(prev => ({ ...prev, model: undefined }));
                      }}
                      placeholder={t.booking.carModelPlaceholder}
                      aria-invalid={Boolean(carFieldErrors.model)}
                      className={cn(
                        "w-full min-h-[46px] bg-white/5 border rounded-xl px-4 py-2.5 text-sm text-white focus:border-brand-red focus:outline-none",
                        carFieldErrors.model ? "border-red-500 ring-1 ring-red-500/40" : "border-white/15"
                      )}
                    />
                    {carFieldErrors.model && <p className="text-xs text-red-400 font-bold">{carFieldErrors.model}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-300 block">{t.booking.carYear} *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newCarYear}
                      onChange={(e) => {
                        setNewCarYear(e.target.value);
                        if (carFieldErrors.year) setCarFieldErrors(prev => ({ ...prev, year: undefined }));
                      }}
                      placeholder={t.booking.carYearPlaceholder}
                      aria-invalid={Boolean(carFieldErrors.year)}
                      className={cn(
                        "w-full min-h-[46px] bg-white/5 border rounded-xl px-4 py-2.5 text-sm text-white focus:border-brand-red focus:outline-none",
                        carFieldErrors.year ? "border-red-500 ring-1 ring-red-500/40" : "border-white/15"
                      )}
                    />
                    {carFieldErrors.year && <p className="text-xs text-red-400 font-bold">{carFieldErrors.year}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-300 block">
                      {lang === 'ar' ? 'رقم اللوحة (اختياري)' : 'Plate Number (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={newCarPlate}
                      onChange={(e) => setNewCarPlate(e.target.value)}
                      placeholder={lang === 'ar' ? 'مثال: أ ب ج 1234' : 'e.g. ABC 1234'}
                      className="w-full min-h-[46px] bg-white/5 border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white focus:border-brand-red focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingCar}
                  className="w-full py-4 bg-brand-red hover:bg-red-700 text-white font-display font-black rounded-xl red-glow-hover transition-all text-base flex items-center justify-center gap-2.5 cursor-pointer shadow-lg shadow-brand-red/25 disabled:opacity-50"
                >
                  <Car className="w-5 h-5 shrink-0" />
                  <span>
                    {savingCar
                      ? (lang === 'ar' ? 'جاري حفظ السيارة...' : 'Saving vehicle...')
                      : (lang === 'ar' ? 'حفظ سيارتي والانتقال لحجز الموعد' : 'Save Vehicle & Continue to Booking')}
                  </span>
                </button>
              </form>
            </div>
          ) : (
          <form onSubmit={handleSubmit(onSubmit, onInvalidSubmit)} noValidate className="space-y-6 md:space-y-8 animate-fadeIn">
            {/* Validation Error Summary Banner */}
            {validationSummary.length > 0 && (
              <div
                ref={validationSummaryRef}
                role="alert"
                className="p-4 rounded-2xl bg-red-500/12 border border-red-500/40 text-red-200 space-y-2 text-right animate-fadeIn"
              >
                <div className="flex items-center gap-2 font-bold text-sm text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{lang === 'ar' ? 'يرجى إكمال الحقول المطلوبة التالية قبل تأكيد الحجز:' : 'Please complete the following required fields:'}</span>
                </div>
                <ul className="list-disc list-inside space-y-1 text-xs text-red-200/90 pr-1">
                  {validationSummary.map((msg, idx) => (
                    <li key={idx}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}
            {/* Step 3: Verified Account & Registered Vehicle Selection */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white/[0.04] border border-brand-red/30 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{lang === 'ar' ? `مرحباً ${customer!.name} — حسابك موثّق وجاهز للحجز` : `Welcome ${customer!.name} — verified & ready to book`}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPortalOpen(true)}
                  className="text-xs font-bold text-brand-red hover:text-red-400 transition-colors cursor-pointer"
                >
                  {lang === 'ar' ? 'فتح حسابي وسياراتي' : 'My Account & Cars'}
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-gray-300">
                    {lang === 'ar' ? 'اختر سيارتك المسجلة لهذا الموعد *' : 'Select your registered vehicle *'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowInlineAddCar(v => !v);
                      setCarFormError(null);
                    }}
                    className="text-xs font-bold text-brand-red hover:text-red-400 transition-colors cursor-pointer"
                  >
                    {showInlineAddCar
                      ? (lang === 'ar' ? 'إغلاق إضافة السيارة' : 'Close')
                      : (lang === 'ar' ? '+ إضافة سيارة جديدة' : '+ Add another vehicle')}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {savedCars.map((car) => {
                    const isSelected = selectedCarId === car.id;
                    return (
                      <button
                        key={car.id}
                        type="button"
                        onClick={() => applySavedCarToForm(car)}
                        className={cn(
                          "p-3 rounded-xl border text-start transition-all cursor-pointer flex items-center justify-between gap-2",
                          isSelected
                            ? "bg-brand-red/20 border-brand-red text-white shadow-md shadow-brand-red/15"
                            : "bg-black/50 border-white/15 hover:border-white/35 text-gray-300"
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Car className={cn("w-4 h-4 shrink-0", isSelected ? "text-brand-red" : "text-gray-400")} />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-white truncate">
                              {car.make} {car.model} ({car.year})
                            </p>
                            {car.plateNumber && (
                              <p className="text-[11px] text-gray-400 truncate">{car.plateNumber}</p>
                            )}
                          </div>
                        </div>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Hidden registered inputs synced to chosen vehicle */}
                <input type="hidden" {...register('carMake')} />
                <input type="hidden" {...register('carModel')} />
                <input type="hidden" {...register('carYear')} />
              </div>

              {showInlineAddCar && (
                <div className="p-3.5 rounded-xl bg-black/60 border border-white/15 space-y-3">
                  <p className="text-xs font-bold text-white">
                    {lang === 'ar' ? 'إضافة سيارة جديدة إلى حسابك' : 'Add a new vehicle to your account'}
                  </p>
                  {carFormError && (
                    <p className="text-xs text-red-400 font-bold">{carFormError}</p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <input
                        type="text"
                        value={newCarMake}
                        onChange={(e) => setNewCarMake(e.target.value)}
                        placeholder={t.booking.carMakePlaceholder}
                        className={cn(
                          "w-full min-h-[42px] bg-white/5 border rounded-xl px-3 py-2 text-xs text-white focus:border-brand-red focus:outline-none",
                          carFieldErrors.make ? "border-red-500 ring-1 ring-red-500/40" : "border-white/15"
                        )}
                      />
                      {carFieldErrors.make && <p className="text-[11px] text-red-400 font-bold mt-1">{carFieldErrors.make}</p>}
                    </div>
                    <div>
                      <input
                        type="text"
                        value={newCarModel}
                        onChange={(e) => setNewCarModel(e.target.value)}
                        placeholder={t.booking.carModelPlaceholder}
                        className={cn(
                          "w-full min-h-[42px] bg-white/5 border rounded-xl px-3 py-2 text-xs text-white focus:border-brand-red focus:outline-none",
                          carFieldErrors.model ? "border-red-500 ring-1 ring-red-500/40" : "border-white/15"
                        )}
                      />
                      {carFieldErrors.model && <p className="text-[11px] text-red-400 font-bold mt-1">{carFieldErrors.model}</p>}
                    </div>
                    <div>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={newCarYear}
                        onChange={(e) => setNewCarYear(e.target.value)}
                        placeholder={`${t.booking.carYearPlaceholder} (${MIN_CAR_YEAR}–${getMaxCarYear()})`}
                        className={cn(
                          "w-full min-h-[42px] bg-white/5 border rounded-xl px-3 py-2 text-xs text-white focus:border-brand-red focus:outline-none",
                          carFieldErrors.year ? "border-red-500 ring-1 ring-red-500/40" : "border-white/15"
                        )}
                      />
                      {carFieldErrors.year && <p className="text-[11px] text-red-400 font-bold mt-1">{carFieldErrors.year}</p>}
                    </div>
                    <div>
                      <input
                        type="text"
                        value={newCarPlate}
                        onChange={(e) => setNewCarPlate(e.target.value)}
                        placeholder={lang === 'ar' ? 'رقم اللوحة (اختياري)' : 'Plate (Optional)'}
                        className="w-full min-h-[42px] bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:border-brand-red focus:outline-none"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={savingCar}
                    onClick={handleSaveInlineCar}
                    className="px-4 py-2 rounded-xl bg-brand-red hover:bg-red-700 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                  >
                    {savingCar
                      ? (lang === 'ar' ? 'جاري الحفظ...' : 'Saving...')
                      : (lang === 'ar' ? 'حفظ السيارة واختيارها' : 'Save & Select Vehicle')}
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-xs md:text-sm font-display font-bold text-gray-400 uppercase tracking-wider">{t.booking.serviceType} *</label>
              <select 
                {...register('serviceType', {
                  required: lang === 'ar' ? 'يرجى اختيار نوع الخدمة المطلوبة.' : 'Please select a service type.'
                })}
                aria-invalid={Boolean(errors.serviceType)}
                className={cn(
                  "w-full min-h-[48px] bg-white/5 border rounded-xl px-3.5 sm:px-4 py-3 focus:border-brand-red focus:outline-none transition-all appearance-none text-sm md:text-base text-white",
                  errors.serviceType ? "border-red-500 ring-1 ring-red-500/40" : "border-white/10"
                )}
              >
                <option value="" className="bg-brand-black">{t.booking.selectService}</option>
                {selectedService && !['home-service', 'mechanic', 'electric', 'programming', 'bodywork', 'maintenance', 'ac', 'brakes', 'inspection', 'tires', 'battery', 'detailing', 'other'].includes(normalizeServiceType(selectedService)) && (
                  <option value={normalizeServiceType(selectedService)} className="bg-brand-black text-brand-red font-bold">⭐ {selectedService}</option>
                )}
                <option value="home-service" className="bg-brand-black">{t.booking.services.doorToDoor}</option>
                <option value="mechanic" className="bg-brand-black">{t.booking.services.mechanic}</option>
                <option value="electric" className="bg-brand-black">{t.booking.services.electric}</option>
                <option value="programming" className="bg-brand-black">{t.booking.services.programming}</option>
                <option value="bodywork" className="bg-brand-black">{t.booking.services.bodywork}</option>
                <option value="maintenance" className="bg-brand-black">{t.booking.services.maintenance}</option>
                <option value="ac" className="bg-brand-black">{t.booking.services.ac}</option>
                <option value="brakes" className="bg-brand-black">{t.booking.services.brakes}</option>
                <option value="inspection" className="bg-brand-black">{t.booking.services.inspection}</option>
                <option value="tires" className="bg-brand-black">{t.booking.services.tires}</option>
                <option value="battery" className="bg-brand-black">{t.booking.services.battery}</option>
                <option value="detailing" className="bg-brand-black">{t.booking.services.detailing}</option>
                <option value="other" className="bg-brand-black">{t.booking.services.other}</option>
              </select>
              {errors.serviceType && (
                <p className="text-xs text-red-400 font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{String(errors.serviceType.message)}</span>
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-xs md:text-sm font-display font-bold text-gray-400 uppercase tracking-wider">{t.booking.problemDesc} *</label>
              <textarea 
                {...register('description', {
                  required: lang === 'ar' ? 'يرجى كتابة وصف مختصر للمشكلة أو الصيانة المطلوبة.' : 'Please describe the issue or service needed.',
                  minLength: {
                    value: 5,
                    message: lang === 'ar' ? 'يرجى كتابة وصف أوضح (5 أحرف على الأقل).' : 'Please enter at least 5 characters.'
                  }
                })}
                rows={3}
                aria-invalid={Boolean(errors.description)}
                placeholder={t.booking.problemDescPlaceholder}
                className={cn(
                  "w-full bg-white/5 border rounded-xl px-4 py-3 focus:border-brand-red focus:outline-none transition-all resize-none text-sm md:text-base text-white",
                  errors.description ? "border-red-500 ring-1 ring-red-500/40" : "border-white/10"
                )}
              />
              {errors.description && (
                <p className="text-xs text-red-400 font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{String(errors.description.message)}</span>
                </p>
              )}
            </div>

            {/* Interactive Location Picker with GPS, District selector and Map */}
            <Suspense fallback={<div className="p-4 rounded-2xl bg-white/5 text-xs text-gray-400 text-center">جاري تحميل أداة تحديد الموقع...</div>}>
              <InteractiveLocationPicker
                coords={coords}
                locationName={locationName}
                locating={locating}
                locationError={locationError}
                validationError={locationFieldError}
                onGetLocation={handleGetLocation}
                onSetCoords={(nextCoords) => {
                  setCoords(nextCoords);
                  if (nextCoords) setLocationFieldError(null);
                }}
                onSetLocationName={(val) => {
                  setLocationName(val);
                  if (val.trim().length >= 3) setLocationFieldError(null);
                }}
                onClearLocation={() => {
                  setCoords(null);
                  setLocationName('');
                  setLocationError(null);
                }}
                onLocationNameChange={(val) => {
                  setLocationName(val);
                  if (val.trim().length >= 3) setLocationFieldError(null);
                }}
                onSelectDistrict={(district) => {
                  setCoords({ latitude: district.lat, longitude: district.lng });
                  setLocationName(lang === 'ar' ? `جدة - ${district.nameAr}` : `Jeddah - ${district.nameEn}`);
                  setLocationError(null);
                  setLocationFieldError(null);
                }}
                lang={lang}
              />
            </Suspense>

            {/* Booking Date & Time Slots with Available Slots indicator */}
            <BookingTimeSlotPicker
              selectedDate={selectedServiceDate}
              selectedTimeSlot={selectedTimeSlot}
              selectedSlot={selectedTimeSlot}
              isImmediate={isImmediateBooking}
              existingBookings={existingBookings}
              onDateChange={(date) => setSelectedServiceDate(date)}
              onSelectDate={(date) => setSelectedServiceDate(date)}
              onTimeSlotChange={(slot) => setSelectedTimeSlot(slot)}
              onSelectSlot={(slot) => setSelectedTimeSlot(slot)}
              onImmediateChange={(immediate) => setIsImmediateBooking(immediate)}
              onToggleImmediate={(immediate) => setIsImmediateBooking(immediate)}
              lang={lang}
            />

            <div className="p-4 rounded-xl bg-brand-red/5 border border-brand-red/20 flex items-start gap-3">
              <Camera className="w-5 h-5 text-brand-red shrink-0 mt-0.5" />
              <p className="text-xs md:text-sm text-gray-400 leading-relaxed">
                <strong className="text-brand-red block mb-1">{t.booking.cameraNoteBold}</strong>
                {t.booking.cameraNoteText}
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5 sm:gap-4 md:gap-6">
              <div className="space-y-2">
                <label className="text-xs md:text-sm font-display font-bold text-gray-400 uppercase tracking-wider">{t.booking.customerName} *</label>
                <input 
                  {...register('customerName', {
                    required: lang === 'ar' ? 'يرجى إدخال اسم العميل.' : 'Please enter your name.'
                  })}
                  defaultValue={customer.name || ''}
                  placeholder={t.booking.customerNamePlaceholder}
                  autoComplete="name"
                  aria-invalid={Boolean(errors.customerName)}
                  className={cn(
                    "w-full min-h-[48px] bg-white/5 border rounded-xl px-3.5 sm:px-4 py-3 focus:border-brand-red focus:outline-none transition-all text-sm md:text-base text-white",
                    errors.customerName ? "border-red-500 ring-1 ring-red-500/40" : "border-white/10"
                  )}
                />
                {errors.customerName && (
                  <p className="text-xs text-red-400 font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{String(errors.customerName.message)}</span>
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <label className="text-xs md:text-sm font-display font-bold text-gray-400 uppercase tracking-wider flex items-center justify-between">
                  <span>{t.booking.phone} *</span>
                  <span className="text-[10px] text-emerald-400 font-bold normal-case">
                    {lang === 'ar' ? 'موثّق بحسابك' : 'Verified'}
                  </span>
                </label>
                <input 
                  {...register('phone', {
                    required: lang === 'ar' ? 'رقم الجوال مطلوب لتأكيد الموعد.' : 'Mobile number is required.'
                  })}
                  type="tel"
                  readOnly
                  defaultValue={customer.phone || ''}
                  placeholder={t.booking.phonePlaceholder}
                  autoComplete="tel"
                  dir="ltr"
                  aria-invalid={Boolean(errors.phone)}
                  className="w-full min-h-[48px] bg-white/[0.03] border border-emerald-500/30 rounded-xl px-3.5 sm:px-4 py-3 text-sm md:text-base text-gray-200 font-mono cursor-not-allowed"
                />
                {errors.phone && (
                  <p className="text-xs text-red-400 font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{String(errors.phone.message)}</span>
                  </p>
                )}
              </div>
            </div>

            {bookingCompletedLock && !isSubmitted ? (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs sm:text-sm text-emerald-200 font-bold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? `تم إرسال حجزك بنجاح${confirmedBookingId ? ` (${confirmedBookingId})` : ''}. لمنع تكرار الطلب، اضغط «بدء حجز جديد» إذا رغبت بحجز موعد آخر.`
                      : `Your booking was submitted${confirmedBookingId ? ` (${confirmedBookingId})` : ''}. Click "Start New Booking" to submit another request.`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleStartNewBooking}
                  className="px-5 py-2.5 rounded-xl bg-brand-red hover:bg-red-700 text-white font-bold text-xs sm:text-sm shrink-0 cursor-pointer"
                >
                  {t.booking.startNewBooking}
                </button>
              </div>
            ) : (
              <button 
                type="submit"
                disabled={isLoading || isSubmitted || bookingCompletedLock}
                className="w-full py-4 bg-brand-red text-white font-display font-black rounded-xl red-glow-hover transition-all text-lg md:text-xl flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (lang === 'ar' ? 'جارٍ تسجيل الحجز...' : 'Processing...') : t.booking.confirm}
                <CheckCircle2 className="w-5 h-5 md:w-6 md:h-6" />
              </button>
            )}
          </form>
          )}

          <AnimatePresence>
            {isLoading && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-brand-black/95 flex flex-col items-center justify-center text-center p-8 z-50 rounded-2xl"
              >
                <motion.div 
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  className="w-24 h-24 text-brand-red mb-6"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <circle cx="12" cy="12" r="3" />
                    <line x1="12" y1="2" x2="12" y2="22" />
                    <line x1="2" y1="12" x2="22" y2="12" />
                    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                    <line x1="4.93" y1="19.07" x2="19.07" y2="4.93" />
                  </svg>
                </motion.div>
                <h3 className="text-2xl font-black italic">{t.booking.processing}</h3>
                <p className="text-gray-400 mt-2">{t.booking.wait}</p>
                <p className="text-xs text-brand-red mt-4 font-bold">{lang === 'ar' ? 'جاري تأكيد حجزك وإرسال الإشعار للفني المختص...' : 'Confirming your booking and dispatching...'}</p>
              </motion.div>
            )}

            {isSubmitted && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="absolute inset-0 bg-brand-black/95 flex flex-col items-center justify-center text-center p-8 z-50 rounded-2xl"
              >
                <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center mb-6 shadow-[0_0_30px_rgba(34,197,94,0.4)]">
                  <CheckCircle2 className="w-12 h-12 text-white" />
                </div>
                <h3 className="text-3xl font-black mb-2 italic">{t.booking.successTitle}</h3>
                {confirmedBookingId && (
                  <div className="my-3 px-4 py-2 bg-brand-red/10 border border-brand-red/30 rounded-xl font-mono text-brand-red font-bold text-lg">
                    {lang === 'ar' ? `رقم الحجز: ${confirmedBookingId}` : `Booking ID: ${confirmedBookingId}`}
                  </div>
                )}
                <p className="text-gray-300 text-base max-w-md">{t.booking.successDesc}</p>
                <p className="text-xs text-gray-400 mt-3">
                  {lang === 'ar'
                    ? 'يمكنك الآن متابعة حالة حجزك والتقرير المصور من داخل حسابك الشخصي مباشرة.'
                    : 'You can now track your booking status and visual inspection reports directly inside your account.'}
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSubmitted(false);
                      setIsPortalOpen(true);
                    }}
                    className="px-6 py-3.5 bg-brand-red hover:bg-red-700 text-white rounded-xl font-bold text-sm flex items-center gap-2 shadow-lg shadow-brand-red/25 cursor-pointer transition-all active:scale-95"
                  >
                    <User className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'متابعة طلبي من حسابي' : 'Track Order in My Account'}</span>
                  </button>
                  <Link
                    to="/"
                    onClick={() => setIsSubmitted(false)}
                    className="px-4 py-3.5 bg-white/10 hover:bg-white/20 rounded-xl text-white font-bold text-xs sm:text-sm transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>{lang === 'ar' ? 'العودة للرئيسية' : 'Back to Home'}</span>
                  </Link>
                  <button 
                    type="button"
                    onClick={handleStartNewBooking}
                    className="px-4 py-3.5 bg-white/5 hover:bg-white/10 rounded-xl text-gray-300 hover:text-white font-bold text-xs sm:text-sm transition-all cursor-pointer"
                  >
                    {t.booking.startNewBooking}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
};

interface GalleryItem {
  id: string;
  imageUrl: string;
  title: string;
  titleEn?: string;
  category: string;
  categoryEn?: string;
  createdAt: Timestamp;
}

interface ServiceItem {
  id: string;
  title: string;
  titleEn?: string;
  description: string;
  descriptionEn?: string;
  icon: string;
  price?: string;
  order?: number;
}

const FAQItem: React.FC<{ question: string; answer: string; isOpen: boolean; onToggle: () => void }> = ({ question, answer, isOpen, onToggle }) => {
  const { lang } = useLanguage();
  return (
    <div className="border-b border-white/5">
      <button 
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className={cn("w-full py-6 flex justify-between items-center hover:text-brand-red transition-colors cursor-pointer", lang === 'ar' ? "text-right" : "text-left")}
      >
        <span className="text-base font-bold">{question}</span>
        <ChevronDown className={cn("w-5 h-5 transition-transform shrink-0", isOpen && "rotate-180")} />
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <p className="pb-6 text-gray-400 leading-relaxed">{answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const FAQ = () => {
  const { t, lang } = useLanguage();
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const items = [
    { q: t.faq.q1, a: t.faq.a1 },
    { q: t.faq.q2, a: t.faq.a2 },
    { q: t.faq.q3, a: t.faq.a3 }
  ];

  return (
    <section id="faq" className="py-10 sm:py-16 md:py-24 bg-brand-black">
      <div className="max-w-3xl mx-auto px-4 md:px-6">
        <div className={cn("text-center mb-16", lang === 'en' && "md:text-left")}>
          <h2 className="text-2xl md:text-4xl font-display font-black mb-4 italic uppercase">
            {t.faq.title}{' '}<span className="text-brand-red">{t.faq.titleAccent}</span>
          </h2>
          <div className={cn("w-20 md:w-24 h-1.5 bg-brand-red mx-auto rounded-full", lang === 'en' && "md:mr-0 md:ml-auto")} />
        </div>

        <div className="space-y-2">
          {items.map((item, idx) => (
            <FAQItem
              key={idx}
              question={item.q}
              answer={item.a}
              isOpen={openIndex === idx}
              onToggle={() => setOpenIndex(prev => (prev === idx ? null : idx))}
            />
          ))}
        </div>
      </div>
    </section>
  );
};

const NotFoundPage = () => {
  const { t, lang } = useLanguage();
  return (
    <section className="min-h-[65vh] flex items-center justify-center px-4 py-16 bg-brand-black">
      <div className="max-w-lg w-full glass-card p-8 sm:p-10 border-brand-red/25 text-center space-y-5 shadow-2xl">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-brand-red/15 border border-brand-red/35 text-brand-red text-xs font-black tracking-wider">
          <span>{t.notFound.badge}</span>
        </div>
        <div className="text-6xl sm:text-7xl font-display font-black italic text-white/95 tracking-tight">
          404
        </div>
        <h1 className="text-2xl sm:text-3xl font-display font-black text-white">
          {t.notFound.title}
        </h1>
        <p className="text-sm text-gray-300 leading-relaxed">
          {t.notFound.description}
        </p>
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/"
            className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-sm transition-all flex items-center justify-center gap-2"
          >
            {lang === 'ar' ? <ArrowRight className="w-4 h-4 text-brand-red" /> : <ArrowLeft className="w-4 h-4 text-brand-red" />}
            <span>{t.notFound.backHome}</span>
          </Link>
          <Link
            to="/booking"
            className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-brand-red hover:bg-red-700 text-white font-display font-black text-sm shadow-lg shadow-brand-red/25 transition-all flex items-center justify-center gap-2"
          >
            <Car className="w-4 h-4" />
            <span>{t.notFound.bookNow}</span>
          </Link>
        </div>
      </div>
    </section>
  );
};

const Footer = React.memo(({ settings }: { settings: AppSettings; isAdmin?: boolean; visitorCount?: number }) => {
  const [legalModalState, setLegalModalState] = useState<{ isOpen: boolean; tab: 'privacy' | 'terms' }>({
    isOpen: false,
    tab: 'privacy'
  });
  const { t, lang } = useLanguage();

  return (
    <footer className="bg-brand-black border-t border-white/5 pt-10 sm:pt-12 pb-36 sm:pb-40 md:pb-14">
      <div className={cn("max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-4 gap-8 md:gap-12", lang === 'ar' ? "text-right" : "text-left")}>
        <div className="col-span-2">
          <div className="flex items-center gap-2 mb-6">
            <div className="w-16 h-16 sm:w-20 sm:h-20 bg-black rounded-2xl p-1.5 flex items-center justify-center border border-white/10 shadow-xl overflow-hidden">
              <img 
                src={getImageWithCacheBust(settings.logoUrl || '/logo-custom.png', settings.imageUpdatedAt)} 
                alt="Logo" 
                className="w-full h-full object-contain" 
                referrerPolicy="no-referrer" 
                loading="eager"
                decoding="async" 
              />
            </div>
          </div>
          <p className="text-gray-500 max-w-sm leading-relaxed">
            {lang === 'ar' ? (settings.footerDescription || t.footer.description) : t.footer.description}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-gray-400">
            <a 
              href={`mailto:${settings.email || 'info@drfix.repair'}`} 
              className="flex items-center gap-1.5 hover:text-brand-red transition-colors font-mono"
              title="راسلنا عبر البريد الإلكتروني"
            >
              <Mail className="w-4 h-4 text-brand-red shrink-0" />
              <span>{settings.email || 'info@drfix.repair'}</span>
            </a>
            <a 
              href={`tel:${settings.phone || '0546870807'}`} 
              className="flex items-center gap-1.5 hover:text-brand-red transition-colors font-mono"
            >
              <Phone className="w-4 h-4 text-brand-red shrink-0" />
              <span>{settings.phone || '0546870807'}</span>
            </a>
          </div>
        </div>
        
        <div>
          <h4 className="font-display font-black mb-6 uppercase tracking-widest text-sm text-brand-red">{t.footer.quickLinks}</h4>
          <ul className="space-y-4 text-gray-500 font-bold">
            <li><Link to="/" className="hover:text-brand-red transition-colors">{t.nav.home}</Link></li>
            {settings.showServices !== false && (
              <li><Link to="/services" className="hover:text-brand-red transition-colors">{t.nav.services}</Link></li>
            )}
            {settings.showPartners === true && (
              <li><Link to="/partners" className="hover:text-brand-red transition-colors">{t.nav.partners || (lang === 'ar' ? 'شركاء النجاح' : 'Success Partners')}</Link></li>
            )}
            {settings.showGallery !== false && (
              <li><Link to="/#gallery" className="hover:text-brand-red transition-colors">{t.nav.gallery}</Link></li>
            )}
            <li><Link to="/booking" className="hover:text-brand-red transition-colors">{t.nav.bookNow}</Link></li>
          </ul>
        </div>

      <div>
        <h4 className="font-display font-black mb-6 uppercase tracking-widest text-sm text-brand-red">{t.footer.followUs}</h4>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 max-w-full">
          {/* Snapchat */}
          {(settings.snapchat || DEFAULT_APP_SETTINGS.snapchat) && (
            <motion.a 
              whileHover={{ y: -2, scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              href={settings.snapchat || DEFAULT_APP_SETTINGS.snapchat} 
              target="_blank" 
              rel="noopener noreferrer"
              className="w-10 h-10 bg-neutral-900/90 rounded-xl p-2 flex items-center justify-center border border-white/10 hover:border-brand-red hover:shadow-[0_0_12px_rgba(227,24,55,0.4)] transition-all shadow-sm group cursor-pointer shrink-0"
              title="Snapchat - سناب شات"
            >
              <img 
                src="/social/snapchat.svg" 
                alt="سناب شات - Snapchat" 
                className="w-5 h-5 object-contain group-hover:scale-110 transition-transform" 
                loading="lazy"
              />
            </motion.a>
          )}

          {/* TikTok */}
          {(settings.tiktok || DEFAULT_APP_SETTINGS.tiktok) && (
            <motion.a 
              whileHover={{ y: -2, scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              href={settings.tiktok || DEFAULT_APP_SETTINGS.tiktok} 
              target="_blank" 
              rel="noopener noreferrer"
              className="w-10 h-10 bg-neutral-900/90 rounded-xl p-2 flex items-center justify-center border border-white/10 hover:border-brand-red hover:shadow-[0_0_12px_rgba(227,24,55,0.4)] transition-all shadow-sm group cursor-pointer shrink-0"
              title="TikTok - تيك توك"
            >
              <img 
                src="/social/tiktok.svg" 
                alt="تيك توك - TikTok" 
                className="w-5 h-5 object-contain group-hover:scale-110 transition-transform" 
                loading="lazy"
              />
            </motion.a>
          )}

          {/* Instagram */}
          {(settings.instagram || DEFAULT_APP_SETTINGS.instagram) && (
            <motion.a 
              whileHover={{ y: -2, scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              href={settings.instagram || DEFAULT_APP_SETTINGS.instagram} 
              target="_blank" 
              rel="noopener noreferrer"
              className="w-10 h-10 bg-neutral-900/90 rounded-xl p-2 flex items-center justify-center border border-white/10 hover:border-brand-red hover:shadow-[0_0_12px_rgba(227,24,55,0.4)] transition-all shadow-sm group cursor-pointer shrink-0"
              title="Instagram - إنستغرام"
            >
              <img 
                src="/social/instagram.svg" 
                alt="إنستغرام - Instagram" 
                className="w-5 h-5 object-contain group-hover:scale-110 transition-transform" 
                loading="lazy"
              />
            </motion.a>
          )}

          {/* WhatsApp (Inquiries Only) */}
          {(settings.whatsapp || DEFAULT_APP_SETTINGS.whatsapp) && (
            <motion.a 
              whileHover={{ y: -2, scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              href={`https://wa.me/${(settings.whatsapp || DEFAULT_APP_SETTINGS.whatsapp || '966546870807').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(lang === 'ar' ? 'السلام عليكم، لدي استفسار بخصوص خدمات DR.FIX' : 'Hello, I have an inquiry about DR.FIX services')}`} 
              target="_blank" 
              rel="noopener noreferrer"
              onClick={() => trackWhatsAppClick('footer_whatsapp')}
              className="w-10 h-10 bg-neutral-900/90 rounded-xl p-2 flex items-center justify-center border border-white/10 hover:border-brand-red hover:shadow-[0_0_12px_rgba(227,24,55,0.4)] transition-all shadow-sm group cursor-pointer shrink-0"
              title={lang === 'ar' ? 'واتساب للاستفسارات فقط' : 'WhatsApp Inquiries Only'}
            >
              <img 
                src="/social/whatsapp.svg" 
                alt={lang === 'ar' ? 'واتساب للاستفسارات' : 'WhatsApp Inquiries'} 
                className="w-5 h-5 object-contain group-hover:scale-110 transition-transform" 
                loading="lazy"
              />
            </motion.a>
          )}
        </div>
        <div className="mt-8 flex justify-start">
          <ScrollToTopButton />
        </div>
      </div>
    </div>
    <div className="max-w-7xl mx-auto px-6 mt-12 pt-8 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-4 text-gray-500 text-xs sm:text-sm font-mono">
      <div className="text-center md:text-start flex flex-col sm:flex-row items-center gap-2">
        <span>
          {lang === 'ar'
            ? (settings.copyrightText || `© ${new Date().getFullYear()} جميع الحقوق محفوظة لدى DR.FIX`)
            : `© ${new Date().getFullYear()} DR. FIX AUTO SERVICES. ${t.footer.rights}`}
        </span>
        <span className="hidden sm:inline text-gray-700">•</span>
        <span className="text-gray-400 font-sans inline-flex items-center gap-1">
          <span>{lang === 'ar' ? 'سجل تجاري:' : 'CR:'}</span>
          <strong className="font-mono text-gray-300 tracking-wider font-bold">{settings.commercialRegister || '7055517838'}</strong>
        </span>
      </div>
      
      {/* Privacy Policy & Terms of Service Links */}
      {((settings.showPrivacyPolicy !== false) || (settings.showTermsOfService !== false)) && (
        <div className="flex items-center gap-4 text-xs font-sans">
          {settings.showPrivacyPolicy !== false && (
            <button
              type="button"
              onClick={() => setLegalModalState({ isOpen: true, tab: 'privacy' })}
              className="text-gray-400 hover:text-brand-red transition-colors underline-offset-4 hover:underline cursor-pointer flex items-center gap-1.5"
              title="سياسة الخصوصية وحماية البيانات الشخصية"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-brand-red" />
              <span>{lang === 'ar' ? 'سياسة الخصوصية (PDPL)' : 'Privacy Policy'}</span>
            </button>
          )}
          {settings.showPrivacyPolicy !== false && settings.showTermsOfService !== false && (
            <span className="text-gray-700">•</span>
          )}
          {settings.showTermsOfService !== false && (
            <button
              type="button"
              onClick={() => setLegalModalState({ isOpen: true, tab: 'terms' })}
              className="text-gray-400 hover:text-brand-red transition-colors underline-offset-4 hover:underline cursor-pointer flex items-center gap-1.5"
              title="شروط وأحكام الخدمة"
            >
              <FileText className="w-3.5 h-3.5 text-brand-red" />
              <span>{lang === 'ar' ? 'شروط الخدمة' : 'Terms of Service'}</span>
            </button>
          )}
        </div>
      )}
    </div>

    {/* Legal Modal (Privacy Policy & Terms of Service) */}
    <LegalModal
      isOpen={legalModalState.isOpen}
      onClose={() => setLegalModalState(prev => ({ ...prev, isOpen: false }))}
      initialTab={legalModalState.tab}
      settings={settings}
    />
  </footer>
  );
});

const ProcessStep = React.memo(({ number, title, description }: { number: string, title: string, description: string }) => (
  <motion.div 
    whileHover={{ scale: 1.05, rotateZ: 1 }}
    className="relative p-8 glass-card border-white/5 hover:border-brand-red/30 transition-all group shadow-xl"
    style={{ transformStyle: 'preserve-3d' }}
  >
    <motion.div 
      initial={{ scale: 0.8 }}
      whileInView={{ scale: 1 }}
      className="absolute -top-6 -right-6 w-12 h-12 bg-brand-red rounded-full flex items-center justify-center text-lg font-display font-black italic shadow-lg z-10"
    >
      {number}
    </motion.div>
    <h3 className="text-lg font-display font-bold mb-3 mt-2">{title}</h3>
    <p className="text-gray-400 text-sm leading-relaxed">{description}</p>
    
    {/* 3D Depth effect */}
    <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity rounded-2xl md:rounded-3xl" />
  </motion.div>
));

const Process = () => {
  const { t, lang } = useLanguage();
  return (
    <section id="process" className="py-10 sm:py-16 md:py-24 bg-brand-black relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 md:px-6 relative z-10">
        <div className={cn("text-center mb-16", lang === 'en' && "md:text-left")}>
          <h2 className="text-2xl md:text-4xl font-display font-black mb-4 italic uppercase">
            {t.process.title}{' '}<span className="text-brand-red">{t.process.titleAccent}</span>
          </h2>
          <p className="text-gray-400 max-w-2xl mx-auto">{t.process.description}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 lg:gap-8" style={{ perspective: '2000px' }}>
          <ProcessStep 
            number="01" 
            title={t.process.step1Title} 
            description={t.process.step1Desc}
          />
          <ProcessStep 
            number="02" 
            title={t.process.step2Title} 
            description={t.process.step2Desc}
          />
          <ProcessStep 
            number="03" 
            title={t.process.step3Title} 
            description={t.process.step3Desc}
          />
          <ProcessStep 
            number="04" 
            title={t.process.step4Title} 
            description={t.process.step4Desc}
          />
        </div>
      </div>
    </section>
  );
};

const Stats = React.memo(() => {
  const { t } = useLanguage();
  return (
    <section className="py-8 sm:py-12 bg-brand-black border-y border-white/5">
      <div className="max-w-7xl mx-auto px-4 md:px-6">
        <div className="grid grid-cols-3 gap-2 sm:gap-6 md:gap-12">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center"
          >
            <div className="text-2xl sm:text-3xl md:text-4xl font-display font-black text-brand-red mb-1 sm:mb-2">+5000</div>
            <div className="text-gray-400 font-bold uppercase tracking-wider text-[11px] sm:text-xs md:text-sm">{t.stats.cars}</div>
          </motion.div>
          
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="text-center"
          >
            <div className="text-2xl sm:text-3xl md:text-4xl font-display font-black text-brand-red mb-1 sm:mb-2">100%</div>
            <div className="text-gray-400 font-bold uppercase tracking-wider text-[11px] sm:text-xs md:text-sm">{t.stats.wash}</div>
          </motion.div>
          
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
            className="text-center"
          >
            <div className="text-2xl sm:text-3xl md:text-4xl font-display font-black text-brand-red mb-1 sm:mb-2">+10</div>
            <div className="text-gray-400 font-bold uppercase tracking-wider text-[11px] sm:text-xs md:text-sm">{t.stats.experience}</div>
          </motion.div>
        </div>
      </div>
    </section>
  );
});


function DynamicStyles({ settings }: { settings: AppSettings }) {
  const primaryColor = settings.primaryColor || '#E31E24';
  const accentColor = settings.accentColor || '#FFFFFF';
  const borderRadius = settings.borderRadius || '12px';
  const fontFamily = settings.fontFamily || 'Inter';
  const secondaryFont = settings.secondaryFont || 'Inter';

  return (
    <style dangerouslySetInnerHTML={{ __html: `
      :root {
        --brand-primary: ${primaryColor};
        --brand-accent: ${accentColor};
        --brand-radius: ${borderRadius};
        --font-primary: '${fontFamily}', sans-serif;
        --font-secondary: '${secondaryFont}', sans-serif;
      }
      
      .bg-brand-red { background-color: var(--brand-primary) !important; }
      .text-brand-red { color: var(--brand-primary) !important; }
      .border-brand-red { border-color: var(--brand-primary) !important; }
      .red-glow { box-shadow: 0 0 20px ${primaryColor}40 !important; }
      .red-glow-hover:hover { box-shadow: 0 0 30px ${primaryColor}60 !important; }
      
      body {
        font-family: var(--font-primary);
      }
      
      .font-display {
        font-family: var(--font-secondary);
      }
      
      .rounded-xl { border-radius: var(--brand-radius) !important; }
      .rounded-2xl { border-radius: calc(var(--brand-radius) * 1.5) !important; }
      .rounded-full { border-radius: 9999px !important; }

      ${settings.buttonStyle === 'brutal' ? `
        .rounded-xl, .rounded-2xl, .rounded-full { border-radius: 0 !important; }
        .bg-brand-red { border: 2px solid black !important; box-shadow: 4px 4px 0px black !important; }
      ` : ''}

      ${settings.buttonStyle === 'soft' ? `
        .rounded-xl { border-radius: 24px !important; }
        .rounded-2xl { border-radius: 32px !important; }
      ` : ''}
    `}} />
  );
};

const MaintenancePage = ({ 
  message, 
  onSecretTrigger 
}: { 
  message?: string; 
  onSecretTrigger?: () => void;
}) => {
  const secretClicks = useRef(0);
  const lastClickTime = useRef(0);

  const handleIconClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - lastClickTime.current > 2500) {
      secretClicks.current = 1;
    } else {
      secretClicks.current += 1;
    }
    lastClickTime.current = now;

    if (secretClicks.current >= 5) {
      secretClicks.current = 0;
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(60);
      }
      onSecretTrigger?.();
    }
  };

  return (
    <div className="w-full flex items-center justify-center p-6 text-center select-none">
      <div className="max-w-md">
        <div 
          onClick={handleIconClick}
          className="w-20 h-20 bg-brand-red/10 rounded-2xl flex items-center justify-center mx-auto mb-8 border border-brand-red/20 cursor-pointer transition-transform active:scale-90 hover:border-brand-red/40 shadow-lg shadow-brand-red/5"
          title="Dr. Fix"
        >
          <ShieldAlert className="w-10 h-10 text-brand-red" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-display font-black mb-4 uppercase italic">الموقع تحت الصيانة</h1>
        <p className="text-gray-400 leading-relaxed text-sm sm:text-base">
          {message || 'نحن نقوم ببعض التحديثات والتحسينات الدورية. سنعود لخدمتكم قريباً!'}
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <div className="w-2.5 h-2.5 rounded-full bg-brand-red animate-bounce" style={{ animationDelay: '0s' }} />
          <div className="w-2.5 h-2.5 rounded-full bg-brand-red animate-bounce" style={{ animationDelay: '0.2s' }} />
          <div className="w-2.5 h-2.5 rounded-full bg-brand-red animate-bounce" style={{ animationDelay: '0.4s' }} />
        </div>
      </div>
    </div>
  );
};


const ContactSection = ({ settings }: { settings: AppSettings }) => {
  const { t, lang } = useLanguage();
  const [name, setName] = useState('');
  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !message.trim()) return;

    // Send Telegram Notification to Admin
    try {
      fetch('/api/notify-visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: name.trim(),
          customerPhone: emailOrPhone.trim() || 'غير محدد',
          serviceType: 'استفسار وتواصل مباشر',
          notes: message.trim(),
          location: 'جدة'
        })
      }).catch(err => console.warn('Inquiry notify error:', err));
    } catch {}

    const text = lang === 'ar'
      ? `*استفسار جديد من موقع Dr. Fix*\n\n*الاسم:* ${name}\n*وسيلة التواصل:* ${emailOrPhone || 'غير محدد'}\n*الرسالة:* ${message}`
      : `*New Inquiry from Dr. Fix Website*\n\n*Name:* ${name}\n*Contact Info:* ${emailOrPhone || 'N/A'}\n*Message:* ${message}`;
    const targetPhone = (settings.whatsapp || '966546870807').replace(/[^0-9]/g, '');
    const url = `https://api.whatsapp.com/send?phone=${targetPhone}&text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');

    setSent(true);
    setName('');
    setEmailOrPhone('');
    setMessage('');
    setTimeout(() => setSent(false), 5000);
  };
  
  return (
    <section id="contact" className="py-10 sm:py-16 md:py-24 relative overflow-hidden">
      <div className="container mx-auto px-6">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-6xl font-display font-black italic mb-6 uppercase tracking-tighter">
              {t.contact.title} <span className="text-brand-red">{t.contact.titleAccent}</span>
            </h2>
            <div className="h-2 w-24 bg-brand-red mx-auto mb-8" />
          </div>

          <div className="grid md:grid-cols-2 gap-12">
            <div className="space-y-8">
              <div className="flex items-start gap-6 group">
                <div className="w-14 h-14 bg-brand-red/10 rounded-2xl flex items-center justify-center group-hover:bg-brand-red transition-colors shrink-0">
                  <Phone className="w-6 h-6 text-brand-red group-hover:text-white transition-colors" />
                </div>
                <div>
                  <h4 className="text-lg font-bold mb-1">{t.contact.phone}</h4>
                  <a href={`tel:${settings.phone || '0546870807'}`} className="text-gray-400 font-mono hover:text-brand-red transition-colors">
                    {settings.phone || '0546870807'}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-6 group">
                <div className="w-14 h-14 bg-brand-red/10 rounded-2xl flex items-center justify-center group-hover:bg-brand-red transition-colors shrink-0">
                  <Mail className="w-6 h-6 text-brand-red group-hover:text-white transition-colors" />
                </div>
                <div>
                  <h4 className="text-lg font-bold mb-1">{t.contact.email}</h4>
                  <a 
                    href={`mailto:${settings.email || 'info@drfix.repair'}`} 
                    className="text-gray-400 font-mono hover:text-brand-red transition-colors inline-block"
                  >
                    {settings.email || 'info@drfix.repair'}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-6 group">
                <div className="w-14 h-14 bg-brand-red/10 rounded-2xl flex items-center justify-center group-hover:bg-brand-red transition-colors shrink-0">
                  <MapPin className="w-6 h-6 text-brand-red group-hover:text-white transition-colors" />
                </div>
                <div>
                  <h4 className="text-lg font-bold mb-1">{t.contact.location}</h4>
                  <p className="text-gray-400">{settings.location || t.contact.locationVal}</p>
                </div>
              </div>

              <div className="flex items-start gap-6 group">
                <div className="w-14 h-14 bg-brand-red/10 rounded-2xl flex items-center justify-center group-hover:bg-brand-red transition-colors shrink-0">
                  <Clock className="w-6 h-6 text-brand-red group-hover:text-white transition-colors" />
                </div>
                <div>
                  <h4 className="text-lg font-bold mb-1">{t.contact.workingHours}</h4>
                  <p className="text-gray-400">{t.contact.workingHoursVal}</p>
                </div>
              </div>
            </div>

            <div className="glass-card p-8 border-white/5 relative">
              <h3 className="text-2xl font-bold mb-6">{t.contact.formTitle}</h3>
              {sent ? (
                <div className="p-6 bg-green-500/10 border border-green-500/20 rounded-xl text-center">
                  <CheckCircle2 className="w-10 h-10 text-green-500 mx-auto mb-2" />
                  <p className="text-white font-bold">{t.contact.successTitle}</p>
                  <p className="text-gray-400 text-xs mt-1">{t.contact.successDesc}</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <input 
                    placeholder={t.contact.namePlaceholder}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 outline-none focus:border-brand-red transition-colors text-white"
                  />
                  <input 
                    placeholder={t.contact.phonePlaceholder}
                    value={emailOrPhone}
                    onChange={(e) => setEmailOrPhone(e.target.value)}
                    className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 outline-none focus:border-brand-red transition-colors text-white"
                  />
                  <textarea 
                    placeholder={t.contact.messagePlaceholder}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={4}
                    required
                    className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 outline-none focus:border-brand-red transition-colors text-white resize-none"
                  />
                  <button 
                    type="submit"
                    className="w-full py-4 bg-brand-red rounded-xl font-bold italic uppercase tracking-widest hover:bg-red-700 transition-all text-white shadow-lg shadow-brand-red/20 cursor-pointer"
                  >
                    {t.contact.sendButton}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

const ScrollToTopButton = () => {
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  return (
    <motion.button
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.9 }}
      onClick={scrollToTop}
      className="w-10 h-10 bg-brand-red rounded-full flex items-center justify-center shadow-2xl text-white red-glow"
      title="العودة للأعلى"
    >
      <ArrowUp className="w-6 h-6" />
    </motion.button>
  );
};

function MainContent() {
  const [selectedService, setSelectedService] = useState<string>('');
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(() => {
    try {
      const sessionVal = sessionStorage.getItem('drfix_admin_logged_in');
      const localVal = localStorage.getItem('drfix_admin_logged_in');
      return sessionVal === 'true' || localVal === 'true';
    } catch {
      return false;
    }
  });
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const cached = localStorage.getItem('drfix_app_settings');
      if (cached) {
        return { ...DEFAULT_APP_SETTINGS, ...JSON.parse(cached) };
      }
    } catch (e) {
      console.error('Error loading cached settings:', e);
    }
    return DEFAULT_APP_SETTINGS;
  });
  const navigate = useNavigate();
  const location = useLocation();
  const { lang, t } = useLanguage();

  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);

  useEffect(() => {
    initAudioUnlocker();

    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowInstallPrompt(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      setShowInstallPrompt(false);
    }
  };

  const [visitorCount, setVisitorCount] = useState<number>(() => {
    try {
      const cached = localStorage.getItem('drfix_cached_visitors');
      if (cached) return Number(cached);
    } catch {}
    return 1250;
  });

  useEffect(() => {
    // Load settings & visitor count with 5-minute TTL cache (avoids burning Firestore daily read units)
    let cancelled = false;
    try {
      const cachedAt = Number(localStorage.getItem('drfix_app_settings_ts') || '0');
      const hasCached = Boolean(localStorage.getItem('drfix_app_settings'));
      if (hasCached && Date.now() - cachedAt < 5 * 60 * 1000) return;
    } catch {}

    const statsRef = doc(db, 'stats', 'global');
    getDoc(statsRef)
      .then((docSnap) => {
        if (cancelled) return;
        if (docSnap.exists()) {
          const raw = docSnap.data();
          if (typeof raw.visitorCount === 'number') {
            setVisitorCount(raw.visitorCount);
            try { localStorage.setItem('drfix_cached_visitors', String(raw.visitorCount)); } catch {}
          }
          const data = raw as AppSettings;
          const merged = { ...DEFAULT_APP_SETTINGS, ...data };
          setSettings(merged);
          try {
            localStorage.setItem('drfix_app_settings', JSON.stringify(merged));
            localStorage.setItem('drfix_app_settings_ts', String(Date.now()));
          } catch {
            try {
              const trimmed: Partial<AppSettings> = {
                siteName: data.siteName || DEFAULT_APP_SETTINGS.siteName,
                heroTitle: data.heroTitle || DEFAULT_APP_SETTINGS.heroTitle,
                heroSubtitle: data.heroSubtitle || DEFAULT_APP_SETTINGS.heroSubtitle,
                heroBadge: data.heroBadge,
                heroButtonText: data.heroButtonText || DEFAULT_APP_SETTINGS.heroButtonText,
                logoUrl: data.logoUrl || DEFAULT_APP_SETTINGS.logoUrl,
                heroImageUrl: data.heroImageUrl || DEFAULT_APP_SETTINGS.heroImageUrl,
                heroImageFit: data.heroImageFit || DEFAULT_APP_SETTINGS.heroImageFit,
                whatsapp: data.whatsapp || DEFAULT_APP_SETTINGS.whatsapp,
                phone: data.phone || DEFAULT_APP_SETTINGS.phone,
                tickerText: data.tickerText,
                showPartners: data.showPartners === true,
                showOffers: false,
                showHeroImageBadge: data.showHeroImageBadge,
                heroImageBadgeTitle: data.heroImageBadgeTitle,
                heroImageBadgeSubtitle: data.heroImageBadgeSubtitle
              };
              localStorage.setItem('drfix_app_settings', JSON.stringify(trimmed));
              localStorage.setItem('drfix_app_settings_ts', String(Date.now()));
            } catch {}
          }
        }
      })
      .catch((error) => {
        if (cancelled) return;
        handleFirestoreError(error, OperationType.GET, 'stats/global');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const [partners, setPartners] = useState<Partner[]>(() => {
    try {
      const cached = localStorage.getItem('drfix_partners');
      if (cached) return JSON.parse(cached);
    } catch (e) {
      console.error('Error loading cached partners:', e);
    }
    return DEFAULT_PARTNERS;
  });

  useEffect(() => {
    if (settings.showPartners !== true) return;
    let cancelled = false;
    try {
      const cachedAt = Number(localStorage.getItem('drfix_partners_ts') || '0');
      const hasCached = Boolean(localStorage.getItem('drfix_partners'));
      if (hasCached && Date.now() - cachedAt < 10 * 60 * 1000) return;
    } catch {}

    const q = query(collection(db, 'partners'), orderBy('order', 'asc'), limit(24));
    getDocs(q)
      .then((snapshot) => {
        if (cancelled) return;
        if (!snapshot.empty) {
          const list = snapshot.docs.map(d => ({ id: d.id, ...(d.data() as any) } as Partner));
          setPartners(list);
          try {
            localStorage.setItem('drfix_partners', JSON.stringify(list));
            localStorage.setItem('drfix_partners_ts', String(Date.now()));
          } catch {}
        } else {
          setPartners(DEFAULT_PARTNERS);
        }
      })
      .catch((error) => {
        if (cancelled) return;
        console.warn('Partners fetch fallback in MainContent:', error);
        setPartners(DEFAULT_PARTNERS);
      });

    return () => {
      cancelled = true;
    };
  }, [settings.showPartners]);

  useEffect(() => {
    // Only reset scroll to top when there is no target section hash (#services / #gallery)
    if (!location.hash) {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, location.hash]);

  // Deep linking: Direct modal opening for tracking link (?track=BOOKING_ID)
  const [trackBookingRecord, setTrackBookingRecord] = useState<MaintenanceRecord | null>(null);
  const [isTrackLoading, setIsTrackLoading] = useState(false);
  const [trackErrorMsg, setTrackErrorMsg] = useState<string | null>(null);
  const [staffListForTrack, setStaffListForTrack] = useState<StaffUser[]>([]);
  const trackUnsubscribeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const trackParam = searchParams.get('track');
    if (!trackParam) {
      setStaffListForTrack([]);
      return;
    }

    // Load sanitized staff list through secure API without exposing passwords or hashes
    let isMounted = true;
    fetch('/api/staff/list')
      .then(res => res.json())
      .then(data => {
        if (isMounted && data.success && Array.isArray(data.staff)) {
          setStaffListForTrack(data.staff);
        }
      })
      .catch(err => console.warn('Staff fetch for track:', err));

    return () => {
      isMounted = false;
    };
  }, [location.search]);

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const trackParam = searchParams.get('track');

    if (!trackParam) {
      if (trackUnsubscribeRef.current) {
        trackUnsubscribeRef.current();
        trackUnsubscribeRef.current = null;
      }
      return;
    }

    const cleanCode = trackParam.trim().replace(/^#/, '');
    if (!cleanCode) return;

    setIsTrackLoading(true);
    setTrackErrorMsg(null);

    // Fetch sanitized booking status through secure server endpoint
    let isCancelled = false;

    const fetchBookingStatus = async () => {
      try {
        const response = await fetch(`/api/booking/track?code=${encodeURIComponent(cleanCode)}`);
        const data = await response.json();

        if (isCancelled) return;

        if (response.ok && data.success && data.booking) {
          setTrackBookingRecord(data.booking as MaintenanceRecord);
          setTrackErrorMsg(null);
        } else {
          setTrackErrorMsg(data.message || `عذراً، لم يتم العثور على طلب صيانة برقم السند (#${cleanCode}). يرجى التأكد من صحة الرابط.`);
        }
      } catch (err) {
        if (!isCancelled) {
          console.error('Track booking API error:', err);
          setTrackErrorMsg('حدث خطأ أثناء تحميل بيانات الطلب، يرجى المحاولة مرة أخرى.');
        }
      } finally {
        if (!isCancelled) {
          setIsTrackLoading(false);
        }
      }
    };

    fetchBookingStatus();

    // Auto-refresh every 25 seconds while modal is open
    const interval = setInterval(fetchBookingStatus, 25000);

    return () => {
      isCancelled = true;
      clearInterval(interval);
    };
  }, [location.search]);

  const handleCloseTrackModal = () => {
    setTrackBookingRecord(null);
    setTrackErrorMsg(null);
    setIsTrackLoading(false);
    if (trackUnsubscribeRef.current) {
      trackUnsubscribeRef.current();
      trackUnsubscribeRef.current = null;
    }
    // Remove track query param smoothly from URL without reload
    const searchParams = new URLSearchParams(location.search);
    searchParams.delete('track');
    const newSearch = searchParams.toString();
    navigate({
      pathname: location.pathname,
      search: newSearch ? `?${newSearch}` : ''
    }, { replace: true });
  };

  const [currentStaffUser, setCurrentStaffUser] = useState<StaffUser | null>(() => {
    try {
      const saved = sessionStorage.getItem('drfix_current_staff') || localStorage.getItem('drfix_current_staff');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error parsing saved staff session:', e);
    }
    return null;
  });

  useEffect(() => {
    try {
      const savedAdmin = sessionStorage.getItem('drfix_admin_logged_in') || localStorage.getItem('drfix_admin_logged_in');
      if (savedAdmin === 'true') {
        setIsAdminLoggedIn(true);
        if (!currentStaffUser) {
          const savedStaff = sessionStorage.getItem('drfix_current_staff') || localStorage.getItem('drfix_current_staff');
          if (savedStaff) {
            try {
              setCurrentStaffUser(JSON.parse(savedStaff));
            } catch {
              // fallback
            }
          } else {
            setCurrentStaffUser({
              id: 'master-super-admin',
              username: 'DRFIX',
              password: '••••••••',
              fullName: 'المدير العام (Master Admin)',
              role: 'super_admin',
              roleTitleAr: 'المدير العام',
              permissions: DEFAULT_SUPER_ADMIN_PERMISSIONS,
              isActive: true
            });
          }
        }
      }
    } catch (e) {
      console.error('Auth verification error:', e);
    }
  }, []);

  const handleAdminLoginSuccess = (staff?: StaffUser) => {
    setIsAdminLoggedIn(true);
    try {
      sessionStorage.setItem('drfix_admin_logged_in', 'true');
      localStorage.setItem('drfix_admin_logged_in', 'true');
    } catch (e) {
      console.warn('Storage set failed:', e);
    }
    const userToSave: StaffUser = staff || {
      id: 'master-super-admin',
      username: 'DRFIX',
      password: '••••••••',
      fullName: 'المدير العام (Master Admin)',
      role: 'super_admin',
      roleTitleAr: 'المدير العام',
      permissions: DEFAULT_SUPER_ADMIN_PERMISSIONS,
      isActive: true
    };
    setCurrentStaffUser(userToSave);
    try {
      sessionStorage.setItem('drfix_current_staff', JSON.stringify(userToSave));
      localStorage.setItem('drfix_current_staff', JSON.stringify(userToSave));
    } catch (e) {
      console.warn('Storage set failed:', e);
    }
    navigate('/ADMINDRFIX', { replace: true });
  };

  const handleAdminLogout = () => {
    setIsAdminLoggedIn(false);
    setCurrentStaffUser(null);
    try {
      sessionStorage.removeItem('drfix_admin_logged_in');
      localStorage.removeItem('drfix_admin_logged_in');
      sessionStorage.removeItem('drfix_current_staff');
      localStorage.removeItem('drfix_current_staff');
    } catch (e) {
      console.warn('Storage remove failed:', e);
    }
    navigate('/');
  };

  const handleServiceSelect = (serviceType: string) => {
    setSelectedService(serviceType);
    navigate('/booking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOfferSelect = (offer: Offer) => {
    const offerTitle = lang === 'ar' ? offer.title : (offer.titleEn || offer.title);
    setSelectedService(`عرض خاص: ${offerTitle} (${offer.price})`);
    navigate('/booking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isAuthOrAdminRoute = location.pathname === '/login' || 
                             location.pathname.startsWith('/login/') || 
                             location.pathname === '/admin' || 
                             location.pathname.startsWith('/admin/') ||
                             location.pathname === '/ADMINDRFIX' ||
                             location.pathname.startsWith('/ADMINDRFIX/') ||
                             location.pathname.toLowerCase() === '/admindrfix' ||
                             location.pathname.toLowerCase().startsWith('/admindrfix/') ||
                             location.pathname.toLowerCase() === '/accounts' ||
                             location.pathname.toLowerCase().startsWith('/accounts/');

  // Dedicated Accounting Management Portal (/ACCOUNTS)
  const isAccountsRoute = location.pathname.toLowerCase() === '/accounts' ||
                          location.pathname.toLowerCase().startsWith('/accounts/');

  if (isAccountsRoute) {
    return (
      <React.Suspense fallback={<ComponentLoadingFallback />}>
        <AccountingPortal />
      </React.Suspense>
    );
  }

  const isMaintenanceActive = Boolean(settings.maintenanceMode && !isAdminLoggedIn);

  if (isMaintenanceActive && !isAuthOrAdminRoute) {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-brand-black text-white flex flex-col" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <DynamicStyles settings={settings} />
        <Ticker settings={{
          ...settings,
          tickerText: 'الموقع تحت الصيانة والتحديث المؤقت • نعود لخدمتكم قريباً • DR. FIX AUTO SERVICES'
        }} />
        <Navbar settings={settings} isAdmin={isAdminLoggedIn} isMaintenance={true} />
        
        <main className="flex-1 pt-24 sm:pt-28 md:pt-32 pb-24 sm:pb-28 flex items-center justify-center">
          <MaintenancePage 
            message={settings.maintenanceMessage} 
            onSecretTrigger={() => navigate('/login')} 
          />
        </main>
      </div>
    );
  }

  const isAdminRoute = location.pathname.startsWith('/admin') ||
                       location.pathname.startsWith('/ADMINDRFIX') ||
                       location.pathname.toLowerCase().startsWith('/admindrfix');
  const isLoginRoute = location.pathname.startsWith('/login');

  if (isAdminRoute || isLoginRoute) {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-[#090A0C] text-[#F5F6F8] flex flex-col w-full overflow-x-hidden" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <DynamicStyles settings={settings} />
        <main className="flex-1 w-full min-h-screen">
          <Routes>
            <Route path="/admin" element={<Suspense fallback={<ComponentLoadingFallback />}><AdminDashboard isAdmin={isAdminLoggedIn} onLogout={handleAdminLogout} settings={settings} currentStaffUser={currentStaffUser} /></Suspense>} />
            <Route path="/admin/*" element={<Suspense fallback={<ComponentLoadingFallback />}><AdminDashboard isAdmin={isAdminLoggedIn} onLogout={handleAdminLogout} settings={settings} currentStaffUser={currentStaffUser} /></Suspense>} />
            <Route path="/ADMINDRFIX" element={<Suspense fallback={<ComponentLoadingFallback />}><AdminDashboard isAdmin={isAdminLoggedIn} onLogout={handleAdminLogout} settings={settings} currentStaffUser={currentStaffUser} /></Suspense>} />
            <Route path="/ADMINDRFIX/*" element={<Suspense fallback={<ComponentLoadingFallback />}><AdminDashboard isAdmin={isAdminLoggedIn} onLogout={handleAdminLogout} settings={settings} currentStaffUser={currentStaffUser} /></Suspense>} />
            <Route path="/admindrfix" element={<Suspense fallback={<ComponentLoadingFallback />}><AdminDashboard isAdmin={isAdminLoggedIn} onLogout={handleAdminLogout} settings={settings} currentStaffUser={currentStaffUser} /></Suspense>} />
            <Route path="/admindrfix/*" element={<Suspense fallback={<ComponentLoadingFallback />}><AdminDashboard isAdmin={isAdminLoggedIn} onLogout={handleAdminLogout} settings={settings} currentStaffUser={currentStaffUser} /></Suspense>} />
            <Route path="/login" element={<LoginPage onLogin={handleAdminLoginSuccess} isAdmin={isAdminLoggedIn} />} />
            <Route path="/login/*" element={<LoginPage onLogin={handleAdminLoginSuccess} isAdmin={isAdminLoggedIn} />} />
            <Route path="*" element={<Navigate to="/ADMINDRFIX" replace />} />
          </Routes>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen min-h-[100dvh] bg-brand-black text-white flex flex-col" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <DynamicStyles settings={settings} />
      <Ticker settings={settings} />
      <Navbar settings={settings} isAdmin={isAdminLoggedIn} isMaintenance={isMaintenanceActive} />
      
      <main className="flex-1 pt-24 sm:pt-28 md:pt-32 pb-32 sm:pb-36 md:pb-0">
        <Routes>
          <Route path="/" element={
            <>
              <Hero settings={settings} />
              {(settings.showStats !== false) && <Stats />}
              {(settings.showServices !== false) && <Services onServiceSelect={handleServiceSelect} />}
              {(settings.showGallery !== false) && <Gallery settings={settings} />}
              <Process />
              <BookingCtaSection lang={lang} whatsapp={settings.whatsapp} />
              {(settings.showTestimonials !== false) && <GoogleMapsReviews settings={settings} lang={lang} isAdmin={isAdminLoggedIn} />}
              <FAQ />
            </>
          } />
          <Route path="/services" element={settings.showServices !== false ? <Services onServiceSelect={handleServiceSelect} /> : <Navigate to="/" replace />} />
          <Route path="/offers" element={<Navigate to="/" replace />} />
          <Route path="/partners" element={
            settings.showPartners === true ? (
              <Suspense fallback={<ComponentLoadingFallback />}>
                <PartnersPage 
                  partners={partners} 
                  settings={settings} 
                  lang={lang}
                  onSelectPartnerForBooking={(partner) => {
                    setSelectedService(lang === 'ar' ? `صيانة بالتنسيق مع الشريك: ${partner.name}` : `Service via Partner: ${partner.name}`);
                    navigate('/booking');
                  }} 
                />
              </Suspense>
            ) : (
              <Navigate to="/" replace />
            )
          } />
          <Route path="/booking" element={<BookingForm selectedService={selectedService} settings={settings} />} />
          <Route path="/history" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>

      <Footer settings={settings} isAdmin={isAdminLoggedIn} visitorCount={visitorCount} />
      
      <MobileQuickBar settings={settings} />
      
      <AnimatePresence>
        {showInstallPrompt && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="fixed bottom-24 left-4 right-4 z-50 md:left-auto md:right-8 md:w-80"
          >
            <div className="glass-card p-4 border-brand-red/30 shadow-2xl bg-brand-black/90 backdrop-blur-xl">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-brand-red rounded-xl flex items-center justify-center flex-shrink-0">
                  <Car className="w-6 h-6 text-white" />
                </div>
                <div className="flex-1">
                  <h4 className="text-sm font-bold mb-1">{t.pwa.title}</h4>
                  <p className="text-xs text-gray-400 mb-3">{t.pwa.desc}</p>
                  <div className="flex gap-2">
                    <button 
                      onClick={handleInstallClick}
                      className="flex-1 py-2 bg-brand-red text-white text-xs font-bold rounded-lg hover:bg-red-700 transition-all cursor-pointer"
                    >
                      {t.pwa.install}
                    </button>
                    <button 
                      onClick={() => setShowInstallPrompt(false)}
                      className="px-3 py-2 bg-white/5 text-gray-400 text-xs font-bold rounded-lg hover:bg-white/10 transition-all cursor-pointer"
                    >
                      {t.pwa.later}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Direct Tracking Link Modal: Opens ServiceTimelineModal immediately for Technician & Customer via ?track=BOOKING_ID */}
      {trackBookingRecord && (
        <Suspense fallback={<ComponentLoadingFallback />}>
          <ServiceTimelineModal
          record={trackBookingRecord}
          staffList={staffListForTrack}
          allRecords={[trackBookingRecord]}
          currentStaffUser={currentStaffUser}
          initialTab="timeline"
          telegramConfig={{
            botToken: settings.telegramBotToken,
            chatId: settings.telegramChatId
          }}
          onClose={handleCloseTrackModal}
          onUpdateRecord={(updatedRecord) => {
            setTrackBookingRecord(updatedRecord);
          }}
        />
        </Suspense>
      )}

      {/* Direct Tracking Link Loading Indicator */}
      {isTrackLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="bg-[#121212] border border-white/10 p-6 rounded-2xl flex flex-col items-center gap-3 text-center shadow-2xl max-w-sm mx-4">
            <div className="w-10 h-10 border-3 border-brand-red border-t-transparent rounded-full animate-spin" />
            <p className="text-sm font-bold text-white">جاري تحميل بيانات السند وتوثيق مراحل الصيانة...</p>
            <p className="text-xs text-gray-400 font-mono">DR.FIX TRACKING SYSTEM</p>
          </div>
        </div>
      )}

      {/* Direct Tracking Link Not Found Dialog */}
      {trackErrorMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#121212] border border-red-500/30 p-6 rounded-2xl flex flex-col items-center gap-4 text-center shadow-2xl max-w-md w-full">
            <div className="w-12 h-12 rounded-full bg-red-500/20 text-brand-red flex items-center justify-center font-bold text-xl">
              ⚠️
            </div>
            <div>
              <h3 className="text-base font-bold text-white mb-2">تنبيه البحث عن السند</h3>
              <p className="text-sm text-gray-300 leading-relaxed">{trackErrorMsg}</p>
            </div>
            <button
              type="button"
              onClick={handleCloseTrackModal}
              className="px-6 py-2.5 bg-brand-red hover:bg-red-700 text-white text-sm font-bold rounded-xl transition-all cursor-pointer shadow-lg shadow-brand-red/20"
            >
              إغلاق ومتابعة للموقع
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: ErrorBoundaryProps;
  declare setState: (state: Partial<ErrorBoundaryState>) => void;
  public state: ErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#0a0a0a] text-white flex flex-col items-center justify-center p-6 text-center"
        >
          <div className="max-w-md w-full bg-[#121216] border border-white/10 rounded-3xl p-7 shadow-2xl space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#E31E24]/15 border border-[#E31E24]/30 text-[#E31E24] flex items-center justify-center mx-auto text-2xl font-black">
              !
            </div>
            <h1 className="text-xl font-black text-white">عذراً، حدث خلل مؤقت في عرض الصفحة</h1>
            <p className="text-sm text-gray-300 leading-relaxed">
              لا تقلق، يتم حفظ بيانات نموذج الحجز تلقائياً حتى لا تضيع مدخلاتك. يمكنك المتابعة الآن أو إعادة تحميل الصفحة.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, error: null })}
                className="flex-1 py-3 px-4 rounded-xl bg-[#E31E24] hover:bg-red-700 text-white font-bold text-sm transition-colors cursor-pointer"
              >
                متابعة بدون فقدان البيانات
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 py-3 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-gray-200 font-bold text-sm transition-colors cursor-pointer"
              >
                إعادة تحميل الصفحة
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  return (
    <ErrorBoundary>
      <HelmetProvider>
        <Router>
          {gmpQuotaExceeded && (
            <div
              className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
              dir="ltr"
            >
              <span>
                Google Maps Platform quota reached. If you are the app owner, visit{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-amber-950 hover:text-amber-800"
                >
                  maps developer site
                </a>{' '}
                for instructions to update your account.
              </span>
            </div>
          )}
          <ScrollManager />
          <LanguageProvider>
            <CustomerProvider>
              <MainContent />
            </CustomerProvider>
          </LanguageProvider>
        </Router>
      </HelmetProvider>
    </ErrorBoundary>
  );
}

