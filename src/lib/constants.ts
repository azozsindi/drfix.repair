import { Timestamp } from 'firebase/firestore';
import { GalleryItem } from '../types';

export const STATIC_GALLERY: GalleryItem[] = [
  { id: 'g1', title: 'صيانة محركات', titleEn: 'Engine Maintenance', imageUrl: 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&q=80&w=1000', category: 'صيانة', categoryEn: 'Maintenance', createdAt: Timestamp.now() },
  { id: 'g2', title: 'فحص كمبيوتر', titleEn: 'Computer Diagnostics', imageUrl: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&q=80&w=1000', category: 'صيانة', categoryEn: 'Diagnostics', createdAt: Timestamp.now() },
  { id: 'g3', title: 'تعديل بودي', titleEn: 'Body Repair', imageUrl: 'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&q=80&w=1000', category: 'سمكرة', categoryEn: 'Bodywork', createdAt: Timestamp.now() },
  { id: 'g4', title: 'تلميع ساطع', titleEn: 'Deep Detailing', imageUrl: 'https://images.unsplash.com/photo-1520340356584-f9917d1eea6f?auto=format&fit=crop&q=80&w=1000', category: 'تلميع', categoryEn: 'Detailing', createdAt: Timestamp.now() },
];

