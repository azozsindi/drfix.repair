import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { 
  User, Car, Calendar, FileText, LogOut, Plus, Trash2, CheckCircle2, 
  Clock, AlertCircle, X, Shield, Phone, MapPin, ChevronLeft, ChevronRight,
  ChevronDown, ChevronUp, Pencil,
  ExternalLink, Lock, UserCheck, Wrench, Sparkles, Eye, EyeOff,
  MessageCircle, Check, Bell, Moon, Sun, PlusCircle, LayoutDashboard,
  TrendingUp, Navigation, Activity
} from 'lucide-react';
import { 
  addDoc, collection, serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import { CustomerProfile, CustomerCar, MaintenanceRecord, sortBookingsNewestFirst } from '../types';
import { CustomerVisualReport } from './CustomerVisualReport';
import { useScrollLock } from '../lib/scrollLock';
import { sendTelegramNotification, escapeTelegramHtml, DEFAULT_TELEGRAM_BOT_TOKEN, DEFAULT_TELEGRAM_CHAT_ID } from '../lib/telegramUtils';

// Helper to normalize Saudi phone numbers for consistent indexing
export const cleanSaudiPhone = (raw: string): string => {
  if (!raw) return '';
  const converted = raw
    .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
    .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);
  let cleaned = converted.replace(/\D/g, '');
  if (cleaned.startsWith('009665')) {
    cleaned = '0' + cleaned.substring(5);
  } else if (cleaned.startsWith('9665') && cleaned.length >= 12) {
    cleaned = '0' + cleaned.substring(3);
  } else if (cleaned.startsWith('5') && cleaned.length === 9) {
    cleaned = '0' + cleaned;
  }
  return cleaned;
};

// Validates whether a phone number is a valid Saudi mobile (05XXXXXXXX)
export const isValidSaudiMobile = (raw: string | null | undefined): boolean => {
  if (!raw) return false;
  const cleaned = cleanSaudiPhone(raw);
  return cleaned.startsWith('05') && cleaned.length === 10;
};

// Car normalization and deduplication helpers
export const normalizeCarText = (text?: string): string => {
  return (text || '')
    .toLowerCase()
    .trim()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
};

// Clean and extract 4-digit manufacturing year
export const cleanCarYear = (year?: any, fallbackText?: string): string => {
  const str = String(year || '').trim();
  const match = str.match(/\b(19\d{2}|20[0-3]\d)\b/);
  if (match) return match[1];
  if (fallbackText) {
    const fallbackMatch = String(fallbackText).match(/\b(19\d{2}|20[0-3]\d)\b/);
    if (fallbackMatch) return fallbackMatch[1];
  }
  return str;
};

export const MIN_CAR_YEAR = 1990;
export const getMaxCarYear = () => new Date().getFullYear() + 1;

export const validateCarYear = (raw: string, lang: 'ar' | 'en' = 'ar'): { valid: boolean; normalized?: string; error?: string } => {
  const maxYear = getMaxCarYear();
  const normalized = String(raw || '')
    .trim()
    .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
    .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);

  if (!normalized) {
    return {
      valid: false,
      error: lang === 'ar'
        ? `يرجى إدخال سنة الصنع بين ${MIN_CAR_YEAR} و ${maxYear}.`
        : `Please enter a manufacture year between ${MIN_CAR_YEAR} and ${maxYear}.`
    };
  }
  if (!/^\d{4}$/.test(normalized)) {
    return {
      valid: false,
      error: lang === 'ar'
        ? `سنة الصنع يجب أن تكون 4 أرقام بين ${MIN_CAR_YEAR} و ${maxYear}.`
        : `Manufacture year must be 4 digits between ${MIN_CAR_YEAR} and ${maxYear}.`
    };
  }
  const num = Number(normalized);
  if (!Number.isInteger(num) || num < MIN_CAR_YEAR || num > maxYear) {
    return {
      valid: false,
      error: lang === 'ar'
        ? `يرجى إدخال سنة صنع صحيحة بين ${MIN_CAR_YEAR} و ${maxYear}.`
        : `Please enter a valid manufacture year between ${MIN_CAR_YEAR} and ${maxYear}.`
    };
  }
  return { valid: true, normalized: String(num) };
};

// Clean make name and remove repeated words (e.g. "تويوتا تويوتا" -> "تويوتا")
export const cleanCarMake = (make?: string, model?: string): string => {
  let mk = (make || '').trim();
  if (!mk && model) {
    const firstWord = model.trim().split(/\s+/)[0];
    if (firstWord && firstWord.length >= 2) mk = firstWord;
  }
  const words = mk.split(/\s+/).filter(Boolean);
  const uniqueWords: string[] = [];
  words.forEach(w => {
    if (!uniqueWords.some(u => normalizeCarText(u) === normalizeCarText(w))) {
      uniqueWords.push(w);
    }
  });
  return uniqueWords.join(' ') || (mk || 'سيارة');
};

// Deeply clean car model: removes repeated make, repeated year, brackets, and repeated words
export const cleanCarModel = (make?: string, model?: string, year?: string): string => {
  let m = (model || '').trim();
  const mk = cleanCarMake(make, model);

  // 1. Remove bracketed years and numbers (e.g. "(1989)", "[2021]")
  m = m.replace(/\s*[\(\[\{]\s*(19\d{2}|20[0-3]\d|\d+)\s*[\)\]\}]\s*/g, ' ');
  m = m.replace(/[\(\)\[\]\{\}]/g, ' ');

  // 2. Remove all 4-digit years (e.g. 1989, 2021, 2025)
  m = m.replace(/\b(19\d{2}|20[0-3]\d)\b/g, ' ');

  // 3. Remove all occurrences of make words (e.g. "تويوتا", "Toyota") from the model
  if (mk) {
    const mkWords = mk.split(/\s+/).filter(w => w.length >= 2);
    mkWords.forEach(w => {
      const normW = normalizeCarText(w);
      const words = m.split(/\s+/);
      m = words.filter(word => normalizeCarText(word) !== normW).join(' ');
    });
  }

  // 4. Remove consecutive duplicate words (e.g. "ياريس ياريس" -> "ياريس")
  const words = m.split(/\s+/).filter(Boolean);
  const deduplicatedWords: string[] = [];
  words.forEach(w => {
    if (deduplicatedWords.length === 0 || normalizeCarText(deduplicatedWords[deduplicatedWords.length - 1]) !== normalizeCarText(w)) {
      deduplicatedWords.push(w);
    }
  });
  m = deduplicatedWords.join(' ').trim();

  // Clean double spaces
  m = m.replace(/\s+/g, ' ').trim();
  return m || 'عام';
};

export const getCarSignature = (make?: string, model?: string, plate?: string, year?: string): string => {
  const normMk = normalizeCarText(cleanCarMake(make, model));
  const cleanM = normalizeCarText(cleanCarModel(make, model, year));
  const normPl = (plate || '').replace(/\s+/g, '');
  const cleanYr = cleanCarYear(year, model);
  return `${normMk}__${cleanM}${cleanYr ? `__${cleanYr}` : ''}${normPl ? `__${normPl}` : ''}`;
};

export const areCarsEqual = (
  carA?: { make?: string; model?: string; year?: string; plateNumber?: string } | null,
  carB?: { make?: string; model?: string; year?: string; plateNumber?: string } | null
): boolean => {
  if (!carA || !carB) return false;

  // 1. Plate match (if both have plate numbers of 3+ chars)
  const plateA = (carA.plateNumber || '').replace(/\s+/g, '');
  const plateB = (carB.plateNumber || '').replace(/\s+/g, '');
  if (plateA && plateB && plateA.length >= 3 && plateB.length >= 3) {
    if (plateA === plateB) return true;
  }

  // 2. Normalize makes
  const makeA = normalizeCarText(cleanCarMake(carA.make, carA.model));
  const makeB = normalizeCarText(cleanCarMake(carB.make, carB.model));

  // 3. Clean models
  const modelA = normalizeCarText(cleanCarModel(carA.make, carA.model, carA.year));
  const modelB = normalizeCarText(cleanCarModel(carB.make, carB.model, carB.year));

  // 4. Years
  const yearA = cleanCarYear(carA.year, carA.model);
  const yearB = cleanCarYear(carB.year, carB.model);

  if (makeA && makeB && makeA === makeB) {
    if (modelA === modelB) {
      if (yearA && yearB && yearA !== yearB) {
        return false;
      }
      return true;
    }
    if (modelA && modelB && (modelA.includes(modelB) || modelB.includes(modelA))) {
      if (yearA && yearB && yearA !== yearB) {
        return false;
      }
      return true;
    }
  }

  // 5. Fallback: full normalized combined string
  const fullA = normalizeCarText(`${makeA} ${modelA}`);
  const fullB = normalizeCarText(`${makeB} ${modelB}`);
  if (fullA && fullB && fullA === fullB) {
    if (yearA && yearB && yearA !== yearB) return false;
    return true;
  }

  return false;
};

// Comprehensive deduplicator that purges duplicate cars and cleans corrupted names
export const deduplicateCarsList = (cars: CustomerCar[] = [], removedSignatures: string[] = []): CustomerCar[] => {
  if (!Array.isArray(cars)) return [];
  const result: CustomerCar[] = [];

  for (const rawCar of cars) {
    if (!rawCar) continue;
    const cleanMake = cleanCarMake(rawCar.make, rawCar.model);
    const cleanModel = cleanCarModel(rawCar.make, rawCar.model, rawCar.year);
    const cleanYear = cleanCarYear(rawCar.year, rawCar.model) || (rawCar.year || '').toString().trim();
    const cleanPlate = (rawCar.plateNumber || '').trim();

    const cleanCar: CustomerCar = {
      ...rawCar,
      id: rawCar.id || ('car_' + Math.random().toString(36).substring(2, 9)),
      make: cleanMake,
      model: cleanModel,
      year: cleanYear,
      plateNumber: cleanPlate
    };

    const sig = getCarSignature(cleanMake, cleanModel, cleanPlate, cleanYear);
    if (removedSignatures.includes(sig)) {
      continue;
    }

    const isDup = result.some(existing => areCarsEqual(existing, cleanCar));
    if (!isDup) {
      result.push(cleanCar);
    }
  }

  return result;
};

interface TawkedOtpChallenge {
  token: string;
  maskedPhone: string;
  name: string;
  phone: string;
  mode: 'register' | 'reset';
}

export interface StartOtpParams {
  mode: 'register' | 'reset';
  name?: string;
  city?: string;
  phone: string;
  password: string;
  humanToken: string;
  humanAnswer: string;
  website?: string;
}

interface CustomerContextType {
  customer: CustomerProfile | null;
  loading: boolean;
  isAuthOpen: boolean;
  setIsAuthOpen: (open: boolean) => void;
  authModalMode: 'login' | 'register' | 'reset';
  openAuthModal: (mode?: 'login' | 'register' | 'reset') => void;
  isPortalOpen: boolean;
  setIsPortalOpen: (open: boolean) => void;
  fetchHumanChallenge: () => Promise<{ ok: boolean; humanToken?: string; question?: string }>;
  loginWithPassword: (phone: string, password: string) => Promise<{ success: boolean; code?: string; error?: string }>;
  startTawkedOtp: (params: StartOtpParams) => Promise<{ success: boolean; code?: string; maskedPhone?: string; cooldownSeconds?: number; error?: string }>;
  verifyTawkedOtp: (code: string) => Promise<{ success: boolean; isNewAccount?: boolean; error?: string }>;
  resendTawkedOtp: () => Promise<{ success: boolean; cooldownSeconds?: number; error?: string }>;
  otpChallenge: TawkedOtpChallenge | null;
  clearOtpChallenge: () => void;
  getCustomerAuthHeaders: () => Record<string, string>;
  logout: () => void;
  addCar: (car: Omit<CustomerCar, "id" | "addedAt">) => Promise<boolean>;
  updateCar: (carId: string, car: Omit<CustomerCar, "id" | "addedAt">) => Promise<{ ok: boolean; error?: string }>;
  removeCar: (carId: string) => Promise<boolean>;
  updateCustomerBooking: (
    bookingId: string,
    payload: { operation: 'cancel' | 'reschedule'; serviceDate?: string; serviceTimeSlot?: string }
  ) => Promise<{ ok: boolean; booking?: Partial<MaintenanceRecord>; error?: string }>;
  updateProfile: (data: Partial<CustomerProfile>) => Promise<boolean>;
  prefillBookingWithCar: (car: CustomerCar) => void;
}

const CustomerContext = createContext<CustomerContextType | undefined>(undefined);

export const useCustomer = () => {
  const context = useContext(CustomerContext);
  if (!context) {
    throw new Error("useCustomer must be used within a CustomerProvider");
  }
  return context;
};

export const CustomerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'reset'>('login');
  const [isPortalOpen, setIsPortalOpen] = useState(false);
  const [otpChallenge, setOtpChallenge] = useState<TawkedOtpChallenge | null>(null);
  const sessionTokenRef = useRef<string | null>(null);

  const openAuthModal = (mode: 'login' | 'register' | 'reset' = 'login') => {
    setAuthModalMode(mode);
    setIsAuthOpen(true);
  };

  const getCustomerAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Requested-With": "XMLHttpRequest"
    };
    if (sessionTokenRef.current) {
      headers["Authorization"] = `Bearer ${sessionTokenRef.current}`;
    }
    return headers;
  };

  const clearOtpChallenge = () => {
    setOtpChallenge(null);
  };

  // Wipe any leftover legacy localStorage customer keys and restore ONLY verified Tawked OTP session from server cookie
  useEffect(() => {
    try {
      localStorage.removeItem("drfix_customer_session");
      localStorage.removeItem("drfix_customer_phone");
      localStorage.removeItem("drfix_customer_logged_out");
    } catch {}

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/customer-auth/me", {
          method: "GET",
          credentials: "include",
          headers: getCustomerAuthHeaders()
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.ok && data.authenticated && data.customer) {
          const cleanCars = deduplicateCarsList(
            Array.isArray(data.customer.cars) ? data.customer.cars : [],
            data.customer.removedCars || []
          );
          setCustomer({ ...data.customer, cars: cleanCars });
        }
      } catch (err) {
        console.warn("Customer session restore check failed:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen for custom portal/auth open events
  useEffect(() => {
    const handleOpenPortal = () => {
      if (customer) {
        setIsPortalOpen(true);
      } else {
        setIsAuthOpen(true);
      }
    };
    const handleOpenAuth = () => {
      setIsAuthOpen(true);
    };

    window.addEventListener("drfix_open_portal", handleOpenPortal);
    window.addEventListener("drfix_open_auth", handleOpenAuth);
    return () => {
      window.removeEventListener("drfix_open_portal", handleOpenPortal);
      window.removeEventListener("drfix_open_auth", handleOpenAuth);
    };
  }, [customer]);

  // Fetch server-signed human verification math question (anti-bot SMS shield)
  const fetchHumanChallenge = async (): Promise<{ ok: boolean; humanToken?: string; question?: string }> => {
    try {
      const res = await fetch("/api/customer-auth/challenge", {
        method: "GET",
        credentials: "include",
        headers: { "X-Requested-With": "XMLHttpRequest" }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && data?.humanToken && data?.question) {
        return { ok: true, humanToken: data.humanToken, question: data.question };
      }
      return { ok: false };
    } catch {
      return { ok: false };
    }
  };

  // Returning Customer Login — Phone + Password (ZERO SMS consumed!)
  const loginWithPassword = async (
    rawPhone: string,
    rawPassword: string
  ): Promise<{ success: boolean; code?: string; error?: string }> => {
    const phone = cleanSaudiPhone(rawPhone);
    const password = rawPassword.trim();
    if (!isValidSaudiMobile(phone)) {
      return { success: false, error: "يرجى إدخال رقم جوال سعودي صحيح يبدأ بـ 05 ومكون من 10 أرقام." };
    }
    if (!password || password.length < 4) {
      return { success: false, error: "يرجى إدخال كلمة المرور." };
    }

    setLoading(true);
    try {
      const res = await fetch("/api/customer-auth/login", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest"
        },
        body: JSON.stringify({ phone, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.customer) {
        return {
          success: false,
          code: data?.code,
          error: data?.message || "رقم الجوال أو كلمة المرور غير صحيحة."
        };
      }

      if (data.sessionToken) {
        sessionTokenRef.current = String(data.sessionToken);
      }

      const cleanCars = deduplicateCarsList(
        Array.isArray(data.customer.cars) ? data.customer.cars : [],
        data.customer.removedCars || []
      );
      setCustomer({ ...data.customer, cars: cleanCars });
      setOtpChallenge(null);
      setIsAuthOpen(false);
      const isOnBookingPage = typeof window !== 'undefined' && window.location.pathname.startsWith('/booking');
      if (!isOnBookingPage) {
        setIsPortalOpen(true);
      }

      return { success: true };
    } catch {
      return {
        success: false,
        error: "تعذر الاتصال بالخادم. يرجى التحقق من الإنترنت والمحاولة مجدداً."
      };
    } finally {
      setLoading(false);
    }
  };

  // Tawked Verify OTP Flow — One-Time Registration or Password Reset (Protected by Anti-Bot + Daily Caps)
  const startTawkedOtp = async (
    params: StartOtpParams
  ): Promise<{ success: boolean; code?: string; maskedPhone?: string; cooldownSeconds?: number; error?: string }> => {
    const cleanName = (params.name || "").trim().replace(/\s+/g, " ");
    const cleanCity = (params.city || "").trim();
    const phone = cleanSaudiPhone(params.phone);
    const password = (params.password || "").trim();

    if (params.mode === 'register' && (!cleanName || cleanName.length < 2)) {
      return { success: false, error: "يرجى إدخال اسمك الكامل (حرفين على الأقل)." };
    }
    if (!isValidSaudiMobile(phone)) {
      return { success: false, error: "يرجى إدخال رقم جوال سعودي صحيح يبدأ بـ 05 ومكون من 10 أرقام." };
    }
    if (!password || password.length < 6) {
      return { success: false, error: "يرجى اختيار كلمة مرور من 6 أحرف أو أرقام على الأقل." };
    }
    if (!params.humanToken || !params.humanAnswer.trim()) {
      return { success: false, code: 'HUMAN_CHECK_FAILED', error: "يرجى حل سؤال التحقق الأمني أولاً." };
    }

    setLoading(true);
    try {
      const res = await fetch("/api/customer-auth/start", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest"
        },
        body: JSON.stringify({
          mode: params.mode,
          name: cleanName,
          city: cleanCity,
          phone,
          password,
          humanToken: params.humanToken,
          humanAnswer: params.humanAnswer.trim(),
          website: params.website || ""
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.challengeToken) {
        return {
          success: false,
          code: data?.code,
          error: data?.message || "تعذر إرسال رمز التحقق حالياً. يرجى المحاولة مجدداً."
        };
      }
      setOtpChallenge({
        token: data.challengeToken,
        maskedPhone: data.maskedPhone || phone,
        name: cleanName || "عميل DR.FIX",
        phone,
        mode: params.mode
      });
      return {
        success: true,
        maskedPhone: data.maskedPhone || phone,
        cooldownSeconds: Number(data.cooldownSeconds || 90)
      };
    } catch {
      return {
        success: false,
        error: "تعذر الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت والمحاولة مجدداً."
      };
    } finally {
      setLoading(false);
    }
  };

  // Tawked Verify OTP Flow — Step 2: Verify Code
  const verifyTawkedOtp = async (
    rawCode: string
  ): Promise<{ success: boolean; isNewAccount?: boolean; error?: string }> => {
    if (!otpChallenge?.token) {
      return { success: false, error: "انتهت جلسة التحقق. يرجى إعادة إرسال الرمز." };
    }
    const cleanCode = rawCode
      .replace(/[٠-٩]/g, d => "0123456789"["٠١٢٣٤٥٦٧٨٩".indexOf(d)])
      .replace(/[۰-۹]/g, d => "0123456789"["۰۱۲۳۴۵۶۷۸۹".indexOf(d)])
      .replace(/\D/g, "")
      .trim();
    if (!cleanCode || cleanCode.length < 4) {
      return { success: false, error: "يرجى إدخال رمز التحقق المرسل إلى جوالك." };
    }

    setLoading(true);
    try {
      const res = await fetch("/api/customer-auth/check", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest"
        },
        body: JSON.stringify({
          challengeToken: otpChallenge.token,
          code: cleanCode
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.customer) {
        return {
          success: false,
          error: data?.message || "رمز التحقق غير صحيح أو منتهي الصلاحية."
        };
      }

      if (data.sessionToken) {
        sessionTokenRef.current = String(data.sessionToken);
      }

      const cleanCars = deduplicateCarsList(
        Array.isArray(data.customer.cars) ? data.customer.cars : [],
        data.customer.removedCars || []
      );
      setCustomer({ ...data.customer, cars: cleanCars });
      setOtpChallenge(null);
      setIsAuthOpen(false);
      const isOnBookingPage = typeof window !== 'undefined' && window.location.pathname.startsWith('/booking');
      if (!isOnBookingPage) {
        setIsPortalOpen(true);
      }

      return { success: true, isNewAccount: Boolean(data.isNewAccount) };
    } catch {
      return {
        success: false,
        error: "تعذر التحقق من الرمز بسبب مشكلة في الاتصال. يرجى المحاولة مجدداً."
      };
    } finally {
      setLoading(false);
    }
  };

  // Tawked Verify OTP Flow — Resend Code
  const resendTawkedOtp = async (): Promise<{ success: boolean; cooldownSeconds?: number; error?: string }> => {
    if (!otpChallenge?.token) {
      return { success: false, error: "انتهت جلسة التحقق. يرجى إدخال بياناتك من جديد." };
    }

    setLoading(true);
    try {
      const res = await fetch("/api/customer-auth/resend", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest"
        },
        body: JSON.stringify({ challengeToken: otpChallenge.token })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        return {
          success: false,
          error: data?.message || "تعذر إعادة إرسال رمز التحقق حالياً."
        };
      }
      if (data.challengeToken) {
        setOtpChallenge(prev => prev ? { ...prev, token: data.challengeToken } : prev);
      }
      return { success: true, cooldownSeconds: Number(data.cooldownSeconds || 60) };
    } catch {
      return { success: false, error: "تعذر الاتصال بالخادم لإعادة الإرسال." };
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    sessionTokenRef.current = null;
    setOtpChallenge(null);
    setCustomer(null);
    setIsPortalOpen(false);
    fetch("/api/customer-auth/logout", {
      method: "POST",
      credentials: "include",
      headers: { "X-Requested-With": "XMLHttpRequest" }
    }).catch(() => {});
  };

  const addCar = async (car: Omit<CustomerCar, "id" | "addedAt">): Promise<boolean> => {
    if (!customer?.id) return false;
    try {
      const cleanMake = cleanCarMake(car.make, car.model);
      const cleanYear = cleanCarYear(car.year, car.model) || (car.year || "").toString().trim() || new Date().getFullYear().toString();
      const cleanModel = cleanCarModel(cleanMake, car.model, cleanYear);
      const cleanPlate = (car.plateNumber || "").trim();

      const res = await fetch("/api/customer-auth/cars", {
        method: "POST",
        credentials: "include",
        headers: getCustomerAuthHeaders(),
        body: JSON.stringify({
          operation: "add",
          car: {
            make: cleanMake,
            model: cleanModel,
            year: cleanYear,
            plateNumber: cleanPlate,
            color: (car.color || "").trim()
          }
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.customer) {
        return false;
      }
      const cleanCars = deduplicateCarsList(
        Array.isArray(data.customer.cars) ? data.customer.cars : [],
        data.customer.removedCars || []
      );
      setCustomer({ ...data.customer, cars: cleanCars });
      return true;
    } catch (err) {
      console.error("Error adding car:", err);
      return false;
    }
  };

  const updateCar = async (carId: string, car: Omit<CustomerCar, "id" | "addedAt">): Promise<{ ok: boolean; error?: string }> => {
    if (!customer?.id) return { ok: false, error: "يرجى تسجيل الدخول أولاً." };
    try {
      const yearCheck = validateCarYear(car.year || "", "ar");
      if (!yearCheck.valid || !yearCheck.normalized) {
        return { ok: false, error: yearCheck.error || "سنة الصنع غير صحيحة." };
      }
      const cleanMake = cleanCarMake(car.make, car.model);
      const cleanYear = yearCheck.normalized;
      const cleanModel = cleanCarModel(cleanMake, car.model, cleanYear);
      const cleanPlate = (car.plateNumber || "").trim();

      const res = await fetch("/api/customer-auth/cars", {
        method: "POST",
        credentials: "include",
        headers: getCustomerAuthHeaders(),
        body: JSON.stringify({
          operation: "edit",
          carId,
          car: {
            make: cleanMake,
            model: cleanModel,
            year: cleanYear,
            plateNumber: cleanPlate,
            color: (car.color || "").trim()
          }
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.customer) {
        return { ok: false, error: data?.message || "تعذر تحديث بيانات السيارة حالياً." };
      }
      const cleanCars = deduplicateCarsList(
        Array.isArray(data.customer.cars) ? data.customer.cars : [],
        data.customer.removedCars || []
      );
      setCustomer({ ...data.customer, cars: cleanCars });
      return { ok: true };
    } catch (err) {
      console.error("Error updating car:", err);
      return { ok: false, error: "تعذر الاتصال بالخادم لتحديث السيارة." };
    }
  };

  const removeCar = async (carId: string): Promise<boolean> => {
    if (!customer?.id) return false;
    try {
      const res = await fetch("/api/customer-auth/cars", {
        method: "POST",
        credentials: "include",
        headers: getCustomerAuthHeaders(),
        body: JSON.stringify({ operation: "remove", carId })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.customer) {
        return false;
      }
      const cleanCars = deduplicateCarsList(
        Array.isArray(data.customer.cars) ? data.customer.cars : [],
        data.customer.removedCars || []
      );
      setCustomer({ ...data.customer, cars: cleanCars });
      return true;
    } catch (err) {
      console.error("Error removing car:", err);
      return false;
    }
  };

  const updateCustomerBooking = async (
    bookingId: string,
    payload: { operation: 'cancel' | 'reschedule'; serviceDate?: string; serviceTimeSlot?: string }
  ): Promise<{ ok: boolean; booking?: Partial<MaintenanceRecord>; error?: string }> => {
    if (!customer?.id) return { ok: false, error: "يرجى تسجيل الدخول أولاً." };
    try {
      const res = await fetch("/api/customer-auth/bookings", {
        method: "POST",
        credentials: "include",
        headers: getCustomerAuthHeaders(),
        body: JSON.stringify({
          bookingId,
          operation: payload.operation,
          serviceDate: payload.serviceDate,
          serviceTimeSlot: payload.serviceTimeSlot
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        return { ok: false, error: data?.message || "تعذر تحديث الطلب حالياً." };
      }
      return { ok: true, booking: data.booking };
    } catch (err) {
      console.error("Error updating booking:", err);
      return { ok: false, error: "تعذر الاتصال بالخادم لتحديث الطلب." };
    }
  };

  const updateProfile = async (data: Partial<CustomerProfile>): Promise<boolean> => {
    if (!customer?.id) return false;
    try {
      const res = await fetch("/api/customer-auth/profile", {
        method: "POST",
        credentials: "include",
        headers: getCustomerAuthHeaders(),
        body: JSON.stringify({
          name: data.name ?? customer.name,
          email: data.email ?? customer.email ?? "",
          address: data.address ?? customer.address ?? ""
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok || !json?.customer) {
        return false;
      }
      setCustomer(prev => prev ? { ...prev, ...json.customer } : json.customer);
      return true;
    } catch (err) {
      console.error("Error updating profile:", err);
      return false;
    }
  };

  const prefillBookingWithCar = (car: CustomerCar) => {
    setIsPortalOpen(false);
    const event = new CustomEvent("drfix_prefill_booking", {
      detail: {
        carMake: car.make,
        carModel: car.model,
        carYear: car.year,
        plateNumber: car.plateNumber || "",
        customerName: customer?.name || "",
        customerPhone: customer?.phone || ""
      }
    });
    window.dispatchEvent(event);

    const el = document.getElementById("booking");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <CustomerContext.Provider value={{
      customer,
      loading,
      isAuthOpen,
      setIsAuthOpen,
      authModalMode,
      openAuthModal,
      isPortalOpen,
      setIsPortalOpen,
      fetchHumanChallenge,
      loginWithPassword,
      startTawkedOtp,
      verifyTawkedOtp,
      resendTawkedOtp,
      otpChallenge,
      clearOtpChallenge,
      getCustomerAuthHeaders,
      logout,
      addCar,
      updateCar,
      removeCar,
      updateCustomerBooking,
      updateProfile,
      prefillBookingWithCar
    }}>
      {children}
      <CustomerAuthModal />
      <CustomerPortalModal />
    </CustomerContext.Provider>
  );
};

// =========================================================================
// Modal: Customer Auth (Password Login [0 SMS] + Verified Registration [1 SMS])
// =========================================================================
export const CustomerAuthModal: React.FC = () => {
  const {
    isAuthOpen,
    setIsAuthOpen,
    authModalMode,
    fetchHumanChallenge,
    loginWithPassword,
    startTawkedOtp,
    verifyTawkedOtp,
    resendTawkedOtp,
    otpChallenge,
    clearOtpChallenge,
    loading
  } = useCustomer();

  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [fullName, setFullName] = useState('');
  const [cityInput, setCityInput] = useState('جدة');
  const [phoneInput, setPhoneInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Anti-bot human verification check (only shown when SMS OTP will be sent)
  const [humanToken, setHumanToken] = useState('');
  const [humanQuestion, setHumanQuestion] = useState('');
  const [humanAnswer, setHumanAnswer] = useState('');
  const [honeypotWebsite, setHoneypotWebsite] = useState('');
  const [loadingChallenge, setLoadingChallenge] = useState(false);

  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useScrollLock(isAuthOpen);

  const loadNewHumanChallenge = async () => {
    setLoadingChallenge(true);
    setHumanAnswer('');
    const res = await fetchHumanChallenge();
    if (res.ok && res.humanToken && res.question) {
      setHumanToken(res.humanToken);
      setHumanQuestion(res.question);
    }
    setLoadingChallenge(false);
  };

  // Sync mode when modal opens
  useEffect(() => {
    if (isAuthOpen) {
      setMode(authModalMode || 'login');
      setErrorMsg(null);
      setInfoMsg(null);
    }
  }, [isAuthOpen, authModalMode]);

  // Load human verification challenge whenever entering register or reset mode
  useEffect(() => {
    if (isAuthOpen && !otpChallenge?.token && (mode === 'register' || mode === 'reset')) {
      loadNewHumanChallenge();
    }
  }, [isAuthOpen, mode, otpChallenge?.token]);

  // Countdown timer for OTP resend cooldown
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown(prev => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Escape key close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isAuthOpen) {
        setIsAuthOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAuthOpen, setIsAuthOpen]);

  if (!isAuthOpen) return null;

  const isOtpStep = Boolean(otpChallenge?.token);

  const switchMode = (next: 'login' | 'register' | 'reset') => {
    setMode(next);
    setErrorMsg(null);
    setInfoMsg(null);
    setPasswordInput('');
    setConfirmPasswordInput('');
    setHumanAnswer('');
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const res = await loginWithPassword(phoneInput, passwordInput);
    if (!res.success) {
      setErrorMsg(res.error || 'تعذر تسجيل الدخول.');
      if (res.code === 'NEEDS_PASSWORD_SETUP') {
        setInfoMsg('اضغط على "نسيت أو تعيين كلمة المرور" أدناه لتعيين كلمة مرور دائمة لحسابك.');
      }
      return;
    }
    setPasswordInput('');
  };

  const handleStartOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (passwordInput.trim().length < 6) {
      setErrorMsg('يرجى اختيار كلمة مرور من 6 أحرف أو أرقام على الأقل.');
      return;
    }
    if (passwordInput.trim() !== confirmPasswordInput.trim()) {
      setErrorMsg('كلمة المرور وتأكيد كلمة المرور غير متطابقتين.');
      return;
    }

    const res = await startTawkedOtp({
      mode: mode === 'reset' ? 'reset' : 'register',
      name: fullName,
      city: cityInput,
      phone: phoneInput,
      password: passwordInput,
      humanToken,
      humanAnswer,
      website: honeypotWebsite
    });

    if (!res.success) {
      setErrorMsg(res.error || 'تعذر إرسال رمز التحقق.');
      if (res.code === 'ALREADY_REGISTERED') {
        setMode('login');
        setInfoMsg('حسابك موثّق مسبقاً — سجّل الدخول الآن بكلمة المرور بدون رسالة نصية.');
        setPasswordInput('');
        setConfirmPasswordInput('');
      } else if (res.code === 'HUMAN_CHECK_FAILED' || res.code === 'TOO_FAST') {
        loadNewHumanChallenge();
      }
      return;
    }

    setOtpCode('');
    setCooldown(res.cooldownSeconds || 90);
    setInfoMsg('تم إرسال رمز التوثيق إلى جوالك. بعد التأكيد ستدخل مستقبلاً بكلمة المرور بدون رسائل.');
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const res = await verifyTawkedOtp(otpCode);
    if (!res.success) {
      setErrorMsg(res.error || 'رمز التحقق غير صحيح.');
      return;
    }
    setOtpCode('');
    setPasswordInput('');
    setConfirmPasswordInput('');
  };

  const handleResend = async () => {
    if (cooldown > 0 || loading) return;
    setErrorMsg(null);
    setInfoMsg(null);
    const res = await resendTawkedOtp();
    if (!res.success) {
      setErrorMsg(res.error || 'تعذر إعادة إرسال رمز التحقق.');
      return;
    }
    setCooldown(res.cooldownSeconds || 90);
    setInfoMsg('تم إعادة إرسال رمز تحقق جديد إلى جوالك.');
  };

  const handleChangePhone = () => {
    clearOtpChallenge();
    setOtpCode('');
    setErrorMsg(null);
    setInfoMsg(null);
    loadNewHumanChallenge();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/85 backdrop-blur-md overflow-y-auto overscroll-contain"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) setIsAuthOpen(false);
      }}
    >
      <div className="relative w-full max-w-md bg-neutral-950 border border-white/15 rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col my-auto overflow-hidden animate-fadeIn max-h-[94dvh] sm:max-h-[90vh]">
        {/* Decorative Glow */}
        <div className="absolute top-0 right-0 w-48 h-48 bg-brand-red/15 rounded-full blur-3xl -z-10 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-44 h-44 bg-brand-red/10 rounded-full blur-3xl -z-10 pointer-events-none" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-black/70 backdrop-blur-md flex items-center justify-between shrink-0 z-20">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-black border border-white/15 rounded-2xl p-1.5 flex items-center justify-center shadow-lg overflow-hidden shrink-0">
              <img src="/logo-custom.png" alt="DR.FIX" className="w-full h-full object-contain" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-display font-black text-white leading-tight">
                {isOtpStep
                  ? 'تأكيد توثيق الجوال'
                  : mode === 'register'
                  ? 'إنشاء وتوثيق حساب جديد'
                  : mode === 'reset'
                  ? 'استعادة / تعيين كلمة المرور'
                  : 'تسجيل دخول العملاء'}
              </h3>
              <p className="text-[11px] text-gray-400">
                {isOtpStep
                  ? 'أدخل الرمز المرسل مرة واحدة لتوثيق حسابك'
                  : mode === 'register'
                  ? 'توثيق لمرة واحدة فقط ثم دخول مباشر بكلمة المرور'
                  : mode === 'reset'
                  ? 'أعد تعيين كلمة مرورك بتوثيق رقم الجوال'
                  : 'ادخل مباشرة برقم جوالك وكلمة المرور'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsAuthOpen(false)}
            className="p-2.5 text-gray-400 hover:text-white rounded-xl bg-white/5 hover:bg-white/10 transition-colors cursor-pointer shrink-0 border border-white/10"
            title="إغلاق النافذة"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          {!isOtpStep ? (
            <>
              {/* Mode Switcher Tabs (Login vs Register) */}
              {mode !== 'reset' ? (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white/[0.04] border border-white/10">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      mode === 'login'
                        ? 'bg-brand-red text-white shadow-md shadow-brand-red/25'
                        : 'text-gray-300 hover:text-white'
                    }`}
                  >
                    تسجيل الدخول
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      mode === 'register'
                        ? 'bg-brand-red text-white shadow-md shadow-brand-red/25'
                        : 'text-gray-300 hover:text-white'
                    }`}
                  >
                    حساب جديد وتوثيق
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between pb-1">
                  <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Shield className="w-4 h-4" />
                    <span>تعيين كلمة مرور جديدة للحساب المسجل</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="text-xs font-bold text-gray-400 hover:text-white cursor-pointer"
                  >
                    رجوع للدخول
                  </button>
                </div>
              )}

              {infoMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-brand-red/15 border border-brand-red/40 text-xs text-white flex items-start gap-2.5 animate-fadeIn">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-brand-red" />
                  <span className="leading-relaxed font-medium">{errorMsg}</span>
                </div>
              )}

              {/* TAB 1: RETURNING CUSTOMER LOGIN (PHONE + PASSWORD — 0 SMS!) */}
              {mode === 'login' && (
                <form onSubmit={handlePasswordLogin} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label htmlFor="drfix-login-phone" className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-brand-red" />
                      <span>رقم الجوال السعودي</span>
                    </label>
                    <input
                      id="drfix-login-phone"
                      type="tel"
                      required
                      inputMode="tel"
                      autoComplete="tel"
                      dir="ltr"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="05XXXXXXXX"
                      className="w-full min-h-[46px] bg-white/5 border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:border-brand-red focus:outline-none transition-all text-right font-mono tracking-wider"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="drfix-login-password" className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-brand-red" />
                      <span>كلمة المرور</span>
                    </label>
                    <div className="relative">
                      <input
                        id="drfix-login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="أدخل كلمة المرور"
                        className="w-full min-h-[46px] bg-white/5 border border-white/15 rounded-xl px-4 pl-11 py-2.5 text-sm text-white placeholder-gray-500 focus:border-brand-red focus:outline-none transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(v => !v)}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer"
                        aria-label="إظهار أو إخفاء كلمة المرور"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 px-4 bg-brand-red hover:bg-red-700 text-white font-display font-black text-sm rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-brand-red/25 disabled:opacity-60"
                  >
                    {loading ? (
                      <>
                        <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>جاري تسجيل الدخول...</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-4 h-4" />
                        <span>دخول لحسابي</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs">
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-gray-400 hover:text-white font-bold cursor-pointer transition-colors"
                    >
                      نسيت أو لم تعيّن كلمة المرور؟
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="text-brand-red hover:text-red-400 font-bold cursor-pointer transition-colors"
                    >
                      عميل جديد؟ أنشئ حسابك
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 2 & 3: NEW ACCOUNT REGISTRATION OR PASSWORD RESET (1-TIME SMS + HUMAN CHECK) */}
              {(mode === 'register' || mode === 'reset') && (
                <form onSubmit={handleStartOtp} className="space-y-3">
                  {/* Invisible Honeypot Field to trap automated bots */}
                  <div className="hidden" aria-hidden="true">
                    <input
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypotWebsite}
                      onChange={(e) => setHoneypotWebsite(e.target.value)}
                      name="website"
                    />
                  </div>

                  {mode === 'register' && (
                    <>
                      <div className="space-y-1.5">
                        <label htmlFor="drfix-auth-name" className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-brand-red" />
                          <span>الاسم الكامل *</span>
                        </label>
                        <input
                          id="drfix-auth-name"
                          type="text"
                          required
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="مثال: عبدالعزيز سندي"
                          className="w-full min-h-[44px] bg-white/5 border border-white/15 rounded-xl px-4 py-2 text-sm text-white placeholder-gray-500 focus:border-brand-red focus:outline-none transition-all"
                        />
                        <p className="text-[11px] text-gray-400">
                          مطلوب لإنشاء حسابك الجديد فقط؛ وفي تسجيل الدخول لاحقاً يكفي رقم الجوال وكلمة المرور.
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="drfix-auth-city" className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-brand-red" />
                          <span>المدينة / الحي</span>
                        </label>
                        <input
                          id="drfix-auth-city"
                          type="text"
                          value={cityInput}
                          onChange={(e) => setCityInput(e.target.value)}
                          placeholder="مثال: جدة - حي الروضة"
                          className="w-full min-h-[44px] bg-white/5 border border-white/15 rounded-xl px-4 py-2 text-sm text-white placeholder-gray-500 focus:border-brand-red focus:outline-none transition-all"
                        />
                      </div>
                    </>
                  )}

                  <div className="space-y-1.5">
                    <label htmlFor="drfix-auth-phone" className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-brand-red" />
                      <span>رقم الجوال السعودي *</span>
                    </label>
                    <input
                      id="drfix-auth-phone"
                      type="tel"
                      required
                      inputMode="tel"
                      autoComplete="tel"
                      dir="ltr"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="05XXXXXXXX"
                      className="w-full min-h-[44px] bg-white/5 border border-white/15 rounded-xl px-4 py-2 text-sm text-white placeholder-gray-500 focus:border-brand-red focus:outline-none transition-all text-right font-mono tracking-wider"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1.5">
                      <label htmlFor="drfix-reg-pass" className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-brand-red" />
                        <span>{mode === 'reset' ? 'كلمة المرور الجديدة *' : 'كلمة المرور *'}</span>
                      </label>
                      <input
                        id="drfix-reg-pass"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="6 أحرف أو أرقام"
                        className="w-full min-h-[44px] bg-white/5 border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white placeholder-gray-500 focus:border-brand-red focus:outline-none transition-all"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="drfix-reg-pass2" className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-gray-400" />
                        <span>تأكيد كلمة المرور *</span>
                      </label>
                      <input
                        id="drfix-reg-pass2"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPasswordInput}
                        onChange={(e) => setConfirmPasswordInput(e.target.value)}
                        placeholder="أعد كتابتها"
                        className="w-full min-h-[44px] bg-white/5 border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white placeholder-gray-500 focus:border-brand-red focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  {/* Anti-Bot Human Verification Challenge */}
                  <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/15 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="drfix-human-check" className="text-xs font-bold text-gray-200 flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>تحقق أمني سريع:</span>
                        <span className="text-brand-red font-black">
                          {loadingChallenge ? '...' : (humanQuestion || 'جاري التحميل...')}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={loadNewHumanChallenge}
                        className="text-[11px] text-gray-400 hover:text-white underline cursor-pointer shrink-0"
                      >
                        تغيير السؤال
                      </button>
                    </div>
                    <input
                      id="drfix-human-check"
                      type="text"
                      required
                      inputMode="numeric"
                      dir="ltr"
                      value={humanAnswer}
                      onChange={(e) => {
                        const ascii = e.target.value
                          .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
                          .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)])
                          .replace(/\D/g, '');
                        setHumanAnswer(ascii);
                      }}
                      placeholder="اكتب الناتج هنا"
                      className="w-full min-h-[40px] bg-black/50 border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white placeholder-gray-500 focus:border-emerald-400 focus:outline-none text-center font-mono font-bold"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading || loadingChallenge || !humanToken}
                    className="w-full py-3.5 px-4 bg-brand-red hover:bg-red-700 text-white font-display font-black text-sm rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-brand-red/25 disabled:opacity-60"
                  >
                    {loading ? (
                      <>
                        <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>جاري إرسال رمز التوثيق...</span>
                      </>
                    ) : (
                      <>
                        <Shield className="w-4 h-4" />
                        <span>{mode === 'reset' ? 'إرسال رمز التوثيق وتغيير كلمة المرور' : 'إرسال رمز التوثيق لمرة واحدة'}</span>
                      </>
                    )}
                  </button>

                  <p className="text-[11px] text-gray-500 text-center leading-relaxed">
                    التوثيق برسالة نصية يتم لمرة واحدة فقط لتأكيد ملكية رقمك، وبعدها تدخل مباشرة بكلمة المرور بدون رسائل.
                  </p>
                </form>
              )}
            </>
          ) : (
            <>
              {/* OTP Step Header Info */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 text-center space-y-1.5">
                <div className="w-11 h-11 rounded-2xl bg-brand-red/15 border border-brand-red/30 flex items-center justify-center mx-auto mb-2">
                  <Phone className="w-5 h-5 text-brand-red" />
                </div>
                <p className="text-xs text-gray-300">
                  {'مرحباً '}
                  <span className="font-bold text-white">{otpChallenge?.name}</span>
                  {'، تم إرسال رمز التوثيق إلى:'}
                </p>
                <p className="text-base font-mono font-black text-white tracking-widest" dir="ltr">
                  {otpChallenge?.maskedPhone}
                </p>
              </div>

              {infoMsg && !errorMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-brand-red/15 border border-brand-red/40 text-xs text-white flex items-start gap-2.5 animate-fadeIn">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-brand-red" />
                  <span className="leading-relaxed font-medium">{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="drfix-auth-otp" className="text-xs font-bold text-gray-300 block text-center">
                    أدخل رمز التحقق (OTP)
                  </label>
                  <input
                    id="drfix-auth-otp"
                    type="text"
                    required
                    autoFocus
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={8}
                    dir="ltr"
                    value={otpCode}
                    onChange={(e) => {
                      const ascii = e.target.value
                        .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
                        .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)])
                        .replace(/\D/g, '');
                      setOtpCode(ascii);
                    }}
                    placeholder="••••••"
                    className="w-full min-h-[54px] bg-white/5 border border-white/20 rounded-2xl px-4 py-3 text-2xl font-mono font-black text-white placeholder-gray-600 focus:border-brand-red focus:outline-none transition-all text-center tracking-[0.45em]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || otpCode.length < 4}
                  className="w-full py-3.5 px-4 bg-brand-red hover:bg-red-700 text-white font-display font-black text-sm rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-brand-red/25 disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>جاري التوثيق والدخول...</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-4 h-4" />
                      <span>توثيق الحساب والدخول</span>
                    </>
                  )}
                </button>
              </form>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={cooldown > 0 || loading}
                  className="text-gray-300 hover:text-white disabled:text-gray-500 font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {cooldown > 0 ? `إعادة الإرسال بعد ${cooldown} ثانية` : 'إعادة إرسال الرمز'}
                </button>

                <button
                  type="button"
                  onClick={handleChangePhone}
                  disabled={loading}
                  className="text-brand-red hover:text-red-400 font-bold transition-colors cursor-pointer"
                >
                  تعديل البيانات
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// Modal: Customer Portal (بوابة عملاء DR.FIX)
// =========================================================================
export const CustomerPortalModal: React.FC = () => {
  const { 
    customer, isPortalOpen, setIsPortalOpen, logout, addCar, updateCar, removeCar, 
    updateCustomerBooking, updateProfile, prefillBookingWithCar, getCustomerAuthHeaders
  } = useCustomer();

  // Prevent background scroll when portal modal is open
  useScrollLock(isPortalOpen);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isPortalOpen) {
        setIsPortalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPortalOpen, setIsPortalOpen]);

  // Main Tabs: الرئيسية | طلباتي | طلب جديد | الإشعارات | حسابي
  const [activeTab, setActiveTab] = useState<'overview' | 'bookings' | 'new_booking' | 'notifications' | 'profile'>('overview');
  
  // Theme Toggle: داكن (Dark) / فاتح (Light)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('drfix_portal_theme') !== 'light';
    } catch {
      return true;
    }
  });

  const toggleTheme = () => {
    setIsDarkMode(prev => {
      const next = !prev;
      try {
        localStorage.setItem('drfix_portal_theme', next ? 'dark' : 'light');
      } catch {}
      return next;
    });
  };

  const [showAddCarForm, setShowAddCarForm] = useState(false);
  const [newMake, setNewMake] = useState('');
  const [newModel, setNewModel] = useState('');
  const [newYear, setNewYear] = useState(new Date().getFullYear().toString());
  const [newPlate, setNewPlate] = useState('');
  const [newColor, setNewColor] = useState('');
  const [newCarYearError, setNewCarYearError] = useState<string | null>(null);
  const [addingCar, setAddingCar] = useState(false);
  const [confirmDeleteCarId, setConfirmDeleteCarId] = useState<string | null>(null);
  const [deletingCar, setDeletingCar] = useState(false);
  const [carActionMsg, setCarActionMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Inline Edit Vehicle states
  const [editingCarId, setEditingCarId] = useState<string | null>(null);
  const [editCarMake, setEditCarMake] = useState('');
  const [editCarModel, setEditCarModel] = useState('');
  const [editCarYear, setEditCarYear] = useState('');
  const [editCarPlate, setEditCarPlate] = useState('');
  const [editCarYearError, setEditCarYearError] = useState<string | null>(null);
  const [savingEditCar, setSavingEditCar] = useState(false);

  // Booking Cancel / Reschedule & Expandable Notifications states
  const [confirmCancelBookingId, setConfirmCancelBookingId] = useState<string | null>(null);
  const [rescheduleBookingId, setRescheduleBookingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlot, setRescheduleSlot] = useState('أقرب وقت متاح');
  const [updatingBookingId, setUpdatingBookingId] = useState<string | null>(null);
  const [expandedNotifId, setExpandedNotifId] = useState<string | null>(null);

  // Customer bookings state
  const [myBookings, setMyBookings] = useState<MaintenanceRecord[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [hasLoadedBookings, setHasLoadedBookings] = useState(false);

  // New Request Form State (طلب صيانة جديد)
  const [newReqCarModel, setNewReqCarModel] = useState('');
  const [newReqServiceType, setNewReqServiceType] = useState('فحص وبرمجة كمبيوتر شامل');
  const [newReqLocation, setNewReqLocation] = useState('جدة');
  const [newReqNotes, setNewReqNotes] = useState('');
  const [newReqDate, setNewReqDate] = useState('');
  const [submittingNewReq, setSubmittingNewReq] = useState(false);
  const [newReqSuccess, setNewReqSuccess] = useState(false);
  const isSubmittingNewReqRef = useRef(false);
  const lastBookingTimeRef = useRef(0);

  // Profile edit
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (customer) {
      setEditName(customer.name || '');
      setEditEmail(customer.email || '');
      setEditAddress(customer.address || '');
      setEditPhone(customer.phone || '');
      if (customer.cars && customer.cars.length > 0 && !newReqCarModel) {
        setNewReqCarModel(`${customer.cars[0].make} ${customer.cars[0].model} (${customer.cars[0].year})`);
      }
    }
  }, [customer]);

  useEffect(() => {
    if (!isPortalOpen || !customer) return;
    let isMounted = true;
    setLoadingBookings(true);
    setHasLoadedBookings(false);

    const fetchMyBookings = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch('/api/customer/my-bookings', {
          credentials: 'include',
          headers: getCustomerAuthHeaders()
        });
        const data = await res.json();
        if (isMounted && data.success && Array.isArray(data.bookings)) {
          const resultMap = new Map<string, MaintenanceRecord>();
          data.bookings.forEach((b: any) => resultMap.set(b.id, b));
          const sorted = sortBookingsNewestFirst(Array.from(resultMap.values()));
          setMyBookings(sorted);
        }
      } catch (err) {
        console.warn('Customer bookings fetch error:', err);
      } finally {
        if (isMounted) {
          setLoadingBookings(false);
          setHasLoadedBookings(true);
        }
      }
    };

    fetchMyBookings();
    const pollInterval = setInterval(fetchMyBookings, 90000);

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
    };
  }, [isPortalOpen, customer?.phone, customer?.id]);

  if (!isPortalOpen || !customer) return null;

  // Theme helper classes so both Dark and Light modes stay crisp and high-contrast
  const tText = isDarkMode ? 'text-white' : 'text-gray-900';
  const tSub = isDarkMode ? 'text-gray-300' : 'text-gray-700';
  const tMuted = isDarkMode ? 'text-gray-400' : 'text-gray-600';
  const tCard = isDarkMode ? 'bg-black/40 border-white/10' : 'bg-white border-gray-200 shadow-sm';
  const tSoftCard = isDarkMode ? 'bg-black/30 border-white/10' : 'bg-gray-50 border-gray-200';
  const tInnerPanel = isDarkMode ? 'bg-black/60 border-white/5' : 'bg-gray-50 border-gray-200';
  const tDivider = isDarkMode ? 'border-white/10' : 'border-gray-200';
  const tInput = isDarkMode
    ? 'bg-black/50 border-white/15 text-white placeholder:text-gray-500'
    : 'bg-white border-gray-300 text-gray-900 placeholder:text-gray-400';

  const PREFERRED_TIME_PERIODS = [
    'أقرب وقت متاح',
    'الفترة الصباحية (9 ص – 12 ظ)',
    'فترة الظهيرة (12 ظ – 4 م)',
    'الفترة المسائية (4 م – 9 م)'
  ];

  // Computed Metrics
  const activeBookings = myBookings.filter(b => b.status !== 'completed' && b.status !== 'cancelled');
  const completedBookings = myBookings.filter(b => b.status === 'completed');
  const totalServices = myBookings.length;
  const latestActiveBooking = activeBookings[0] || null;
  const isInitialLoading = loadingBookings && !hasLoadedBookings;

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setCarActionMsg({ text, type });
    setTimeout(() => setCarActionMsg(null), 4000);
  };

  const handleSaveNewCar = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewCarYearError(null);
    if (!newMake.trim() || !newModel.trim()) {
      showToast('يرجى إدخال الشركة المصنعة والموديل.', 'error');
      return;
    }
    const yrCheck = validateCarYear(newYear, 'ar');
    if (!yrCheck.valid || !yrCheck.normalized) {
      setNewCarYearError(yrCheck.error || `يرجى إدخال سنة صنع صحيحة بين ${MIN_CAR_YEAR} و ${getMaxCarYear()}.`);
      return;
    }
    setAddingCar(true);
    const ok = await addCar({
      make: newMake.trim(),
      model: newModel.trim(),
      year: yrCheck.normalized,
      plateNumber: newPlate.trim(),
      color: newColor.trim()
    });
    setAddingCar(false);
    if (ok) {
      setNewMake('');
      setNewModel('');
      setNewYear(new Date().getFullYear().toString());
      setNewPlate('');
      setNewColor('');
      setNewCarYearError(null);
      setShowAddCarForm(false);
      showToast('تمت إضافة سيارتك بنجاح ✅', 'success');
    } else {
      showToast('تعذر حفظ السيارة حالياً، يرجى التأكد من البيانات والمحاولة مجدداً.', 'error');
    }
  };

  const startEditCar = (car: CustomerCar) => {
    setConfirmDeleteCarId(null);
    setEditingCarId(car.id);
    setEditCarMake(car.make || '');
    setEditCarModel(car.model || '');
    setEditCarYear(car.year || '');
    setEditCarPlate(car.plateNumber || '');
    setEditCarYearError(null);
  };

  const handleSaveEditCar = async (e: React.FormEvent, carId: string) => {
    e.preventDefault();
    setEditCarYearError(null);
    if (!editCarMake.trim() || !editCarModel.trim()) {
      showToast('يرجى إدخال الشركة المصنعة والموديل.', 'error');
      return;
    }
    const yrCheck = validateCarYear(editCarYear, 'ar');
    if (!yrCheck.valid || !yrCheck.normalized) {
      setEditCarYearError(yrCheck.error || `يرجى إدخال سنة صنع صحيحة بين ${MIN_CAR_YEAR} و ${getMaxCarYear()}.`);
      return;
    }
    setSavingEditCar(true);
    const res = await updateCar(carId, {
      make: editCarMake.trim(),
      model: editCarModel.trim(),
      year: yrCheck.normalized,
      plateNumber: editCarPlate.trim()
    });
    setSavingEditCar(false);
    if (res.ok) {
      setEditingCarId(null);
      setEditCarYearError(null);
      showToast('تم تحديث بيانات سيارتك بنجاح ✅', 'success');
    } else {
      showToast(res.error || 'تعذر تحديث بيانات السيارة حالياً.', 'error');
    }
  };

  const handleCancelBooking = async (booking: MaintenanceRecord) => {
    setUpdatingBookingId(booking.id);
    const res = await updateCustomerBooking(booking.id, { operation: 'cancel' });
    setUpdatingBookingId(null);
    setConfirmCancelBookingId(null);
    if (res.ok) {
      setMyBookings(prev => prev.map(item => item.id === booking.id ? { ...item, status: 'cancelled' } : item));
      showToast('تم إلغاء الطلب بنجاح.', 'success');
    } else {
      showToast(res.error || 'تعذر إلغاء الطلب حالياً.', 'error');
    }
  };

  const handleRescheduleBooking = async (e: React.FormEvent, booking: MaintenanceRecord) => {
    e.preventDefault();
    if (!rescheduleDate) {
      showToast('يرجى اختيار التاريخ الجديد للموعد.', 'error');
      return;
    }
    setUpdatingBookingId(booking.id);
    const res = await updateCustomerBooking(booking.id, {
      operation: 'reschedule',
      serviceDate: rescheduleDate,
      serviceTimeSlot: rescheduleSlot
    });
    setUpdatingBookingId(null);
    if (res.ok) {
      setMyBookings(prev => prev.map(item => item.id === booking.id ? {
        ...item,
        serviceDate: rescheduleDate,
        serviceTimeSlot: rescheduleSlot
      } : item));
      setRescheduleBookingId(null);
      showToast('تم تعديل موعد طلبك بنجاح ✅', 'success');
    } else {
      showToast(res.error || 'تعذر تعديل الموعد حالياً.', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    const cleaned = editPhone.trim() ? cleanSaudiPhone(editPhone) : '';
    await updateProfile({
      name: editName.trim(),
      phone: cleaned || customer.phone || '',
      email: editEmail.trim(),
      address: editAddress.trim()
    });
    setSavingProfile(false);
    showToast('تم حفظ وتحديث بيانات حسابك بنجاح ✅', 'success');
  };

  // Submit direct new maintenance request
  const handleCreateNewRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingNewReq || isSubmittingNewReqRef.current) return;
    if (!newReqCarModel.trim()) {
      showToast('يرجى تحديد أو إدخال سيارتك.', 'error');
      return;
    }

    const now = Date.now();
    // Anti double-click debounce: prevent rapid re-submissions within 6 seconds
    if (now - lastBookingTimeRef.current < 6000) {
      return;
    }
    lastBookingTimeRef.current = now;
    isSubmittingNewReqRef.current = true;
    setSubmittingNewReq(true);

    try {
      const cleanPhone = customer.phone ? cleanSaudiPhone(customer.phone) : editPhone ? cleanSaudiPhone(editPhone) : '';

      // Prevent duplicate rapid booking requests within 45 seconds without unauthenticated Firestore queries
      if (cleanPhone) {
        const submissionKey = `drfix_cust_booking_${cleanPhone}_${newReqCarModel.trim().toLowerCase()}`;
        try {
          const lastSubmitted = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(submissionKey) : null;
          if (lastSubmitted && (now - Number(lastSubmitted)) < 45000) {
            console.warn('[Deduplication]: Duplicate request detected within 45s cooldown, skipping duplicate write.');
            setNewReqCarModel('');
            setNewReqNotes('');
            setNewReqLocation('جدة');
            setNewReqDate('');
            setSubmittingNewReq(false);
            isSubmittingNewReqRef.current = false;
            setNewReqSuccess(true);
            setTimeout(() => {
              setNewReqSuccess(false);
              setActiveTab('bookings');
            }, 1200);
            return;
          }
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem(submissionKey, String(now));
          }
        } catch (checkErr) {
          console.warn('[Deduplication Check Warn]:', checkErr);
        }
      }

      const uniqueBookingId = 'FIX-' + Math.floor(1000 + Math.random() * 9000);

      const bookingDoc = {
        bookingId: uniqueBookingId,
        carModel: newReqCarModel.trim(),
        serviceType: newReqServiceType,
        customerName: customer.name || 'عميل كريم',
        customerPhone: cleanPhone || '0500000000',
        customerId: customer.id || '',
        customerEmail: customer.email || '',
        location: newReqLocation.trim() || 'جدة',
        notes: newReqNotes.trim(),
        status: 'new',
        cost: 0,
        serviceDate: newReqDate ? new Date(newReqDate).toISOString() : new Date().toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      const docRef = await addDoc(collection(db, 'maintenance'), bookingDoc);
      
      // Auto register car if it's new
      if (newReqCarModel.trim() && (!customer.cars || !customer.cars.some(c => `${c.make} ${c.model}`.toLowerCase().includes(newReqCarModel.toLowerCase())))) {
        addCar({
          make: newReqCarModel.split(' ')[0] || 'سيارة',
          model: newReqCarModel.split(' ').slice(1).join(' ') || newReqCarModel,
          year: '2024'
        }).catch(() => {});
      }

      // Reset form fields immediately so they cannot be submitted again
      setNewReqCarModel('');
      setNewReqNotes('');
      setNewReqLocation('جدة');
      setNewReqDate('');

      // 1. Dispatch Server-side Telegram Notification
      let serverNotified = false;
      try {
        const notifyRes = await fetch('/api/notify-booking', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bookingId: uniqueBookingId,
            customerPhone: cleanPhone,
            customerName: customer.name || 'عميل DR.FIX',
            carModel: bookingDoc.carModel,
            serviceType: newReqServiceType,
            notes: bookingDoc.notes,
            location: bookingDoc.location,
            serviceDate: newReqDate ? new Date(newReqDate).toLocaleDateString('ar-SA') : 'موعد فوري',
            isImmediate: true
          })
        });
        if (notifyRes.ok) {
          const resJson = await notifyRes.json();
          if (resJson && resJson.ok && resJson.result && resJson.result.ok) {
            serverNotified = true;
          }
        }
      } catch (notifyErr) {
        console.warn('API notification error (fallback to direct):', notifyErr);
      }

      // 2. Direct Fallback to Telegram Bot if server notification wasn't acknowledged
      if (!serverNotified) {
        const intPhone = cleanPhone.startsWith('05') ? '966' + cleanPhone.slice(1) : cleanPhone.replace(/^0+/, '');
        const waLink = intPhone ? `https://wa.me/${intPhone}` : null;
        const tgText = `🔔 <b>طلب صيانة جديد من بوابة العميل في DR.FIX</b> 🚗⚡\n` +
          `━━━━━━━━━━━━━━━━━━\n` +
          `🔖 <b>رقم الحجز:</b> <code>${uniqueBookingId}</code>\n` +
          `👤 <b>العميل:</b> ${escapeTelegramHtml(customer.name || 'عميل كريم')}\n` +
          `📱 <b>الجوال:</b> <code>${cleanPhone}</code>\n` +
          `🚘 <b>السيارة:</b> ${escapeTelegramHtml(bookingDoc.carModel)}\n` +
          `🔧 <b>الخدمة:</b> ${escapeTelegramHtml(newReqServiceType)}\n` +
          `📍 <b>الموقع:</b> ${escapeTelegramHtml(bookingDoc.location)}\n` +
          (bookingDoc.notes ? `📝 <b>الملاحظات:</b> ${escapeTelegramHtml(bookingDoc.notes)}\n` : '') +
          `⏰ <b>الوقت:</b> ${new Date().toLocaleTimeString('ar-SA')}\n` +
          `━━━━━━━━━━━━━━━━━━`;

        const rawOrigin = typeof window !== 'undefined' ? window.location.origin : '';
        const publicBaseUrl = (!rawOrigin || rawOrigin.includes('localhost') || rawOrigin.includes('127.0.0.1') || rawOrigin.includes('run.app'))
          ? 'https://www.drfix.repair'
          : rawOrigin;
        const inline_keyboard: any[][] = [];
        if (waLink) {
          inline_keyboard.push([{ text: '💬 فتح واتساب العميل', url: waLink }]);
        }
        inline_keyboard.push([
          { text: '✅ قبول الطلب', url: `${publicBaseUrl}/api/status-redirect?id=${encodeURIComponent(uniqueBookingId)}&status=accepted` },
          { text: '❌ رفض الطلب', url: `${publicBaseUrl}/api/status-redirect?id=${encodeURIComponent(uniqueBookingId)}&status=cancelled` }
        ]);

        sendTelegramNotification(tgText, DEFAULT_TELEGRAM_BOT_TOKEN, DEFAULT_TELEGRAM_CHAT_ID, { inline_keyboard }).catch(() => {});
      }

      // 3. Save to in-app Notifications collection
      addDoc(collection(db, 'notifications'), {
        type: 'new_booking',
        title: 'طلب صيانة جديد 🚗',
        body: `طلب صيانة جديد #${uniqueBookingId} للسيارة ${bookingDoc.carModel} من ${customer.name || cleanPhone}`,
        bookingId: uniqueBookingId,
        customerName: customer.name || 'عميل',
        customerPhone: cleanPhone,
        carModel: bookingDoc.carModel,
        serviceType: newReqServiceType,
        createdAt: serverTimestamp()
      }).catch(() => {});

      setSubmittingNewReq(false);
      isSubmittingNewReqRef.current = false;
      setNewReqSuccess(true);
      setTimeout(() => {
        setNewReqSuccess(false);
        setActiveTab('bookings');
      }, 1400);
    } catch (err) {
      console.error('Create request error:', err);
      setSubmittingNewReq(false);
      isSubmittingNewReqRef.current = false;
      showToast('حدث خطأ أثناء إرسال طلب الصيانة، يرجى المحاولة مرة أخرى.', 'error');
    }
  };

  const getStatusDetails = (status: string) => {
    switch (status) {
      case 'new':
      case 'pending':
        return {
          step: 1,
          label: 'تم استلام الطلب',
          badgeText: 'قيد المراجعة ⏳',
          badgeClass: isDarkMode
            ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
            : 'bg-amber-100 border-amber-300 text-amber-900',
          desc: 'تم تسجيل طلبك بنجاح في النظام وجاري مراجعته من قبل إدارة العمليات للتأكيد والتوجيه.',
          pulseColor: 'bg-brand-red',
          isLive: true
        };
      case 'accepted':
        return {
          step: 2,
          label: 'تم القبول وتأكيد الموعد',
          badgeText: 'تم القبول وتأكيد الموعد ✅',
          badgeClass: isDarkMode
            ? 'bg-blue-500/20 border-blue-500/40 text-blue-300'
            : 'bg-blue-100 border-blue-300 text-blue-900',
          desc: 'تم قبول طلبك واعتماد موعد الصيانة وتجهيز الفريق والورشة المتنقلة للانطلاق في الوقت المحدد.',
          pulseColor: 'bg-blue-400',
          isLive: true
        };
      case 'on_the_way':
        return {
          step: 3,
          label: 'الفني في الطريق لموقعك',
          badgeText: 'الفني في الطريق 🚗💨',
          badgeClass: isDarkMode
            ? 'bg-purple-500/25 border-purple-500/50 text-purple-200'
            : 'bg-purple-100 border-purple-300 text-purple-900',
          desc: 'الفني الميكانيكي المتنقل في طريقه الآن إلى موقعك في جدة! يرجى إبقاء الهاتف متاحاً للتنسيق.',
          pulseColor: 'bg-purple-400',
          isLive: true
        };
      case 'in-progress':
        return {
          step: 4,
          label: 'جاري الفحص والصيانة',
          badgeText: 'جاري العمل والصيانة 🔧',
          badgeClass: isDarkMode
            ? 'bg-orange-500/25 border-orange-500/50 text-orange-300'
            : 'bg-orange-100 border-orange-300 text-orange-900',
          desc: 'يقوم الفني الآن بأعمال الفحص والإصلاح المباشر لسيارتك بأحدث المعدات والأجهزة المتطورة.',
          pulseColor: 'bg-orange-400',
          isLive: true
        };
      case 'completed':
        return {
          step: 5,
          label: 'اكتملت الصيانة بنجاح',
          badgeText: 'تم الإنجاز بنجاح 🏁',
          badgeClass: isDarkMode
            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
            : 'bg-emerald-100 border-emerald-300 text-emerald-900',
          desc: 'تم الانتهاء من كافة أعمال الصيانة بنجاح. نتمنى لك قيادة آمنة ومريحة.',
          pulseColor: 'bg-emerald-400',
          isLive: false
        };
      case 'cancelled':
        return {
          step: 0,
          label: 'طلب ملغي',
          badgeText: 'ملغي ❌',
          badgeClass: isDarkMode
            ? 'bg-red-500/15 border-red-500/30 text-red-300'
            : 'bg-red-100 border-red-300 text-red-800',
          desc: 'تم إلغاء هذا الطلب. يمكنك حجز موعد صيانة جديد في أي وقت يناسبك.',
          pulseColor: 'bg-red-400',
          isLive: false
        };
      default:
        return {
          step: 1,
          label: status,
          badgeText: status,
          badgeClass: isDarkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-200 text-gray-800',
          desc: 'حالة الطلب قيد التحديث المستمر.',
          pulseColor: 'bg-gray-400',
          isLive: false
        };
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 bg-black/85 backdrop-blur-md animate-fadeIn overscroll-contain select-none" dir="rtl">
      <div className={`relative w-full max-w-2xl ${
        isDarkMode 
          ? 'bg-[#0D1015] text-[#F5F6F8] border border-white/15' 
          : 'bg-[#F9FAFB] text-[#111827] border border-gray-300'
      } rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[92vh] transition-colors duration-200`}>
        
        {/* ========================================================================= */}
        {/* 1. Header: فزعة لصيانة السيارات | بوابة العميل | خدماتك ومتابعتك مباشر     */}
        {/* ========================================================================= */}
        <div className={`p-3.5 sm:p-4.5 border-b ${
          isDarkMode ? 'border-white/10 bg-[#090B0E]/80' : 'border-gray-200 bg-white'
        } backdrop-blur-md flex items-center justify-between gap-3 shrink-0`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#F52B35] to-[#B3121B] flex items-center justify-center text-white shadow-lg shadow-[#F52B35]/25 shrink-0">
              <Wrench className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className={`font-display font-black text-sm sm:text-base tracking-tight truncate ${tText}`}>
                  dr.fix لصيانة السيارات
                </h3>
                <span className={`px-2 py-0.5 text-[10px] font-black rounded-full border ${
                  isDarkMode
                    ? 'bg-[#F52B35]/15 text-[#FF414A] border-[#F52B35]/30'
                    : 'bg-red-50 text-red-700 border-red-200'
                }`}>
                  بوابة العميل
                </span>
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] font-bold mt-0.5 ${isDarkMode ? 'text-emerald-400' : 'text-emerald-700'}`}>
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span>خدماتك ومتابعتك</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${isDarkMode ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-800'}`}>مباشر</span>
              </div>
            </div>
          </div>

          {/* Action Controls: Theme Toggle (داكن/فاتح) + Logout + Close */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Theme Toggle Button */}
            <button
              type="button"
              onClick={toggleTheme}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                isDarkMode 
                  ? 'bg-white/5 border-white/10 text-gray-200 hover:text-white hover:bg-white/10' 
                  : 'bg-gray-100 border-gray-300 text-gray-800 hover:bg-gray-200'
              }`}
              title={isDarkMode ? 'التحويل للوضع الفاتح' : 'التحويل للوضع الداكن'}
            >
              {isDarkMode ? <Moon className="w-3.5 h-3.5 text-amber-300" /> : <Sun className="w-3.5 h-3.5 text-amber-600" />}
              <span className="text-[11px] font-bold">{isDarkMode ? 'داكن' : 'فاتح'}</span>
            </button>

            {/* Logout */}
            <button
              type="button"
              onClick={logout}
              title="تسجيل الخروج"
              className={`p-2 rounded-xl transition-colors cursor-pointer text-xs flex items-center gap-1 ${
                isDarkMode ? 'text-gray-300 hover:text-red-400 bg-white/5 hover:bg-white/10' : 'text-gray-700 hover:text-red-600 bg-gray-100 hover:bg-gray-200'
              }`}
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline text-[11px]">خروج</span>
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={() => setIsPortalOpen(false)}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isDarkMode ? 'text-gray-300 hover:text-white bg-white/5 hover:bg-white/10' : 'text-gray-700 hover:text-black bg-gray-100 hover:bg-gray-200'
              }`}
              title="إغلاق البوابة"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Notice for Google users who haven't saved a phone number yet */}
        {(!customer.phone || customer.phone.length < 9) && (
          <div className={`mx-3.5 sm:mx-5 mt-3 p-3.5 rounded-2xl border animate-fadeIn ${
            isDarkMode ? 'bg-[#F52B35]/10 border-[#F52B35]/30' : 'bg-red-50 border-red-200'
          }`}>
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#F52B35] shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <h4 className={`text-xs font-bold mb-0.5 ${tText}`}>خطوة مهمة: يرجى إضافة رقم جوالك</h4>
                <p className={`text-[11px] mb-2 ${tSub}`}>
                  لربط كرت الصيانة التلقائي وتسهيل اتصال الفني بك عند التوجه لموقعك في جدة.
                </p>
                <div className="flex items-center gap-2 max-w-sm">
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={e => setEditPhone(e.target.value)}
                    placeholder="05XXXXXXXX"
                    dir="ltr"
                    className={`flex-1 border rounded-xl px-3 py-2 text-xs outline-none focus:border-[#F52B35] text-right font-mono ${tInput}`}
                  />
                  <button
                    type="button"
                    disabled={savingPhone || !editPhone.trim()}
                    onClick={async () => {
                      const cleaned = cleanSaudiPhone(editPhone);
                      if (!cleaned || cleaned.length < 10) {
                        showToast('يرجى كتابة رقم جوال سعودي صحيح يبدأ بـ 05', 'error');
                        return;
                      }
                      setSavingPhone(true);
                      await updateProfile({ phone: cleaned });
                      setSavingPhone(false);
                      showToast('تم حفظ رقم الجوال بنجاح!', 'success');
                    }}
                    className="px-3.5 py-2 bg-[#F52B35] hover:bg-[#D11C25] text-white font-bold text-xs rounded-xl transition-all cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {savingPhone ? 'جاري الحفظ...' : 'حفظ الرقم'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Action Message Banner */}
        {carActionMsg && (
          <div className={`mx-3.5 sm:mx-5 mt-2 p-3 rounded-xl text-xs font-bold flex items-center gap-2 animate-fadeIn border ${
            carActionMsg.type === 'success' 
              ? (isDarkMode ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" : "bg-emerald-50 border-emerald-200 text-emerald-800")
              : (isDarkMode ? "bg-red-500/15 border-red-500/30 text-red-300" : "bg-red-50 border-red-200 text-red-800")
          }`}>
            {carActionMsg.type === 'success' ? (
              <CheckCircle2 className={`w-4 h-4 shrink-0 ${isDarkMode ? 'text-emerald-400' : 'text-emerald-600'}`} />
            ) : (
              <AlertCircle className={`w-4 h-4 shrink-0 ${isDarkMode ? 'text-red-400' : 'text-red-600'}`} />
            )}
            <span>{carActionMsg.text}</span>
          </div>
        )}

        {/* ========================================================================= */}
        {/* Tab Body View                                                             */}
        {/* ========================================================================= */}
        <div className="p-3.5 sm:p-5 overflow-y-auto overscroll-contain flex-1 space-y-4 pb-20">
          
          {/* ========================================================================= */}
          {/* TAB 1: الرئيسية (Overview)                                                */}
          {/* ========================================================================= */}
          {activeTab === 'overview' && (
            <div className="space-y-4 animate-fadeIn">
              {/* Hero Welcome Card */}
              <div className={`p-4 sm:p-6 rounded-2xl sm:rounded-3xl border relative overflow-hidden ${
                isDarkMode 
                  ? 'bg-gradient-to-br from-[#141820] via-[#0E1117] to-[#0A0C10] border-white/10 shadow-xl' 
                  : 'bg-gradient-to-br from-white via-red-50/40 to-white border-gray-200 shadow-sm'
              }`}>
                <div className="absolute top-0 right-0 w-44 h-44 bg-[#F52B35]/15 rounded-full blur-3xl pointer-events-none" />

                <div className="relative z-10 space-y-3">
                  <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${
                    isDarkMode
                      ? 'bg-[#F52B35]/15 border-[#F52B35]/30 text-[#FF414A]'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>dr.fix معك</span>
                  </div>

                  <div>
                    <h2 className={`text-lg sm:text-2xl font-display font-black tracking-tight flex items-center gap-2 flex-wrap ${tText}`}>
                      <span>مرحبًا {customer.name || 'عميلنا العزيز'} 👋</span>
                    </h2>
                    <p className={`text-xs sm:text-sm mt-1 leading-relaxed ${tSub}`}>
                      متابعة تلقائية وآمنة لطلباتك، مع إشعارات مباشرة وتفاصيل الصيانة في حساب واحد.
                    </p>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab('new_booking')}
                      className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#F52B35] to-[#D11C25] hover:from-[#FF414A] hover:to-[#E0242E] text-white font-bold text-xs sm:text-sm shadow-lg shadow-[#F52B35]/30 transition-all cursor-pointer flex items-center gap-2 active:scale-95"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>طلب صيانة جديد</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Stats Grid: Skeleton while initial fetch runs to avoid flashing zeros */}
              {isInitialLoading ? (
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5" aria-busy="true" aria-label="جاري تحميل الإحصائيات">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className={`p-3 sm:p-4 rounded-2xl border text-center space-y-2 animate-pulse ${tCard}`}>
                      <div className={`h-3 w-16 mx-auto rounded ${isDarkMode ? 'bg-white/10' : 'bg-gray-200'}`} />
                      <div className={`h-7 w-10 mx-auto rounded ${isDarkMode ? 'bg-white/15' : 'bg-gray-300'}`} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
                  {/* 1. طلبات نشطة */}
                  <div 
                    onClick={() => setActiveTab('bookings')}
                    className={`p-3 sm:p-4 rounded-2xl border text-center transition-all cursor-pointer group hover:scale-[1.02] ${
                      isDarkMode ? 'bg-black/40 border-white/10 hover:border-[#F52B35]/40' : 'bg-white border-gray-200 hover:border-[#F52B35]/50 shadow-sm'
                    }`}
                  >
                    <div className={`flex items-center justify-center gap-1 text-xs font-bold mb-1 ${tMuted}`}>
                      <span>طلبات نشطة</span>
                      {activeBookings.length > 0 && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                      )}
                    </div>
                    <div className="text-xl sm:text-3xl font-black text-[#F52B35] font-mono">
                      {activeBookings.length}
                    </div>
                  </div>

                  {/* 2. طلبات مكتملة */}
                  <div 
                    onClick={() => setActiveTab('bookings')}
                    className={`p-3 sm:p-4 rounded-2xl border text-center transition-all cursor-pointer group hover:scale-[1.02] ${
                      isDarkMode ? 'bg-black/40 border-white/10 hover:border-emerald-500/40' : 'bg-white border-gray-200 hover:border-emerald-500/50 shadow-sm'
                    }`}
                  >
                    <div className={`text-xs font-bold mb-1 ${tMuted}`}>
                      طلبات مكتملة
                    </div>
                    <div className={`text-xl sm:text-3xl font-black font-mono ${isDarkMode ? 'text-emerald-400' : 'text-emerald-600'}`}>
                      {completedBookings.length}
                    </div>
                  </div>

                  {/* 3. إجمالي الخدمات */}
                  <div 
                    onClick={() => setActiveTab('bookings')}
                    className={`p-3 sm:p-4 rounded-2xl border text-center transition-all cursor-pointer group hover:scale-[1.02] ${
                      isDarkMode ? 'bg-black/40 border-white/10 hover:border-blue-500/40' : 'bg-white border-gray-200 hover:border-blue-500/50 shadow-sm'
                    }`}
                  >
                    <div className={`text-xs font-bold mb-1 ${tMuted}`}>
                      إجمالي الخدمات
                    </div>
                    <div className={`text-xl sm:text-3xl font-black font-mono ${isDarkMode ? 'text-blue-400' : 'text-blue-600'}`}>
                      {totalServices}
                    </div>
                  </div>
                </div>
              )}

              {/* Active Request Live Section */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className={`flex items-center gap-1.5 ${tMuted}`}>
                    <Activity className="w-4 h-4 text-[#F52B35]" />
                    <span>متابعة الطلب المباشر</span>
                  </span>
                  {!isInitialLoading && activeBookings.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('bookings')}
                      className="text-[#F52B35] hover:underline cursor-pointer"
                    >
                      عرض الكل ({activeBookings.length})
                    </button>
                  )}
                </div>

                {/* Loading Skeleton / No active request / Active request */}
                {isInitialLoading ? (
                  <div className={`p-5 rounded-2xl border space-y-3 animate-pulse ${tCard}`}>
                    <div className="flex items-center justify-between">
                      <div className={`h-4 w-36 rounded ${isDarkMode ? 'bg-white/10' : 'bg-gray-200'}`} />
                      <div className={`h-6 w-24 rounded-full ${isDarkMode ? 'bg-white/10' : 'bg-gray-200'}`} />
                    </div>
                    <div className={`h-14 w-full rounded-xl ${isDarkMode ? 'bg-white/5' : 'bg-gray-100'}`} />
                    <p className={`text-xs text-center ${tMuted}`}>جاري تحميل أحدث طلباتك من حسابك...</p>
                  </div>
                ) : !latestActiveBooking ? (
                  <div className={`p-6 sm:p-8 rounded-2xl border text-center space-y-3 ${tCard}`}>
                    <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center mx-auto ${
                      isDarkMode ? 'bg-white/5 border-white/10 text-gray-400' : 'bg-gray-100 border-gray-200 text-gray-500'
                    }`}>
                      <Clock className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className={`font-bold text-sm sm:text-base ${tText}`}>
                        لا يوجد طلب نشط الآن
                      </h4>
                      <p className={`text-xs mt-1 max-w-md mx-auto leading-relaxed ${tMuted}`}>
                        عند حاجتك للصيانة، أرسل طلبًا جديدًا وسنحفظه تلقائيًا في حسابك.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('new_booking')}
                      className="px-5 py-2.5 rounded-xl bg-[#F52B35] hover:bg-[#D11C25] text-white font-bold text-xs shadow-md transition-all cursor-pointer inline-flex items-center gap-2 active:scale-95"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>طلب صيانة</span>
                    </button>
                  </div>
                ) : (
                  // Active Request Live Tracking Card
                  <div className={`p-4 sm:p-5 rounded-2xl border transition-all space-y-3.5 ${
                    isDarkMode ? 'bg-black/50 border-[#F52B35]/40 shadow-lg shadow-[#F52B35]/5' : 'bg-white border-red-200 shadow-md'
                  }`}>
                    {(() => {
                      const stInfo = getStatusDetails(latestActiveBooking.status);
                      const bookingCode = latestActiveBooking.bookingId || `#${latestActiveBooking.id.slice(0, 7).toUpperCase()}`;

                      return (
                        <>
                          <div className={`flex items-start justify-between gap-2 border-b pb-2.5 ${tDivider}`}>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-[#F52B35] text-white text-[10px] font-black uppercase">
                                  طلب مباشر
                                </span>
                                <span className={`text-xs font-mono font-bold ${tSub}`}>
                                  {bookingCode}
                                </span>
                              </div>
                              <h5 className={`font-bold text-sm sm:text-base mt-1 ${tText}`}>
                                {latestActiveBooking.carMake ? `${latestActiveBooking.carMake} ` : ''}{latestActiveBooking.carModel || 'صيانة سيارة'} {latestActiveBooking.carYear ? `(${latestActiveBooking.carYear})` : ''}
                              </h5>
                              <span className="text-xs text-[#F52B35] font-semibold">
                                {latestActiveBooking.serviceType}
                              </span>
                            </div>

                            <span className={`px-2.5 py-1 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 ${stInfo.badgeClass}`}>
                              {stInfo.badgeText}
                            </span>
                          </div>

                          {/* 5-Step Progress */}
                          <div className={`p-3 rounded-xl border space-y-2 ${tInnerPanel}`}>
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span className={tMuted}>مرحلة العمل:</span>
                              <span className={`font-medium ${tText}`}>{stInfo.label}</span>
                            </div>

                            <div className="relative flex items-center justify-between pt-1 pb-1">
                              <div className={`absolute top-1/2 left-4 right-4 -translate-y-1/2 h-1 -z-0 ${isDarkMode ? 'bg-white/10' : 'bg-gray-200'}`} />
                              <div 
                                className="absolute top-1/2 right-4 -translate-y-1/2 h-1 bg-gradient-to-l from-[#F52B35] to-emerald-500 transition-all duration-700 -z-0"
                                style={{
                                  width: latestActiveBooking.status === 'in-progress' ? '75%' :
                                         latestActiveBooking.status === 'on_the_way' ? '50%' :
                                         latestActiveBooking.status === 'accepted' ? '25%' : '8%'
                                }}
                              />

                              {[
                                { step: 1, title: 'الاستلام' },
                                { step: 2, title: 'تم القبول' },
                                { step: 3, title: 'بالطريق' },
                                { step: 4, title: 'صيانة' },
                                { step: 5, title: 'جاهزة' }
                              ].map(st => {
                                const isDone = stInfo.step > st.step;
                                const isCurrent = stInfo.step === st.step;

                                return (
                                  <div key={st.step} className="relative z-10 flex flex-col items-center gap-1">
                                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                                      isDone ? 'bg-emerald-500 text-white' : isCurrent ? 'bg-[#F52B35] text-white ring-2 ring-[#F52B35]/40 animate-pulse' : (isDarkMode ? 'bg-neutral-800 text-gray-500' : 'bg-gray-200 text-gray-600')
                                    }`}>
                                      {isDone ? '✓' : st.step}
                                    </div>
                                    <span className={`text-[9px] font-bold ${isCurrent ? 'text-[#F52B35]' : tMuted}`}>
                                      {st.title}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setActiveTab('bookings')}
                              className={`text-xs font-bold flex items-center gap-1 cursor-pointer ${isDarkMode ? 'text-gray-300 hover:text-white' : 'text-gray-700 hover:text-black'}`}
                            >
                              <span>تفاصيل كرت الصيانة</span>
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>

                            <a
                              href={`https://api.whatsapp.com/send?phone=966546870807&text=${encodeURIComponent(
                                `السلام عليكم، أستفسر عن حالة طلبي رقم (${bookingCode}) للسيارة (${latestActiveBooking.carModel})`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>مراسلة العمليات</span>
                            </a>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* Registered Cars Quick Card */}
              <div className={`p-4 rounded-2xl border space-y-3 ${tCard}`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-bold flex items-center gap-1.5 ${tMuted}`}>
                    <Car className="w-4 h-4 text-[#F52B35]" />
                    <span>سياراتي المسجلة ({customer.cars?.length || 0})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('profile')}
                    className="text-xs text-[#F52B35] hover:underline font-bold cursor-pointer"
                  >
                    إدارة السيارات
                  </button>
                </div>

                {(!customer.cars || customer.cars.length === 0) ? (
                  <p className={`text-xs py-1 ${tMuted}`}>
                    لم تقم بإضافة سيارة بعد. يمكنك إضافتها لحجز الصيانة بنقرة واحدة!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {customer.cars.slice(0, 2).map(c => (
                      <div key={c.id} className={`p-2.5 rounded-xl border flex items-center justify-between ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-gray-50 border-gray-200'}`}>
                        <div className="min-w-0">
                          <div className={`text-xs font-bold truncate ${tText}`}>{c.make} {c.model}</div>
                          <div className={`text-[10px] ${tMuted}`}>{c.year} {c.plateNumber ? `• ${c.plateNumber}` : ''}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setNewReqCarModel(`${c.make} ${c.model} (${c.year})`);
                            setActiveTab('new_booking');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer shrink-0 ${
                            isDarkMode
                              ? 'bg-[#F52B35]/20 hover:bg-[#F52B35] text-[#FF414A] hover:text-white'
                              : 'bg-red-50 hover:bg-[#F52B35] text-red-700 hover:text-white border border-red-200'
                          }`}
                        >
                          طلب صيانة
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: طلباتي (My Requests)                                               */}
          {/* ========================================================================= */}
          {activeTab === 'bookings' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className={`text-sm font-bold flex items-center gap-2 ${tText}`}>
                    <span>طلبات الصيانة وكروت المتابعة</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  </h4>
                  <p className={`text-xs ${tMuted}`}>متابعة مراحل الصيانة، تعديل الموعد، وتقارير الفحص المعتمدة</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('new_booking')}
                  className="px-3 py-1.5 bg-[#F52B35] hover:bg-[#D11C25] text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-md cursor-pointer transition-all active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>طلب جديد</span>
                </button>
              </div>

              {isInitialLoading ? (
                <div className="space-y-3" aria-busy="true">
                  {[0, 1].map((idx) => (
                    <div key={idx} className={`p-5 rounded-2xl border space-y-3 animate-pulse ${tCard}`}>
                      <div className="flex items-center justify-between">
                        <div className={`h-4 w-40 rounded ${isDarkMode ? 'bg-white/10' : 'bg-gray-200'}`} />
                        <div className={`h-6 w-24 rounded-full ${isDarkMode ? 'bg-white/10' : 'bg-gray-200'}`} />
                      </div>
                      <div className={`h-20 w-full rounded-xl ${isDarkMode ? 'bg-white/5' : 'bg-gray-100'}`} />
                    </div>
                  ))}
                </div>
              ) : myBookings.length === 0 ? (
                <div className={`text-center py-10 border rounded-2xl p-6 space-y-3 ${tCard}`}>
                  <FileText className="w-12 h-12 text-[#F52B35]/60 mx-auto opacity-70" />
                  <h5 className={`font-bold text-sm ${tText}`}>لا توجد طلبات سابقة في حسابك</h5>
                  <p className={`text-xs max-w-md mx-auto leading-relaxed ${tMuted}`}>
                    عند إرسال طلب صيانة جديد سيظهر هنا كرت الصيانة الإلكتروني لمتابعة كافة المراحل لحظة بلحظة.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('new_booking')}
                    className="mt-2 px-5 py-2.5 bg-[#F52B35] hover:bg-[#D11C25] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-lg shadow-[#F52B35]/20 transition-all active:scale-95"
                  >
                    <Wrench className="w-4 h-4" />
                    <span>إرسال أول طلب صيانة لسيارتك الآن</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {myBookings.map((b) => {
                    const statusInfo = getStatusDetails(b.status);
                    const bookingCode = b.bookingId || `#${b.id.slice(0, 7).toUpperCase()}`;
                    const canModify = ['new', 'pending', 'accepted'].includes(String(b.status || '').toLowerCase());
                    const isUpdatingThis = updatingBookingId === b.id;
                    const formattedServiceDate = b.serviceDate
                      ? (typeof b.serviceDate === 'string'
                          ? b.serviceDate.slice(0, 10)
                          : new Date((b.serviceDate as any)?.toMillis ? (b.serviceDate as any).toMillis() : b.serviceDate).toLocaleDateString('ar-SA'))
                      : 'موعد فوري';

                    return (
                      <div 
                        key={b.id} 
                        className={`p-4 sm:p-5 rounded-2xl border transition-all space-y-4 ${
                          statusInfo.isLive
                            ? (isDarkMode ? 'border-[#F52B35]/40 shadow-xl shadow-[#F52B35]/5 bg-black/50' : 'border-red-200 shadow-md bg-white')
                            : tCard
                        }`}
                      >
                        {/* Card Header */}
                        <div className={`flex items-start justify-between gap-2 border-b pb-3 ${tDivider}`}>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded-md bg-[#F52B35] text-white text-[10px] font-black uppercase tracking-wider">
                                كرت صيانة
                              </span>
                              <span className={`text-xs font-mono font-bold ${tSub}`}>
                                {bookingCode}
                              </span>
                            </div>
                            <h5 className={`font-bold text-base mt-1 ${tText}`}>
                              {b.carMake || ''} {b.carModel || 'صيانة سيارة'} {b.carYear ? `(${b.carYear})` : ''}
                            </h5>
                          </div>

                          <span className={`px-3 py-1 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 ${statusInfo.badgeClass}`}>
                            {statusInfo.isLive && (
                              <span className="relative flex h-2 w-2">
                                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${statusInfo.pulseColor} opacity-75`}></span>
                                <span className={`relative inline-flex rounded-full h-2 w-2 ${statusInfo.pulseColor}`}></span>
                              </span>
                            )}
                            {statusInfo.badgeText}
                          </span>
                        </div>

                        {/* Visual 5-Step Pipeline Progress Tracker */}
                        <div className={`p-3 sm:p-4 rounded-xl border space-y-3 ${tInnerPanel}`}>
                          <div className="flex items-center justify-between text-[11px] font-bold">
                            <span className={tMuted}>مراحل إنجاز الصيانة:</span>
                            <span className={`font-medium ${tText}`}>{statusInfo.label}</span>
                          </div>

                          <div className="relative flex items-center justify-between pt-1 pb-1">
                            <div className={`absolute top-1/2 left-4 right-4 -translate-y-1/2 h-1 -z-0 ${isDarkMode ? 'bg-white/10' : 'bg-gray-200'}`} />
                            <div 
                              className="absolute top-1/2 right-4 -translate-y-1/2 h-1 bg-gradient-to-l from-[#F52B35] to-emerald-500 transition-all duration-700 -z-0"
                              style={{
                                width: b.status === 'cancelled' ? '0%' :
                                       b.status === 'completed' ? 'calc(100% - 32px)' :
                                       b.status === 'in-progress' ? '75%' :
                                       b.status === 'on_the_way' ? '50%' :
                                       b.status === 'accepted' ? '25%' : '8%'
                              }}
                            />

                            {[
                              { step: 1, title: 'الاستلام', icon: FileText },
                              { step: 2, title: 'تم القبول', icon: CheckCircle2 },
                              { step: 3, title: 'بالطريق', icon: Car },
                              { step: 4, title: 'فحص وصيانة', icon: Wrench },
                              { step: 5, title: 'جاهزة', icon: Sparkles }
                            ].map(st => {
                              const isDone = (statusInfo.step > st.step) || (b.status === 'completed');
                              const isCurrent = (statusInfo.step === st.step) && (b.status !== 'completed');
                              const Icon = st.icon;

                              return (
                                <div key={st.step} className="relative z-10 flex flex-col items-center gap-1">
                                  <div className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                                    isDone 
                                      ? 'bg-emerald-500 text-white font-bold shadow-md shadow-emerald-500/20' 
                                      : isCurrent
                                      ? 'bg-[#F52B35] text-white ring-4 ring-[#F52B35]/30 shadow-lg shadow-[#F52B35]/40 animate-pulse'
                                      : (isDarkMode ? 'bg-neutral-800 text-gray-400 border border-white/10' : 'bg-white text-gray-500 border border-gray-300')
                                  }`}>
                                    {isDone ? <Check className="w-4 h-4" /> : <Icon className="w-3.5 h-3.5" />}
                                  </div>
                                  <span className={`text-[10px] font-bold ${
                                    isCurrent ? 'text-[#F52B35] font-black' : isDone ? (isDarkMode ? 'text-emerald-400' : 'text-emerald-700') : tMuted
                                  }`}>
                                    {st.title}
                                  </span>
                                </div>
                              );
                            })}
                          </div>

                          <div className={`p-3 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5 ${
                            isDarkMode ? 'bg-white/5 border-white/10 text-gray-300' : 'bg-white border-gray-200 text-gray-700'
                          }`}>
                            <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-[#F52B35]" />
                            <div className="flex-1">
                              <p className={`font-bold text-[11px] mb-0.5 ${tText}`}>تحديث مباشر من فني DR.FIX:</p>
                              <p className="text-[11px] opacity-90">{statusInfo.desc}</p>
                            </div>
                          </div>
                        </div>

                        {/* Card Specifications Grid */}
                        <div className={`grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-xl border text-[11px] ${tSoftCard}`}>
                          <div>
                            <span className={`${tMuted} block text-[10px]`}>نوع الخدمة:</span>
                            <span className="font-bold text-[#F52B35]">{b.serviceType || 'صيانة متنقلة'}</span>
                          </div>
                          <div>
                            <span className={`${tMuted} block text-[10px]`}>الموقع / الحي:</span>
                            <span className={`font-bold flex items-center gap-1 ${tText}`}>
                              <MapPin className="w-3 h-3 text-[#F52B35] shrink-0" />
                              <span>{b.location || 'جدة'}</span>
                            </span>
                          </div>
                          <div>
                            <span className={`${tMuted} block text-[10px]`}>موعد الصيانة:</span>
                            <span className={`font-bold flex items-center gap-1 ${tSub}`}>
                              <Clock className={`w-3 h-3 shrink-0 ${tMuted}`} />
                              <span>
                                {formattedServiceDate}
                                {(b as any).serviceTimeSlot ? ` — ${(b as any).serviceTimeSlot}` : ''}
                              </span>
                            </span>
                          </div>
                          <div>
                            <span className={`${tMuted} block text-[10px]`}>هاتف التواصل:</span>
                            <span className={`font-bold font-mono ${tSub}`} dir="ltr">{b.customerPhone}</span>
                          </div>
                          {b.notes && (
                            <div className="col-span-2">
                              <span className={`${tMuted} block text-[10px]`}>ملاحظات ووصف المشكلة:</span>
                              <span className={`${tSub} block whitespace-pre-wrap break-words leading-relaxed`}>{b.notes}</span>
                            </div>
                          )}
                        </div>

                        {/* Customer Visual Inspection & Progress Report */}
                        <CustomerVisualReport record={b} isDarkMode={isDarkMode} />

                        {/* Inline Reschedule Form */}
                        {rescheduleBookingId === b.id && (
                          <form
                            onSubmit={(e) => handleRescheduleBooking(e, b)}
                            className={`p-3.5 rounded-xl border space-y-3 animate-fadeIn ${
                              isDarkMode ? 'bg-blue-500/10 border-blue-500/30' : 'bg-blue-50 border-blue-200'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className={`text-xs font-bold flex items-center gap-1.5 ${isDarkMode ? 'text-blue-300' : 'text-blue-900'}`}>
                                <Calendar className="w-3.5 h-3.5" />
                                <span>تعديل موعد الصيانة</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setRescheduleBookingId(null)}
                                className={`text-xs font-bold cursor-pointer ${tMuted}`}
                              >
                                إلغاء
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <label className={`text-[11px] font-bold block mb-1 ${tSub}`}>التاريخ الجديد *</label>
                                <input
                                  type="date"
                                  required
                                  min={new Date().toISOString().split('T')[0]}
                                  value={rescheduleDate}
                                  onChange={(e) => setRescheduleDate(e.target.value)}
                                  className={`w-full border rounded-xl px-3 py-2 text-xs outline-none focus:border-[#F52B35] ${tInput}`}
                                />
                              </div>
                              <div>
                                <label className={`text-[11px] font-bold block mb-1 ${tSub}`}>الفترة المفضلة</label>
                                <select
                                  value={rescheduleSlot}
                                  onChange={(e) => setRescheduleSlot(e.target.value)}
                                  className={`w-full border rounded-xl px-3 py-2 text-xs outline-none focus:border-[#F52B35] ${tInput}`}
                                >
                                  {PREFERRED_TIME_PERIODS.map((slot) => (
                                    <option key={slot} value={slot}>{slot}</option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            <button
                              type="submit"
                              disabled={isUpdatingThis}
                              className="w-full py-2 bg-[#F52B35] hover:bg-[#D11C25] text-white font-bold text-xs rounded-xl transition-all cursor-pointer disabled:opacity-50"
                            >
                              {isUpdatingThis ? 'جاري حفظ الموعد...' : 'حفظ الموعد الجديد'}
                            </button>
                          </form>
                        )}

                        {/* Inline Cancel Confirmation */}
                        {confirmCancelBookingId === b.id && (
                          <div className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 animate-fadeIn ${
                            isDarkMode ? 'bg-red-500/10 border-red-500/30 text-red-200' : 'bg-red-50 border-red-200 text-red-900'
                          }`}>
                            <span className="text-xs font-bold">هل أنت متأكد من إلغاء هذا الطلب؟</span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isUpdatingThis}
                                onClick={() => handleCancelBooking(b)}
                                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                {isUpdatingThis ? 'جاري الإلغاء...' : 'نعم، إلغاء الطلب'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelBookingId(null)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                  isDarkMode ? 'bg-white/10 text-gray-200' : 'bg-white border border-gray-300 text-gray-700'
                                }`}
                              >
                                تراجع
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Interactive Quick Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <a
                            href={`https://api.whatsapp.com/send?phone=966546870807&text=${encodeURIComponent(
                              `السلام عليكم DR.FIX، أستفسر عن حالة كرت الصيانة رقم (${bookingCode}) للسيارة (${b.carModel || 'السيارة'}) - الحالة الحالية: ${statusInfo.label}`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 min-w-[140px] py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>مراسلة العمليات والفني</span>
                          </a>

                          <a
                            href="tel:0546870807"
                            className={`py-2 px-3 border rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
                              isDarkMode
                                ? 'bg-white/10 hover:bg-white/15 border-white/15 text-white'
                                : 'bg-gray-100 hover:bg-gray-200 border-gray-300 text-gray-900'
                            }`}
                            title="اتصال هاتفي مباشر"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#F52B35]" />
                            <span className="hidden sm:inline">اتصال مباشر</span>
                          </a>

                          {canModify && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmCancelBookingId(null);
                                  setRescheduleBookingId(rescheduleBookingId === b.id ? null : b.id);
                                  setRescheduleDate(
                                    typeof b.serviceDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(b.serviceDate)
                                      ? b.serviceDate.slice(0, 10)
                                      : new Date().toISOString().split('T')[0]
                                  );
                                  setRescheduleSlot((b as any).serviceTimeSlot || 'أقرب وقت متاح');
                                }}
                                className={`py-2 px-3 border rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                                  isDarkMode
                                    ? 'bg-blue-500/15 hover:bg-blue-500/25 border-blue-500/30 text-blue-300'
                                    : 'bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-800'
                                }`}
                              >
                                <Calendar className="w-3.5 h-3.5" />
                                <span>تعديل الموعد</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setRescheduleBookingId(null);
                                  setConfirmCancelBookingId(confirmCancelBookingId === b.id ? null : b.id);
                                }}
                                className={`py-2 px-3 border rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                                  isDarkMode
                                    ? 'bg-red-500/10 hover:bg-red-500/20 border-red-500/30 text-red-300'
                                    : 'bg-red-50 hover:bg-red-100 border-red-200 text-red-700'
                                }`}
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>إلغاء الطلب</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: طلب جديد (New Request)                                             */}
          {/* ========================================================================= */}
          {activeTab === 'new_booking' && (
            <div className="space-y-4 animate-fadeIn">
              <div>
                <h4 className={`text-sm font-bold flex items-center gap-2 ${tText}`}>
                  <PlusCircle className="w-4 h-4 text-[#F52B35]" />
                  <span>طلب صيانة جديد ومباشر</span>
                </h4>
                <p className={`text-xs mt-0.5 ${tMuted}`}>
                  أرسل طلبك وسنحفظه تلقائياً في حسابك ونربطك فوراً بالفني الميداني في جدة
                </p>
              </div>

              {newReqSuccess ? (
                <div className={`p-8 text-center rounded-2xl border space-y-3 animate-fadeIn ${
                  isDarkMode ? 'bg-emerald-500/15 border-emerald-500/30' : 'bg-emerald-50 border-emerald-200'
                }`}>
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
                    isDarkMode ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h4 className={`font-bold text-base ${tText}`}>تم إرسال طلب الصيانة بنجاح!</h4>
                  <p className={`text-xs ${isDarkMode ? 'text-emerald-300' : 'text-emerald-800'}`}>
                    تم إنشاء كرت الصيانة الإلكتروني وحفظه في حسابك. جاري تحويلك إلى قائمة الطلبات...
                  </p>
                </div>
              ) : !customer.cars || customer.cars.length === 0 ? (
                <div className={`p-6 text-center rounded-2xl border space-y-3 animate-fadeIn ${
                  isDarkMode ? 'bg-white/[0.03] border-[#F52B35]/30' : 'bg-white border-red-200 shadow-sm'
                }`}>
                  <div className="w-12 h-12 rounded-2xl bg-[#F52B35]/15 border border-[#F52B35]/30 text-[#F52B35] flex items-center justify-center mx-auto">
                    <Car className="w-6 h-6" />
                  </div>
                  <h4 className={`font-bold text-base ${tText}`}>أضف سيارتك أولاً قبل حجز الموعد</h4>
                  <p className={`text-xs leading-relaxed max-w-sm mx-auto ${tSub}`}>
                    لتنظيم سجل الصيانة والتقارير المصورة لكل سيارة بدقة، يجب إضافة سيارتك في حسابك أولاً ثم حجز الموعد.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('profile');
                      setShowAddCarForm(true);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F52B35] hover:bg-red-700 text-white text-xs font-black transition-all cursor-pointer shadow-lg shadow-[#F52B35]/25"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة سيارتي الآن</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleCreateNewRequest} className="space-y-4">
                  {/* Select Registered Car (Mandatory from saved vehicles) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className={`text-xs font-bold block ${tSub}`}>
                        السيارة المسجلة *
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('profile');
                          setShowAddCarForm(true);
                        }}
                        className="text-[11px] font-bold text-[#F52B35] hover:underline cursor-pointer"
                      >
                        + إضافة سيارة أخرى
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {customer.cars.map(c => {
                        const label = `${c.make} ${c.model} (${c.year})`;
                        const isSel = newReqCarModel === label;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setNewReqCarModel(label)}
                            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                              isSel 
                                ? 'bg-[#F52B35] text-white border-[#F52B35] shadow-md shadow-[#F52B35]/25' 
                                : (isDarkMode ? 'bg-white/5 text-gray-300 border-white/10 hover:border-white/30' : 'bg-white text-gray-800 border-gray-300 hover:border-gray-400')
                            }`}
                          >
                            🚘 {c.make} {c.model} {c.year}
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      required
                      readOnly
                      value={newReqCarModel}
                      placeholder="اضغط على إحدى سياراتك أعلاه لاختيارها"
                      className={`w-full border rounded-xl px-4 py-2.5 text-xs outline-none cursor-not-allowed ${
                        isDarkMode ? 'bg-black/40 border-white/10 text-gray-200' : 'bg-gray-100 border-gray-300 text-gray-800'
                      }`}
                    />
                  </div>

                  {/* Service Type Selection */}
                  <div className="space-y-1.5">
                    <label className={`text-xs font-bold block ${tSub}`}>
                      نوع خدمة الصيانة *
                    </label>
                    <select
                      value={newReqServiceType}
                      onChange={e => setNewReqServiceType(e.target.value)}
                      className={`w-full border rounded-xl px-4 py-2.5 text-xs outline-none focus:border-[#F52B35] cursor-pointer ${tInput}`}
                    >
                      <option value="فحص وبرمجة كمبيوتر شامل">🔍 فحص وبرمجة كمبيوتر شامل وكشف الأعطال</option>
                      <option value="صيانة ميكانيكية متنقلة">🔧 صيانة ميكانيكية متنقلة عند موقعك</option>
                      <option value="فحص بطارية وكهرباء ودينمو">⚡ فحص وشحن بطارية ودينمو وكهرباء السيارة</option>
                      <option value="فحص شامل قبل الشراء">📋 فحص شامل ودقيق للسيارة قبل الشراء</option>
                      <option value="صيانة الفرامل ونظام التعليق">🛑 صيانة الفرامل (الأقمشة والهوبات) والتعليق</option>
                      <option value="صيانة دورية وتغيير زيوت وفلاتر">🛢️ صيانة دورية وسريعة وتغيير زيوت وفلاتر</option>
                      <option value="فحص حرارة وتهريب سوائل ورديتر">🌡️ فحص حرارة المحرك والرديتر ونظام التبريد</option>
                    </select>
                  </div>

                  {/* Location in Jeddah */}
                  <div className="space-y-1.5">
                    <label className={`text-xs font-bold block ${tSub}`}>
                      الحي أو الموقع بجدة *
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        value={newReqLocation}
                        onChange={e => setNewReqLocation(e.target.value)}
                        placeholder="مثال: حي الروضة، حي الصفا، حي الزهراء..."
                        className={`w-full border rounded-xl px-4 py-2.5 text-xs outline-none focus:border-[#F52B35] ${tInput}`}
                      />
                      <MapPin className="w-4 h-4 text-[#F52B35] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Notes / Problem Description */}
                  <div className="space-y-1.5">
                    <label className={`text-xs font-bold block ${tSub}`}>
                      وصف المشكلة أو ملاحظات إضافية (اختياري)
                    </label>
                    <textarea
                      rows={3}
                      value={newReqNotes}
                      onChange={e => setNewReqNotes(e.target.value)}
                      placeholder="اشرح أي صوت أو لمبة تحذير ظهرت في الطبلون..."
                      className={`w-full border rounded-xl px-4 py-2.5 text-xs outline-none focus:border-[#F52B35] resize-none ${tInput}`}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingNewReq}
                    className="w-full py-3 bg-gradient-to-r from-[#F52B35] to-[#D11C25] hover:from-[#FF414A] hover:to-[#E0242E] text-white font-bold text-sm rounded-xl transition-all cursor-pointer shadow-lg shadow-[#F52B35]/25 flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
                  >
                    {submittingNewReq ? (
                      <span>جاري إرسال الطلب وحفظه...</span>
                    ) : (
                      <>
                        <Wrench className="w-4 h-4" />
                        <span>إرسال طلب الصيانة الآن وحفظه في حسابي</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: الإشعارات (Notifications)                                          */}
          {/* ========================================================================= */}
          {activeTab === 'notifications' && (
            <div className="space-y-4 animate-fadeIn">
              <div>
                <h4 className={`text-sm font-bold flex items-center gap-2 ${tText}`}>
                  <Bell className="w-4 h-4 text-[#F52B35]" />
                  <span>إشعاراتي والتنبيهات المباشرة</span>
                </h4>
                <p className={`text-xs mt-0.5 ${tMuted}`}>
                  تحديثات حالة طلباتك ومواعيد الصيانة المعتمدة أولاً بأول — اضغط على أي إشعار لعرض التفاصيل الكاملة
                </p>
              </div>

              <div className="space-y-2.5">
                {/* 1. Welcome Notification */}
                <div className={`p-3.5 rounded-xl border flex items-start gap-3 ${tCard}`}>
                  <div className="w-8 h-8 rounded-lg bg-[#F52B35]/15 text-[#F52B35] flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className={`flex items-center justify-between gap-2 text-xs font-bold ${tText}`}>
                      <span>أهلاً بك في dr.fix لصيانة السيارات!</span>
                      <span className={`text-[10px] font-mono shrink-0 ${tMuted}`}>الآن</span>
                    </div>
                    <p className={`text-[11px] mt-1 leading-relaxed ${tSub}`}>
                      حسابك مفعل بنجاح. سنقوم بإرسال إشعارات فورية عن حالة الفني عند التوجه لموقعك، ومراحل الصيانة أولاً بأول.
                    </p>
                  </div>
                </div>

                {/* Loading Skeleton for notifications */}
                {isInitialLoading && (
                  <div className={`p-4 rounded-xl border space-y-2 animate-pulse ${tCard}`}>
                    <div className={`h-3.5 w-44 rounded ${isDarkMode ? 'bg-white/10' : 'bg-gray-200'}`} />
                    <div className={`h-3 w-full rounded ${isDarkMode ? 'bg-white/5' : 'bg-gray-100'}`} />
                  </div>
                )}

                {/* 2. Dynamic Expandable Notifications from customer's bookings */}
                {myBookings.map((b) => {
                  const isDone = b.status === 'completed';
                  const isOnWay = b.status === 'on_the_way';
                  const isInProg = b.status === 'in-progress';
                  const isAccepted = b.status === 'accepted';
                  const isCancelled = b.status === 'cancelled';
                  const isExpanded = expandedNotifId === b.id;
                  const fullCarTitle = `${b.carMake ? `${b.carMake} ` : ''}${b.carModel || 'سيارتك'}${b.carYear ? ` (${b.carYear})` : ''}`;

                  return (
                    <div 
                      key={b.id}
                      onClick={() => setExpandedNotifId(isExpanded ? null : b.id)}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer space-y-2 ${
                        isDarkMode
                          ? 'bg-black/40 border-white/10 hover:border-[#F52B35]/40'
                          : 'bg-white border-gray-200 hover:border-[#F52B35]/50 shadow-sm'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          isDone ? (isDarkMode ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-700') :
                          isOnWay ? (isDarkMode ? 'bg-purple-500/20 text-purple-400' : 'bg-purple-100 text-purple-700') :
                          isInProg ? (isDarkMode ? 'bg-orange-500/20 text-orange-400' : 'bg-orange-100 text-orange-700') :
                          isAccepted ? (isDarkMode ? 'bg-blue-500/20 text-blue-400' : 'bg-blue-100 text-blue-700') :
                          isCancelled ? (isDarkMode ? 'bg-red-500/20 text-red-400' : 'bg-red-100 text-red-700') :
                          (isDarkMode ? 'bg-white/10 text-gray-300' : 'bg-gray-100 text-gray-700')
                        }`}>
                          {isDone ? <Check className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className={`flex items-start justify-between gap-2 text-xs font-bold ${tText}`}>
                            <span className="break-words leading-snug">طلب الصيانة: {fullCarTitle}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className={`text-[10px] font-mono ${tMuted}`}>
                                {b.bookingId || `#${b.id.slice(0, 6)}`}
                              </span>
                              {isExpanded ? <ChevronUp className={`w-3.5 h-3.5 ${tMuted}`} /> : <ChevronDown className={`w-3.5 h-3.5 ${tMuted}`} />}
                            </div>
                          </div>
                          <p className={`text-[11px] mt-1 leading-relaxed ${tSub}`}>
                            {isDone ? 'اكتملت الصيانة بنجاح وتم توثيق تفاصيل الطلب في سجل حسابك.' :
                             isOnWay ? 'الفني في الطريق الآن لموقعك في جدة! يرجى إبقاء الهاتف متاحاً.' :
                             isInProg ? 'يقوم الفني الآن بأعمال الفحص والصيانة الميدانية.' :
                             isAccepted ? 'تم قبول طلبك واعتماد موعد الصيانة من إدارة العمليات.' :
                             isCancelled ? 'تم إلغاء هذا الطلب.' :
                             'تم استلام طلبك وهو قيد المراجعة السريعة.'}
                          </p>
                        </div>
                      </div>

                      {isExpanded && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`pt-2.5 mt-1 border-t space-y-2 text-[11px] animate-fadeIn ${tDivider}`}
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            <div>
                              <span className={`${tMuted} font-bold`}>الخدمة: </span>
                              <span className={tText}>{b.serviceType || 'صيانة متنقلة'}</span>
                            </div>
                            <div>
                              <span className={`${tMuted} font-bold`}>الموقع: </span>
                              <span className={tText}>{b.location || 'جدة'}</span>
                            </div>
                            {(b.serviceDate || (b as any).serviceTimeSlot) && (
                              <div className="sm:col-span-2">
                                <span className={`${tMuted} font-bold`}>الموعد: </span>
                                <span className={tText}>
                                  {typeof b.serviceDate === 'string' ? b.serviceDate.slice(0, 10) : 'موعد فوري'}
                                  {(b as any).serviceTimeSlot ? ` — ${(b as any).serviceTimeSlot}` : ''}
                                </span>
                              </div>
                            )}
                            {b.notes && (
                              <div className="sm:col-span-2">
                                <span className={`${tMuted} font-bold`}>الملاحظات: </span>
                                <span className={`${tSub} whitespace-pre-wrap break-words`}>{b.notes}</span>
                              </div>
                            )}
                          </div>
                          <div className="pt-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => setActiveTab('bookings')}
                              className="px-3 py-1.5 rounded-lg bg-[#F52B35] hover:bg-[#D11C25] text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              <span>عرض كرت الصيانة</span>
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 5: حسابي (My Account / Profile & Cars)                                */}
          {/* ========================================================================= */}
          {activeTab === 'profile' && (
            <div className="space-y-6 animate-fadeIn">
              {/* Profile Details Form */}
              <form onSubmit={handleSaveProfile} className="space-y-3.5">
                <div>
                  <h4 className={`text-sm font-bold mb-0.5 ${tText}`}>بيانات الحساب الشخصي</h4>
                  <p className={`text-xs ${tMuted}`}>تحديث الاسم وبيانات الاتصال لتسهيل وصول الفني</p>
                </div>

                <div>
                  <label className={`text-xs font-bold block mb-1 ${tSub}`}>الاسم الكريم</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    className={`w-full border rounded-xl px-4 py-2.5 text-xs outline-none focus:border-[#F52B35] ${tInput}`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className={`text-xs font-bold ${tSub}`}>رقم الجوال</label>
                    {!customer.googleUid && (
                      <span className={`text-[10px] font-bold flex items-center gap-1 ${isDarkMode ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        <CheckCircle2 className="w-3 h-3" />
                        <span>موثق برمز التحقق</span>
                      </span>
                    )}
                  </div>
                  <input
                    type="tel"
                    value={editPhone}
                    readOnly={!customer.googleUid}
                    onChange={e => setEditPhone(e.target.value)}
                    placeholder="05XXXXXXXX"
                    dir="ltr"
                    className={`w-full border rounded-xl px-4 py-2.5 text-xs outline-none focus:border-[#F52B35] text-right font-mono read-only:opacity-75 ${tInput}`}
                  />
                  <span className={`text-[10px] mt-1 block ${tMuted}`}>رقم الجوال المرتبط بحسابك وسياراتك وسجل صياناتك</span>
                </div>

                <div>
                  <label className={`text-xs font-bold block mb-1 ${tSub}`}>البريد الإلكتروني</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={e => setEditEmail(e.target.value)}
                    placeholder="example@gmail.com"
                    dir="ltr"
                    className={`w-full border rounded-xl px-4 py-2.5 text-xs outline-none focus:border-[#F52B35] text-right ${tInput}`}
                  />
                </div>

                <div>
                  <label className={`text-xs font-bold block mb-1 ${tSub}`}>العنوان الافتراضي في جدة</label>
                  <input
                    type="text"
                    value={editAddress}
                    onChange={e => setEditAddress(e.target.value)}
                    placeholder="مثال: حي الروضة، شارع الكيال"
                    className={`w-full border rounded-xl px-4 py-2.5 text-xs outline-none focus:border-[#F52B35] ${tInput}`}
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-5 py-2.5 bg-[#F52B35] hover:bg-[#D11C25] text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-50"
                  >
                    {savingProfile ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                  </button>
                </div>
              </form>

              {/* Cars Management Section */}
              <div className={`pt-4 border-t space-y-3 ${tDivider}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className={`text-sm font-bold ${tText}`}>إدارة سياراتي</h4>
                    <p className={`text-xs ${tMuted}`}>السيارات المحفوظة في ملفك للصيانة السريعة</p>
                  </div>
                  {!showAddCarForm && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddCarForm(true);
                        setNewCarYearError(null);
                      }}
                      className="px-3 py-1.5 bg-[#F52B35] hover:bg-[#D11C25] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة سيارة</span>
                    </button>
                  )}
                </div>

                {/* Add Car Form */}
                {showAddCarForm && (
                  <form onSubmit={handleSaveNewCar} noValidate className={`p-4 rounded-2xl border space-y-3 animate-fadeIn ${
                    isDarkMode ? 'bg-black/60 border-[#F52B35]/30' : 'bg-white border-red-200 shadow-sm'
                  }`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className={`text-xs font-bold flex items-center gap-1.5 ${isDarkMode ? 'text-[#FF414A]' : 'text-red-700'}`}>
                        <Car className="w-4 h-4" />
                        إضافة سيارة جديدة
                      </span>
                      <button 
                        type="button" 
                        onClick={() => {
                          setShowAddCarForm(false);
                          setNewCarYearError(null);
                        }}
                        className={`text-xs cursor-pointer ${isDarkMode ? 'text-gray-400 hover:text-white' : 'text-gray-600 hover:text-black'}`}
                      >
                        إلغاء
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={`text-[11px] block mb-1 font-bold ${tMuted}`}>الشركة المصنعة *</label>
                        <input
                          type="text"
                          required
                          value={newMake}
                          onChange={e => setNewMake(e.target.value)}
                          placeholder="تويوتا، مازدا، نيسان..."
                          className={`w-full border rounded-xl px-3 py-2 text-xs outline-none focus:border-[#F52B35] ${tInput}`}
                        />
                      </div>
                      <div>
                        <label className={`text-[11px] block mb-1 font-bold ${tMuted}`}>الموديل *</label>
                        <input
                          type="text"
                          required
                          value={newModel}
                          onChange={e => setNewModel(e.target.value)}
                          placeholder="كامري، CX9، باترول..."
                          className={`w-full border rounded-xl px-3 py-2 text-xs outline-none focus:border-[#F52B35] ${tInput}`}
                        />
                      </div>
                      <div>
                        <label className={`text-[11px] block mb-1 font-bold ${tMuted}`}>سنة الصنع ({MIN_CAR_YEAR}–{getMaxCarYear()}) *</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={newYear}
                          onChange={e => {
                            const val = e.target.value;
                            setNewYear(val);
                            if (newCarYearError) {
                              const chk = validateCarYear(val, 'ar');
                              setNewCarYearError(chk.valid ? null : (chk.error || null));
                            }
                          }}
                          placeholder="2024"
                          aria-invalid={Boolean(newCarYearError)}
                          className={`w-full border rounded-xl px-3 py-2 text-xs outline-none focus:border-[#F52B35] ${tInput} ${
                            newCarYearError ? 'border-red-500 ring-1 ring-red-500/40' : ''
                          }`}
                        />
                        {newCarYearError && (
                          <p className="text-[11px] text-red-500 font-bold mt-1">{newCarYearError}</p>
                        )}
                      </div>
                      <div>
                        <label className={`text-[11px] block mb-1 font-bold ${tMuted}`}>رقم اللوحة</label>
                        <input
                          type="text"
                          value={newPlate}
                          onChange={e => setNewPlate(e.target.value)}
                          placeholder="أ ب ج 1234"
                          className={`w-full border rounded-xl px-3 py-2 text-xs outline-none focus:border-[#F52B35] ${tInput}`}
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={addingCar}
                      className="w-full py-2.5 bg-[#F52B35] hover:bg-[#D11C25] text-white font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {addingCar ? 'جاري الحفظ...' : 'حفظ السيارة في حسابي'}
                    </button>
                  </form>
                )}

                {/* Cars List */}
                {(!customer.cars || customer.cars.length === 0) ? (
                  <div className={`text-center py-6 border rounded-2xl p-4 ${tSoftCard}`}>
                    <Car className={`w-10 h-10 mx-auto mb-2 opacity-50 ${tMuted}`} />
                    <p className={`text-xs ${tMuted}`}>لم تقم بإضافة أي سيارة حتى الآن.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {customer.cars.map(car => (
                      <div 
                        key={car.id} 
                        className={`p-3 rounded-2xl border flex flex-col justify-between gap-2.5 ${tCard}`}
                      >
                        {editingCarId === car.id ? (
                          <form onSubmit={(e) => handleSaveEditCar(e, car.id)} noValidate className="space-y-2.5 animate-fadeIn">
                            <div className="flex items-center justify-between">
                              <span className={`text-[11px] font-bold ${isDarkMode ? 'text-[#FF414A]' : 'text-red-700'}`}>تعديل بيانات السيارة</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCarId(null);
                                  setEditCarYearError(null);
                                }}
                                className={`text-[11px] cursor-pointer ${tMuted}`}
                              >
                                إلغاء
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                required
                                value={editCarMake}
                                onChange={(e) => setEditCarMake(e.target.value)}
                                placeholder="الشركة المصنعة"
                                className={`w-full border rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-[#F52B35] ${tInput}`}
                              />
                              <input
                                type="text"
                                required
                                value={editCarModel}
                                onChange={(e) => setEditCarModel(e.target.value)}
                                placeholder="الموديل"
                                className={`w-full border rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-[#F52B35] ${tInput}`}
                              />
                              <div className="col-span-2 sm:col-span-1">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={editCarYear}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setEditCarYear(val);
                                    if (editCarYearError) {
                                      const chk = validateCarYear(val, 'ar');
                                      setEditCarYearError(chk.valid ? null : (chk.error || null));
                                    }
                                  }}
                                  placeholder={`سنة (${MIN_CAR_YEAR}–${getMaxCarYear()})`}
                                  className={`w-full border rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-[#F52B35] ${tInput} ${
                                    editCarYearError ? 'border-red-500 ring-1 ring-red-500/40' : ''
                                  }`}
                                />
                              </div>
                              <input
                                type="text"
                                value={editCarPlate}
                                onChange={(e) => setEditCarPlate(e.target.value)}
                                placeholder="رقم اللوحة"
                                className={`w-full border rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-[#F52B35] ${tInput}`}
                              />
                            </div>
                            {editCarYearError && (
                              <p className="text-[11px] text-red-500 font-bold">{editCarYearError}</p>
                            )}
                            <button
                              type="submit"
                              disabled={savingEditCar}
                              className="w-full py-1.5 bg-[#F52B35] hover:bg-[#D11C25] text-white font-bold text-xs rounded-lg transition-all cursor-pointer disabled:opacity-50"
                            >
                              {savingEditCar ? 'جاري الحفظ...' : 'حفظ التعديل'}
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="p-2 rounded-xl bg-[#F52B35]/10 border border-[#F52B35]/20 text-[#F52B35] shrink-0">
                                <Car className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <h5 className={`font-bold text-xs truncate ${tText}`}>{car.make} {car.model}</h5>
                                <span className={`text-[10px] ${tMuted}`}>موديل {car.year} {car.plateNumber ? `• ${car.plateNumber}` : ''}</span>
                              </div>
                            </div>

                            {confirmDeleteCarId === car.id ? (
                              <div className="flex items-center gap-1 shrink-0 animate-fadeIn">
                                <button
                                  type="button"
                                  disabled={deletingCar}
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    setDeletingCar(true);
                                    await removeCar(car.id);
                                    setDeletingCar(false);
                                    setConfirmDeleteCarId(null);
                                  }}
                                  className="px-2 py-0.5 bg-red-600 hover:bg-red-700 text-white rounded text-[10px] font-bold cursor-pointer"
                                >
                                  {deletingCar ? '...' : 'تأكيد'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCarId(null)}
                                  className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                                    isDarkMode ? 'bg-white/10 text-gray-300' : 'bg-gray-200 text-gray-700'
                                  }`}
                                >
                                  إلغاء
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => startEditCar(car)}
                                  className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                                    isDarkMode ? 'text-gray-400 hover:text-blue-400' : 'text-gray-500 hover:text-blue-600'
                                  }`}
                                  title="تعديل السيارة"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCarId(car.id)}
                                  className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                                    isDarkMode ? 'text-gray-400 hover:text-red-400' : 'text-gray-500 hover:text-red-600'
                                  }`}
                                  title="حذف السيارة"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Logout Button */}
              <div className={`pt-2 border-t ${tDivider}`}>
                <button
                  type="button"
                  onClick={logout}
                  className={`w-full py-2.5 border rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    isDarkMode
                      ? 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/20'
                      : 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200'
                  }`}
                >
                  <LogOut className="w-4 h-4" />
                  <span>تسجيل الخروج من الحساب</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ========================================================================= */}
        {/* Bottom Dock Navigation: الرئيسية | طلباتي | طلب جديد | الإشعارات | حسابي | داكن */}
        {/* ========================================================================= */}
        <div className={`absolute bottom-0 inset-x-0 border-t ${
          isDarkMode ? 'bg-[#090B0E]/95 border-white/10' : 'bg-white/95 border-gray-200'
        } backdrop-blur-xl px-2 py-1.5 pb-safe z-30 shadow-2xl`}>
          <div className="flex items-center justify-around gap-1 max-w-lg mx-auto">
            {/* 1. الرئيسية */}
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`flex-1 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all cursor-pointer min-h-[46px] active:scale-95 ${
                activeTab === 'overview'
                  ? (isDarkMode ? 'bg-[#F52B35]/15 text-[#FF414A] font-bold border border-[#F52B35]/30' : 'bg-red-50 text-red-700 font-bold border border-red-200')
                  : (isDarkMode ? 'text-gray-400 hover:text-white' : 'text-gray-600 hover:text-gray-900')
              }`}
            >
              <LayoutDashboard className="w-4 h-4 mb-0.5" />
              <span className="text-[10px] truncate">الرئيسية</span>
            </button>

            {/* 2. طلباتي */}
            <button
              type="button"
              onClick={() => setActiveTab('bookings')}
              className={`flex-1 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all cursor-pointer min-h-[46px] relative active:scale-95 ${
                activeTab === 'bookings'
                  ? (isDarkMode ? 'bg-[#F52B35]/15 text-[#FF414A] font-bold border border-[#F52B35]/30' : 'bg-red-50 text-red-700 font-bold border border-red-200')
                  : (isDarkMode ? 'text-gray-400 hover:text-white' : 'text-gray-600 hover:text-gray-900')
              }`}
            >
              <div className="relative">
                <FileText className="w-4 h-4 mb-0.5" />
                {hasLoadedBookings && myBookings.length > 0 && (
                  <span className="absolute -top-1.5 -right-2 px-1 bg-[#F52B35] text-white text-[8px] font-black rounded-full min-w-[14px] h-[14px] flex items-center justify-center">
                    {myBookings.length}
                  </span>
                )}
              </div>
              <span className="text-[10px] truncate">طلباتي</span>
            </button>

            {/* 3. طلب جديد (Center Highlighted Button) */}
            <button
              type="button"
              onClick={() => setActiveTab('new_booking')}
              className={`flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all cursor-pointer min-h-[46px] active:scale-95 ${
                activeTab === 'new_booking'
                  ? 'bg-[#F52B35] text-white shadow-lg shadow-[#F52B35]/30 font-bold'
                  : (isDarkMode ? 'bg-[#F52B35]/20 text-[#FF414A] hover:bg-[#F52B35] hover:text-white font-bold' : 'bg-red-50 text-red-700 hover:bg-[#F52B35] hover:text-white font-bold border border-red-200')
              }`}
            >
              <PlusCircle className="w-4 h-4 mb-0.5" />
              <span className="text-[10px] truncate">طلب جديد</span>
            </button>

            {/* 4. الإشعارات */}
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className={`flex-1 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all cursor-pointer min-h-[46px] relative active:scale-95 ${
                activeTab === 'notifications'
                  ? (isDarkMode ? 'bg-[#F52B35]/15 text-[#FF414A] font-bold border border-[#F52B35]/30' : 'bg-red-50 text-red-700 font-bold border border-red-200')
                  : (isDarkMode ? 'text-gray-400 hover:text-white' : 'text-gray-600 hover:text-gray-900')
              }`}
            >
              <div className="relative">
                <Bell className="w-4 h-4 mb-0.5" />
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#F52B35] animate-ping" />
              </div>
              <span className="text-[10px] truncate">الإشعارات</span>
            </button>

            {/* 5. حسابي */}
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`flex-1 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all cursor-pointer min-h-[46px] active:scale-95 ${
                activeTab === 'profile'
                  ? (isDarkMode ? 'bg-[#F52B35]/15 text-[#FF414A] font-bold border border-[#F52B35]/30' : 'bg-red-50 text-red-700 font-bold border border-red-200')
                  : (isDarkMode ? 'text-gray-400 hover:text-white' : 'text-gray-600 hover:text-gray-900')
              }`}
            >
              <User className="w-4 h-4 mb-0.5" />
              <span className="text-[10px] truncate">حسابي</span>
            </button>

            {/* 6. داكن / فاتح (Theme Button) */}
            <button
              type="button"
              onClick={toggleTheme}
              className={`flex-1 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all cursor-pointer min-h-[46px] active:scale-95 ${
                isDarkMode ? 'text-amber-300 hover:bg-white/5' : 'text-amber-600 hover:bg-gray-100'
              }`}
              title={isDarkMode ? 'التحويل للوضع الفاتح' : 'التحويل للوضع الداكن'}
            >
              {isDarkMode ? <Moon className="w-4 h-4 mb-0.5" /> : <Sun className="w-4 h-4 mb-0.5" />}
              <span className="text-[10px] truncate">{isDarkMode ? 'داكن' : 'فاتح'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

// =========================================================================
// Header Action Button for Public Navbar
// =========================================================================
export const CustomerNavButton: React.FC<{ isMobile?: boolean; onAction?: () => void }> = ({ isMobile, onAction }) => {
  const { customer, setIsAuthOpen, setIsPortalOpen } = useCustomer();
  const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';

  const handleOpen = () => {
    if (onAction) onAction();
    if (customer) {
      setIsPortalOpen(true);
    } else {
      setIsAuthOpen(true);
    }
  };

  if (customer) {
    return (
      <button
        onClick={handleOpen}
        className={
          isMobile
            ? "w-full py-2.5 px-4 rounded-xl bg-brand-red/10 border border-brand-red/30 text-white font-bold text-xs flex items-center justify-between gap-2 cursor-pointer"
            : "flex items-center gap-2 px-3 py-1.5 rounded-full bg-neutral-900/90 hover:bg-neutral-800 border border-brand-red/40 hover:border-brand-red text-white text-xs font-bold transition-all cursor-pointer group shadow-sm shadow-brand-red/10 whitespace-nowrap shrink-0"
        }
        title={customer.name || (isEn ? "My Profile & Maintenance Card" : "ملفي الشخصي وسياراتي وكرت الصيانة")}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="relative shrink-0">
            {customer.photoURL ? (
              <img 
                src={customer.photoURL} 
                alt={customer.name} 
                className="w-5 h-5 rounded-full object-cover border border-brand-red/50" 
                referrerPolicy="no-referrer" 
              />
            ) : (
              <div className="w-5 h-5 rounded-full bg-brand-red flex items-center justify-center text-[10px] text-white shrink-0 font-black shadow-inner">
                {customer.name?.charAt(0) || <User className="w-3 h-3" />}
              </div>
            )}
            <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
          </div>
          <span className={isMobile ? "text-gray-100 leading-tight" : "max-w-[175px] xl:max-w-[220px] truncate text-gray-200 group-hover:text-white leading-tight"}>
            {customer.name}
          </span>
        </div>
        <span className="text-[10px] text-brand-red font-bold flex items-center gap-0.5 group-hover:underline shrink-0">
          <UserCheck className="w-3 h-3" />
          <span>{isEn ? "My Account" : "حسابي"}</span>
        </span>
      </button>
    );
  }

  return (
    <button
      onClick={handleOpen}
      className={
        isMobile
          ? "w-full py-2.5 px-4 rounded-xl bg-white/5 border border-white/10 text-gray-200 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer hover:bg-white/10"
          : "flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 hover:text-white text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
      }
    >
      <User className="w-3.5 h-3.5 text-brand-red shrink-0" />
      <span>{isEn ? "Sign In" : "تسجيل دخول"}</span>
    </button>
  );
};
