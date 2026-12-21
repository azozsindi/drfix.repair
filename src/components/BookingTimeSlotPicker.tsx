import React, { useMemo } from 'react';
import { 
  Calendar, 
  CheckCircle2, 
  CalendarDays,
  CalendarCheck
} from 'lucide-react';
import { 
  getUpcomingDatePresets, 
  formatArabicDateFriendly
} from '../lib/bookingSlots';
import { MaintenanceRecord } from '../types';

export interface BookingTimeSlotPickerProps {
  selectedDate?: string;
  selectedTimeSlot?: string;
  selectedSlot?: string;
  isImmediate?: boolean;
  onDateChange?: (dateStr: string) => void;
  onSelectDate?: (dateStr: string) => void;
  onTimeSlotChange?: (slotLabel: string) => void;
  onSelectSlot?: (slotLabel: string) => void;
  onImmediateChange?: (immediate: boolean) => void;
  onToggleImmediate?: (immediate: boolean) => void;
  existingBookings?: MaintenanceRecord[];
  lang?: 'ar' | 'en';
}

export const BookingTimeSlotPicker: React.FC<BookingTimeSlotPickerProps> = ({
  selectedDate,
  selectedTimeSlot,
  selectedSlot,
  isImmediate = false,
  onDateChange,
  onSelectDate,
  onTimeSlotChange,
  onSelectSlot,
  onImmediateChange,
  onToggleImmediate,
  existingBookings = [],
  lang = 'ar'
}) => {
  const isAr = lang === 'ar';
  const datePresets = useMemo(() => getUpcomingDatePresets(), []);

  // Safe unified handlers
  const handleDateChange = (dateStr: string) => {
    onDateChange?.(dateStr);
    onSelectDate?.(dateStr);
  };

  const handleSlotChange = (slotLabel: string) => {
    onTimeSlotChange?.(slotLabel);
    onSelectSlot?.(slotLabel);
    const immediate = slotLabel === 'أقرب وقت متاح' || slotLabel === 'Earliest available';
    onImmediateChange?.(immediate);
    onToggleImmediate?.(immediate);
  };

  // Active values
  const activeDate = selectedDate || datePresets[0]?.dateStr || '';
  const activeSlot = selectedTimeSlot || selectedSlot || '';

  const timePeriods = useMemo(() => [
    {
      valueAr: 'الفترة الصباحية (9 ص – 12 ظ)',
      valueEn: 'Morning (9 AM – 12 PM)',
      subAr: '9:00 ص – 12:00 ظ',
      subEn: '9:00 AM – 12:00 PM'
    },
    {
      valueAr: 'فترة الظهيرة (12 ظ – 4 م)',
      valueEn: 'Afternoon (12 PM – 4 PM)',
      subAr: '12:00 ظ – 4:00 م',
      subEn: '12:00 PM – 4:00 PM'
    },
    {
      valueAr: 'الفترة المسائية (4 م – 9 م)',
      valueEn: 'Evening (4 PM – 9 PM)',
      subAr: '4:00 م – 9:00 م',
      subEn: '4:00 PM – 9:00 PM'
    },
    {
      valueAr: 'أقرب وقت متاح',
      valueEn: 'Earliest available',
      subAr: 'تنسيق مباشر بعد التأكيد',
      subEn: 'Coordinated after confirmation'
    }
  ], []);

  // Formatted Arabic date for display
  const friendlyDate = useMemo(() => {
    return formatArabicDateFriendly(activeDate);
  }, [activeDate]);

  return (
    <div className="space-y-4 bg-gradient-to-b from-white/[0.07] to-white/[0.03] border border-white/10 rounded-2xl p-3 xs:p-4 sm:p-5 text-start shadow-xl" dir={isAr ? 'rtl' : 'ltr'}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-red/20 border border-brand-red/30 flex items-center justify-center text-brand-red shrink-0 shadow-inner">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm sm:text-base font-bold text-white">
                {isAr ? 'موعد وفترة تقديم الخدمة' : 'Service Date & Preferred Time'}
              </h4>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
                {isAr ? 'متاح طوال الأسبوع' : 'Available All Week'}
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              {isAr ? 'اختر اليوم والفترة المناسبة، ويؤكد الفني ساعة الوصول الدقيقة بعد استلام الطلب.' : 'Pick your preferred day and time window; the technician confirms exact arrival time after booking.'}
            </p>
          </div>
        </div>
      </div>

      {/* Date Selector Tabs */}
      <div className="space-y-4 animate-fadeIn">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-gray-200 flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-brand-red" />
              <span>{isAr ? 'اختر يوم الزيارة:' : 'Select Visit Date:'}</span>
            </label>
            <span className="text-[11px] text-gray-300 font-mono bg-black/50 px-2.5 py-1 rounded-lg border border-white/10">
              {friendlyDate || activeDate}
            </span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-1.5 sm:gap-2">
            {datePresets.map((preset) => {
              const isSelected = activeDate === preset.dateStr;
              return (
                <button
                  key={preset.dateStr}
                  type="button"
                  onClick={() => handleDateChange(preset.dateStr)}
                  className={`p-2 sm:p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 sm:gap-1 min-h-[58px] sm:min-h-[64px] active:scale-95 touch-manipulation select-none ${
                    isSelected
                      ? 'bg-brand-red border-brand-red text-white shadow-lg shadow-brand-red/30 scale-[1.02] ring-1 ring-white/30'
                      : 'bg-black/40 border-white/10 text-gray-300 hover:bg-white/10 hover:border-white/20 active:bg-white/10'
                  }`}
                >
                  <span className={`text-[11px] sm:text-xs font-bold leading-tight ${isSelected ? 'text-white' : 'text-gray-200'}`}>
                    {preset.label}
                  </span>
                  <span className={`text-[10px] sm:text-[11px] font-mono leading-none ${isSelected ? 'text-white/90 font-bold' : 'text-gray-400'}`}>
                    {preset.sublabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferred Time Period Selector */}
        <div className="space-y-2 pt-1 border-t border-white/10">
          <div className="flex items-center justify-between flex-wrap gap-1 pt-2">
            <label className="text-xs font-bold text-gray-200">
              {isAr ? 'الفترة الزمنية المفضلة:' : 'Preferred Time Window:'}
            </label>
            <span className="text-[11px] text-gray-400">
              {isAr ? 'يُنسّق وقت الوصول الدقيق بعد تأكيد الطلب' : 'Exact arrival hour confirmed after booking'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {timePeriods.map((period) => {
              const label = isAr ? period.valueAr : period.valueEn;
              const isSelected = activeSlot === period.valueAr || activeSlot === period.valueEn;
              return (
                <button
                  key={period.valueAr}
                  type="button"
                  onClick={() => handleSlotChange(label)}
                  className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 min-h-[54px] active:scale-95 ${
                    isSelected
                      ? 'bg-brand-red/20 border-brand-red text-white shadow-md shadow-brand-red/20'
                      : 'bg-black/40 border-white/10 text-gray-300 hover:bg-white/10 hover:border-white/20'
                  }`}
                >
                  <span className="text-[11px] font-bold leading-tight">
                    {isAr ? period.valueAr.split(' (')[0] : period.valueEn.split(' (')[0]}
                  </span>
                  <span className="text-[10px] text-gray-400 leading-tight">
                    {isAr ? period.subAr : period.subEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Summary Card */}
        <div className="mt-2 p-3.5 sm:p-4 rounded-xl bg-gradient-to-r from-brand-red/15 via-black/80 to-black/90 border border-brand-red/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-red/20 border border-brand-red/40 flex items-center justify-center text-brand-red shrink-0">
              <CalendarCheck className="w-5 h-5 text-brand-red" />
            </div>
            <div>
              <div className="text-[11px] text-gray-400 font-medium">
                {isAr ? 'الموعد المختار للزيارة والفحص:' : 'Selected Appointment Schedule:'}
              </div>
              <div className="text-sm sm:text-base font-bold text-white flex items-center gap-2 flex-wrap mt-0.5">
                <span className="text-white">{friendlyDate || activeDate}</span>
                {activeSlot && (
                  <span className="text-xs px-2 py-0.5 rounded-lg bg-brand-red/20 border border-brand-red/40 text-red-200 font-bold">
                    {activeSlot}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold shrink-0 self-stretch sm:self-auto justify-center">
            <CheckCircle2 className="w-4 h-4" />
            <span>{isAr ? 'التأكيد النهائي عبر الفني' : 'Final Time Confirmed by Tech'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
