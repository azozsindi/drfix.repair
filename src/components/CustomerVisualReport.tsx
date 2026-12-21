import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Camera, 
  Clock, 
  CheckCircle2, 
  ShieldCheck, 
  Car, 
  Wrench, 
  ZoomIn, 
  X, 
  Share2, 
  Sparkles,
  ChevronDown,
  ChevronUp,
  Play,
  Film,
  ExternalLink
} from 'lucide-react';
import { MaintenanceRecord, ServiceStepLog, ServiceStepPhoto } from '../types';
import { InspectionVideoPlayer } from './InspectionVideoPlayer';
import { useScrollLock } from '../lib/scrollLock';

interface CustomerVisualReportProps {
  record: MaintenanceRecord;
  className?: string;
  isDarkMode?: boolean;
}

export const CustomerVisualReport: React.FC<CustomerVisualReportProps> = ({
  record,
  className = '',
  isDarkMode = true
}) => {
  const [isOpen, setIsOpen] = useState(true);
  const [lightboxMedia, setLightboxMedia] = useState<{ 
    url: string; 
    videoUrl?: string; 
    mediaType?: 'image' | 'video'; 
    caption?: string; 
    title?: string 
  } | null>(null);

  // Prevent background scrolling when customer views photo or video lightbox
  useScrollLock(!!lightboxMedia);

  const steps: ServiceStepLog[] = record.serviceSteps || [];
  
  // Filter only customer-visible steps (internal/private steps are hidden)
  const visibleSteps = steps.filter(step => step.isInternalOnly !== true && step.isCustomerVisible !== false);

  // Filter only customer-visible photos & videos
  const customerVisiblePhotos: { photo: ServiceStepPhoto; stepTitle: string; stepKey: string; time: string }[] = [];
  
  visibleSteps.forEach(step => {
    (step.photos || []).forEach(photo => {
      if (photo.isInternalOnly !== true && photo.isCustomerVisible !== false) {
        customerVisiblePhotos.push({
          photo,
          stepTitle: step.title,
          stepKey: step.stepKey,
          time: step.recordedAt ? new Date(step.recordedAt).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }) : ''
        });
      }
    });
  });

  if (visibleSteps.length === 0 && customerVisiblePhotos.length === 0) {
    return null; // Don't clutter if no steps are logged yet
  }

  const hasVideos = customerVisiblePhotos.some(
    p => p.photo.mediaType === 'video' || !!p.photo.videoUrl || p.photo.caption?.includes('فيديو')
  );

  // Calculate progress percent
  const getProgressPercent = () => {
    if (record.status === 'completed') return 100;
    if (record.status === 'in-progress') return 75;
    if (record.status === 'on_the_way') return 45;
    if (record.status === 'accepted') return 25;
    return 10;
  };

  return (
    <div className={`mt-4 pt-4 border-t ${isDarkMode ? 'border-white/10' : 'border-gray-200'} ${className}`}>
      {/* Header Accordion Bar */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between p-3 rounded-2xl border transition-all text-right cursor-pointer ${
          isDarkMode
            ? 'bg-gradient-to-r from-brand-red/15 via-white/5 to-white/5 border-brand-red/25 hover:border-brand-red/40'
            : 'bg-red-50/70 border-red-200 hover:border-brand-red/50'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-brand-red/20 border border-brand-red/30 flex items-center justify-center text-brand-red shrink-0">
            {hasVideos ? <Film className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
          </div>
          <div>
            <div className={`text-xs font-bold flex items-center gap-1.5 ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>
              <span>تقرير الصيانة المصور والفيديو الميداني</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-brand-red text-white">
                {customerVisiblePhotos.length} {hasVideos ? 'عناصر وفيديو' : 'صور'}
              </span>
            </div>
            <p className={`text-[10px] mt-0.5 ${isDarkMode ? 'text-gray-400' : 'text-gray-600'}`}>
              توثيق شفاف بالفيديو والصور لكل خطوة وقطعة غيار تم فحصها أو استبدالها
            </p>
          </div>
        </div>

        <div className={`flex items-center gap-2 ${isDarkMode ? 'text-gray-400' : 'text-gray-600'}`}>
          <span className="text-[11px] font-bold text-brand-red hidden sm:inline">
            {isOpen ? 'إخفاء التفاصيل' : 'عرض التقرير والصور'}
          </span>
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {/* Accordion Content */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden space-y-4 pt-4"
          >
            {/* Progress Bar */}
            <div className={`p-3.5 rounded-2xl border space-y-2 ${isDarkMode ? 'bg-black/30 border-white/5' : 'bg-gray-50 border-gray-200'}`}>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className={isDarkMode ? 'text-gray-300' : 'text-gray-700'}>مرحلة التنفيذ الحالية:</span>
                <span className={isDarkMode ? 'text-emerald-400' : 'text-emerald-700'}>
                  {record.status === 'completed' ? 'تم اكتمال الصيانة بنجاح 🏁' :
                   record.status === 'in-progress' ? 'جاري العمل والصيانة 🔧' :
                   record.status === 'on_the_way' ? 'الفني في الطريق إليك 🚗' :
                   'تم اعتماد الحجز وجاري التجهيز ✅'}
                </span>
              </div>
              <div className={`w-full h-2 rounded-full overflow-hidden ${isDarkMode ? 'bg-white/10' : 'bg-gray-200'}`}>
                <div 
                  className="h-full bg-gradient-to-r from-brand-red to-emerald-500 transition-all duration-500 rounded-full"
                  style={{ width: `${getProgressPercent()}%` }}
                />
              </div>
              {record.assignedStaffName && (
                <div className={`text-[11px] flex items-center gap-1 pt-1 ${isDarkMode ? 'text-gray-400' : 'text-gray-600'}`}>
                  <Wrench className="w-3 h-3 text-brand-red" />
                  <span>الفني المعتمد والمشرف: <b className={isDarkMode ? 'text-gray-200' : 'text-gray-900'}>{record.assignedStaffName}</b></span>
                </div>
              )}
            </div>

            {/* Photos & Videos Gallery */}
            {customerVisiblePhotos.length > 0 && (
              <div className="space-y-2">
                <div className={`text-xs font-bold flex items-center justify-between ${isDarkMode ? 'text-gray-300' : 'text-gray-800'}`}>
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-brand-red" />
                    <span>توثيق الفحص والصيانة الميدانية (صور وفيديو):</span>
                  </span>
                  {hasVideos && (
                    <span className="text-[10px] text-brand-red font-medium flex items-center gap-1">
                      <Play className="w-3 h-3 fill-current" />
                      يتضمن فيديو معاينة
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {customerVisiblePhotos.map((item, idx) => {
                    const isVideo = item.photo.mediaType === 'video' || !!item.photo.videoUrl || item.photo.caption?.includes('فيديو') || item.stepTitle?.includes('فيديو');
                    
                    return (
                      <div
                        key={item.photo.id || idx}
                        onClick={() => setLightboxMedia({ 
                          url: item.photo.url, 
                          videoUrl: item.photo.videoUrl, 
                          mediaType: isVideo ? 'video' : 'image', 
                          caption: item.photo.caption, 
                          title: item.stepTitle 
                        })}
                        className="group relative aspect-video bg-black rounded-xl overflow-hidden border border-white/10 cursor-pointer shadow-sm hover:border-brand-red/60 transition-all"
                      >
                        <img 
                          src={item.photo.url} 
                          alt={item.photo.caption || item.stepTitle} 
                          className="w-full h-full object-cover transition-transform group-hover:scale-105"
                          loading="lazy"
                        />
                        
                        {/* Video Play Overlay Indicator */}
                        {isVideo && (
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                            <div className="w-9 h-9 rounded-full bg-brand-red text-white flex items-center justify-center shadow-lg group-hover:scale-115 transition-transform">
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            </div>
                            <span className="absolute top-1.5 left-1.5 bg-brand-red/90 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow">
                              فيديو 🎥
                            </span>
                          </div>
                        )}

                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2 justify-between">
                          <span className="text-[10px] text-white truncate max-w-[80%]">
                            {item.photo.caption || item.stepTitle}
                          </span>
                          {isVideo ? (
                            <Play className="w-3.5 h-3.5 text-white shrink-0 fill-current" />
                          ) : (
                            <ZoomIn className="w-3.5 h-3.5 text-white shrink-0" />
                          )}
                        </div>
                        <div className="absolute top-1.5 right-1.5 bg-black/70 backdrop-blur-sm px-1.5 py-0.5 rounded text-[9px] text-gray-200 font-medium">
                          {item.time || item.stepTitle}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Steps Timeline Details */}
            {visibleSteps.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className={`text-xs font-bold ${isDarkMode ? 'text-gray-300' : 'text-gray-800'}`}>سجل الخطوات والملاحظات:</div>
                <div className="space-y-2">
                  {visibleSteps.map((step, idx) => {
                    const stepTime = step.recordedAt ? new Date(step.recordedAt).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }) : '';
                    return (
                      <div key={step.id || idx} className={`p-3 rounded-xl border space-y-1.5 text-xs ${isDarkMode ? 'bg-white/5 border-white/5' : 'bg-gray-50 border-gray-200'}`}>
                        <div className={`flex items-center justify-between font-bold ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>
                          <span className="flex items-center gap-1.5">
                            {step.photos?.some(p => p.mediaType === 'video' || p.videoUrl) ? (
                              <Film className="w-3.5 h-3.5 text-brand-red shrink-0" />
                            ) : null}
                            <span>{step.title}</span>
                          </span>
                          <span className={`text-[10px] font-normal font-mono ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>{stepTime}</span>
                        </div>
                        {step.estimatedArrival && (
                          <div className={`text-[11px] font-semibold flex items-center gap-1 px-2.5 py-1 rounded-lg border ${isDarkMode ? 'text-indigo-300 bg-indigo-500/10 border-indigo-500/20' : 'text-indigo-800 bg-indigo-50 border-indigo-200'}`}>
                            <span>⏱️ المدة المتوقعة للوصول:</span>
                            <span>{step.estimatedArrival}</span>
                          </div>
                        )}
                        {step.note && (
                          <p className={`text-[11px] leading-relaxed pt-0.5 whitespace-pre-line ${isDarkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                            {step.note}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full screen Photo / Video Lightbox Modal */}
      <AnimatePresence>
        {lightboxMedia && (
          <div 
            onClick={() => setLightboxMedia(null)}
            className="fixed inset-0 z-60 bg-black/95 flex items-center justify-center p-2.5 sm:p-4 backdrop-blur-md overscroll-contain"
          >
            <div className="relative max-w-3xl w-full max-h-[92dvh] sm:max-h-[90vh] flex flex-col items-center justify-center" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setLightboxMedia(null)}
                className="absolute -top-12 left-0 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors cursor-pointer"
                title="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Video or Image Renderer */}
              {lightboxMedia.mediaType === 'video' || lightboxMedia.videoUrl ? (
                <InspectionVideoPlayer
                  videoUrl={lightboxMedia.videoUrl || lightboxMedia.url}
                  poster={lightboxMedia.url.startsWith('data:image') ? lightboxMedia.url : undefined}
                  title={lightboxMedia.title || 'فيديو معاينة وفحص السيارة 🎥'}
                  caption={lightboxMedia.caption}
                  onClose={() => setLightboxMedia(null)}
                  allowReupload={false}
                />
              ) : (
                <>
                  <img 
                    src={lightboxMedia.url} 
                    alt={lightboxMedia.caption || 'صورة الصيانة'} 
                    className="max-w-full max-h-[80vh] object-contain rounded-2xl border border-white/15 shadow-2xl"
                  />
                  {(lightboxMedia.title || lightboxMedia.caption) && (
                    <div className="mt-3 text-center space-y-0.5 max-w-xl">
                      {lightboxMedia.title && <div className="text-white text-sm font-bold">{lightboxMedia.title}</div>}
                      {lightboxMedia.caption && <div className="text-gray-300 text-xs">{lightboxMedia.caption}</div>}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
