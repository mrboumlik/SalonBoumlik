import React, { useState, useEffect } from 'react';
import {
  Camera,
  Plus,
  Heart,
  X,
  CheckCircle2,
  Eye,
  Instagram,
  ExternalLink,
  Scissors,
} from 'lucide-react';
import { INITIAL_GALLERY, TEAM_MEMBERS } from '../data/barbershopData';
import { GalleryItem } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { safeStorageGet, safeStorageSet } from '../utils/safeBrowser';
import { pickLang } from '../utils/i18n';
import { ModalPortal } from './ModalPortal';

interface GallerySectionProps {
  onOpenBooking?: () => void;
}

export const GallerySection: React.FC<GallerySectionProps> = ({ onOpenBooking }) => {
  const { lang, t } = useLanguage();

  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>(() => {
    try {
      const stored = safeStorageGet('salon_boumlik_gallery_v1', 'local');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error(e);
    }
    return INITIAL_GALLERY;
  });

  const [activeCategory, setActiveCategory] = useState<
    'all' | 'fades' | 'beards' | 'skincare' | 'vip'
  >('all');
  const [selectedPhoto, setSelectedPhoto] = useState<GalleryItem | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<'fades' | 'beards' | 'skincare' | 'vip'>('fades');
  const [newBarber, setNewBarber] = useState('Salon Boumlik');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [successToast, setSuccessToast] = useState(false);

  useEffect(() => {
    try {
      safeStorageSet('salon_boumlik_gallery_v1', JSON.stringify(galleryItems), 'local');
    } catch (e) {
      console.error(e);
    }
  }, [galleryItems]);

  const handleLike = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setGalleryItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, likes: (item.likes || 0) + 1 } : item))
    );
    setSelectedPhoto((prev) =>
      prev && prev.id === id ? { ...prev, likes: (prev.likes || 0) + 1 } : prev
    );
  };

  const handleAddPhoto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newImageUrl.trim()) return;

    const newItem: GalleryItem = {
      id: `gal-${Date.now()}`,
      title: {
        fr: newTitle.trim() || 'Réalisation Salon Boumlik',
        ar: newTitle.trim() || 'إبداع صالون بومليك',
        en: newTitle.trim() || 'Salon Boumlik Craft',
        amz: newTitle.trim() || 'ⵜⴰⵡⵓⵔⵉ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ',
        es: newTitle.trim() || 'Estilo Salon Boumlik',
        zh: newTitle.trim() || 'Salon Boumlik 作品',
        pt: newTitle.trim() || 'Estilo Salon Boumlik',
        de: newTitle.trim() || 'Salon Boumlik Stil',
        hi: newTitle.trim() || 'सैलून बौमलिक स्टाइल',
      },
      category: newCategory,
      barberName: newBarber,
      imageUrl: newImageUrl.trim(),
      date: new Date().getFullYear().toString(),
      likes: 1,
    };

    setGalleryItems([newItem, ...galleryItems]);
    setSuccessToast(true);
    setTimeout(() => {
      setSuccessToast(false);
      setIsAddModalOpen(false);
      setNewTitle('');
      setNewImageUrl('');
    }, 1200);
  };

  const filteredItems = galleryItems.filter((item) => {
    if (activeCategory === 'all') return true;
    return item.category === activeCategory;
  });

  const categories: { id: 'all' | 'fades' | 'beards' | 'skincare' | 'vip'; label: string }[] = [
    { id: 'all', label: t.galleryCategoryAll },
    { id: 'fades', label: t.galleryCategoryFades },
    { id: 'beards', label: t.galleryCategoryBeards },
    { id: 'skincare', label: t.galleryCategorySkincare },
    { id: 'vip', label: t.galleryCategoryVip },
  ];

  const getCategoryLabel = (cat: GalleryItem['category']) => {
    if (cat === 'fades') {
      return pickLang(lang, {
        ar: 'قص وتدريج',
        fr: 'Coupe & Dégradé',
        amz: 'ⵜⴰⴽⵔⴹⴰ',
        en: 'Haircut & Fade',
        es: 'Corte y Degradado',
        zh: '剪发与渐变',
        pt: 'Corte & Degradê',
        de: 'Haarschnitt & Fade',
        hi: 'हेयरकट और फेड',
      });
    }
    if (cat === 'beards') {
      return pickLang(lang, {
        ar: 'تشذيب اللحية',
        fr: 'Barbe & Rasage',
        amz: 'ⵜⴰⵎⴰⵔⵜ',
        en: 'Beard Sculpting',
        es: 'Barba',
        zh: '胡须造型',
        pt: 'Barba & Navalha',
        de: 'Bartpflege & Rasur',
        hi: 'दाढ़ी सेटिंग',
      });
    }
    if (cat === 'skincare') {
      return pickLang(lang, {
        ar: 'العناية بالوجه',
        fr: 'Soin du Visage',
        amz: 'ⵓⴷⵎ',
        en: 'Facial Care',
        es: 'Cuidado Facial',
        zh: '面部护理',
        pt: 'Cuidados Faciais',
        de: 'Gesichtspflege',
        hi: 'फेशियल केयर',
      });
    }
    return 'VIP';
  };

  return (
    <section
      id="gallery"
      className="py-8 sm:py-12 bg-[#FAF9F6] dark:bg-[#0B0C10] relative transition-colors"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-6 sm:space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2.5 max-w-2xl text-center md:text-start">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs font-bold text-amber-700 dark:text-amber-400">
              <Camera className="w-3.5 h-3.5" />
              <span>{t.navGallery}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 dark:text-white font-display tracking-tight">
              {pickLang(lang, {
                ar: 'معرض أعمالنا وإبداعاتنا',
                fr: 'Nos Réalisations & Galerie',
                amz: 'ⵜⴰⵙⴽⴰⵍⴰ ⵏ ⵜⵉⵡⵓⵔⵉⵡⵉⵏ ⵏⵏⵖ',
                en: 'Our Work & Grooming Gallery',
                es: 'Galería de Trabajos y Cortes',
                zh: '作品与造型画廊',
                pt: 'Galeria de Trabalhos',
                de: 'Galerie & Schnitte',
                hi: 'हमारे कार्य और गैलरी',
              })}
            </h1>

            <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-300 font-body leading-relaxed">
              {t.gallerySubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center md:justify-end gap-2.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-stone-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-amber-800 dark:text-amber-300 border border-stone-200 dark:border-zinc-700 text-xs font-bold flex items-center gap-2 shadow-2xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{t.addPhotoBtn}</span>
            </button>

            {onOpenBooking && (
              <button
                type="button"
                onClick={onOpenBooking}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
              >
                <Scissors className="w-4 h-4" />
                <span>
                  {pickLang(lang, {
                    ar: 'احجز موعدك الآن',
                    fr: 'Réserver maintenant',
                    amz: 'ⵃⵊⵣ ⴰⵙⵉⵀⵍ',
                    en: 'Book Appointment',
                    es: 'Reservar ahora',
                    zh: '立即预约',
                    pt: 'Reservar agora',
                    de: 'Jetzt buchen',
                    hi: 'अभी बुक करें',
                  })}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Official Instagram Banner */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 text-center sm:text-start">
            <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center text-amber-700 dark:text-amber-400 flex-shrink-0">
              <Instagram className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">
                {t.galleryInstagramBannerTitle}
              </p>
              <span className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold mt-0.5 inline-block">
                @SalonBoumlik • Taroudant
              </span>
            </div>
          </div>

          <a
            href="https://www.instagram.com/salonboumlik"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors flex-shrink-0 cursor-pointer"
          >
            <Instagram className="w-4 h-4" />
            <span>{t.galleryInstagramBannerBtn}</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80" />
          </a>
        </div>

        {/* Category Filter Tabs (Clean Crisp Borders, Horizontal Scroll on Mobile) */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar scroll-smooth">
          {categories.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer flex-shrink-0 border ${
                  active
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400 shadow-2xs'
                    : 'bg-white dark:bg-[#13151B] text-stone-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white border-stone-200 dark:border-zinc-800 hover:border-stone-300 dark:hover:border-zinc-700'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Responsive Photo Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {filteredItems.map((item) => {
            const localizedTitle = item.title[lang] || item.title.fr;

            return (
              <article
                key={item.id}
                onClick={() => setSelectedPhoto(item)}
                className="group relative rounded-2xl overflow-hidden bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 hover:border-amber-500/60 transition-all duration-200 shadow-2xs cursor-pointer flex flex-col"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100 dark:bg-zinc-950">
                  <img
                    src={item.imageUrl}
                    alt={localizedTitle}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent opacity-75 group-hover:opacity-90 transition-opacity" />

                  <div className="absolute top-3 end-3 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={(e) => handleLike(item.id, e)}
                      className="px-2.5 py-1 rounded-lg bg-white/95 dark:bg-zinc-950/90 text-rose-600 dark:text-rose-400 border border-stone-200/80 dark:border-zinc-800 flex items-center gap-1 text-[11px] font-bold transition-transform active:scale-90 shadow-xs cursor-pointer"
                    >
                      <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                      <span className="tabular-nums">{item.likes || 0}</span>
                    </button>
                  </div>

                  <div className="absolute bottom-3 inset-x-3 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-white group-hover:text-amber-300 transition-colors line-clamp-1">
                        {localizedTitle}
                      </h2>
                      <span className="text-[11px] text-zinc-200">
                        {getCategoryLabel(item.category)}
                      </span>
                    </div>

                    <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shadow-md flex-shrink-0">
                      <Eye className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Lightbox Modal */}
      {selectedPhoto && (
        <ModalPortal>
          <div
            onClick={() => setSelectedPhoto(null)}
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 sb-modal-backdrop animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111318] border border-stone-200 dark:border-zinc-800 rounded-3xl max-w-3xl w-full overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-150"
            >
              <button
                type="button"
                onClick={() => setSelectedPhoto(null)}
                aria-label={pickLang(lang, {
                  ar: 'إغلاق',
                  fr: 'Fermer',
                  amz: 'ⵇⵇⵏ',
                  en: 'Close',
                  es: 'Cerrar',
                  zh: '关闭',
                  pt: 'Fechar',
                  de: 'Schließen',
                  hi: 'बंद करें',
                })}
                className="absolute top-3.5 end-3.5 z-10 p-2 text-stone-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white rounded-xl bg-white/95 dark:bg-zinc-900/95 border border-stone-200 dark:border-zinc-800 cursor-pointer shadow-sm"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="relative max-h-[70vh] bg-stone-950 flex items-center justify-center overflow-hidden">
                <img
                  src={selectedPhoto.imageUrl}
                  alt={selectedPhoto.title[lang] || selectedPhoto.title.fr}
                  className="max-h-[70vh] w-auto max-w-full object-contain"
                />
              </div>

              <div className="p-4 sm:p-5 bg-white dark:bg-[#111318] border-t border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] text-amber-700 dark:text-amber-400 font-bold uppercase tracking-wider">
                    Salon Boumlik • {getCategoryLabel(selectedPhoto.category)}
                  </span>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                    {selectedPhoto.title[lang] || selectedPhoto.title.fr}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={(e) => handleLike(selectedPhoto.id, e)}
                  className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-rose-600 dark:text-rose-400 border border-stone-200 dark:border-zinc-700 flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                >
                  <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                  <span className="tabular-nums">{selectedPhoto.likes || 0}</span>
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Add Photo Modal */}
      {isAddModalOpen && (
        <ModalPortal>
          <div
            onClick={() => setIsAddModalOpen(false)}
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 sb-modal-backdrop animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111318] border border-stone-200 dark:border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative"
            >
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                aria-label={pickLang(lang, {
                  ar: 'إغلاق',
                  fr: 'Fermer',
                  amz: 'ⵇⵇⵏ',
                  en: 'Close',
                  es: 'Cerrar',
                  zh: '关闭',
                  pt: 'Fechar',
                  de: 'Schließen',
                  hi: 'बंद करें',
                })}
                className="absolute top-4 end-4 p-2 text-stone-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white rounded-xl bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="text-center mb-5">
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto mb-2">
                  <Camera className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white font-display">
                  {t.addPhotoBtn}
                </h3>
                <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                  {pickLang(lang, {
                    ar: 'إضافة صورة لعمل جديد بمعرض صالون بومليك',
                    fr: 'Ajoutez une nouvelle photo de coiffure au portfolio',
                    amz: 'ⵔⵏⵓ ⵜⴰⵡⵍⴰⴼⵜ ⵜⴰⵎⴰⵢⵏⵓⵜ ⵖⵔ ⵜⵙⴽⴰⵍⴰ',
                    en: 'Add a new haircut photo to the salon showcase',
                    es: 'Añade una nueva foto a la galería',
                    zh: '向沙龙展示画廊添加新发型照片',
                    pt: 'Adicione uma nova foto de corte à galeria',
                    de: 'Neues Haarschnitt-Foto zur Galerie hinzufügen',
                    hi: 'सैलून गैलरी में नई हेयरकट फ़ोटो जोड़ें',
                  })}
                </p>
              </div>

              {successToast ? (
                <div className="text-center py-6 space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto animate-bounce" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {pickLang(lang, {
                      ar: 'تمت إضافة الصورة بنجاح !',
                      fr: 'Photo ajoutée avec succès !',
                      amz: 'ⵜⵜⵓⵔⵏⴰ ⵜⵡⵍⴰⴼⵜ !',
                      en: 'Photo added successfully!',
                      es: '¡Foto añadida con éxito!',
                      zh: '照片添加成功！',
                      pt: 'Foto adicionada com sucesso!',
                      de: 'Foto erfolgreich hinzugefügt!',
                      hi: 'फ़ोटो सफलतापूर्वक जोड़ी गई!',
                    })}
                  </h4>
                </div>
              ) : (
                <form onSubmit={handleAddPhoto} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                      {pickLang(lang, {
                        ar: 'عنوان العمل أو الستايل',
                        fr: 'Titre ou description du style',
                        amz: 'ⴰⵣⵡⵍ ⵏ ⵜⵡⵓⵔⵉ',
                        en: 'Style Title or Description',
                        es: 'Título del corte',
                        zh: '造型标题或描述',
                        pt: 'Título ou descrição do estilo',
                        de: 'Titel oder Beschreibung des Styles',
                        hi: 'स्टाइल शीर्षक या विवरण',
                      })}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Taper fade"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      className="w-full bg-stone-50 dark:bg-zinc-950 text-xs text-slate-900 dark:text-zinc-100 px-3 py-2.5 rounded-xl border border-stone-200 dark:border-zinc-800 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                        {pickLang(lang, {
                          ar: 'التصنيف',
                          fr: 'Catégorie',
                          amz: 'ⴰⵏⴰⵡ',
                          en: 'Category',
                          es: 'Categoría',
                          zh: '分类',
                          pt: 'Categoria',
                          de: 'Kategorie',
                          hi: 'श्रेणी',
                        })}
                      </label>
                      <select
                        value={newCategory}
                        onChange={(e) => setNewCategory(e.target.value as any)}
                        className="w-full bg-stone-50 dark:bg-zinc-950 text-xs text-slate-900 dark:text-zinc-100 px-3 py-2.5 rounded-xl border border-stone-200 dark:border-zinc-800 focus:outline-none focus:border-amber-500"
                      >
                        <option value="fades">{t.galleryCategoryFades}</option>
                        <option value="beards">{t.galleryCategoryBeards}</option>
                        <option value="skincare">{t.galleryCategorySkincare}</option>
                        <option value="vip">{t.galleryCategoryVip}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                        {pickLang(lang, {
                          ar: 'الحلاق المنفذ',
                          fr: 'Barbier',
                          amz: 'ⴰⵎⴽⵔⴰⴹ',
                          en: 'Barber',
                          es: 'Barbero',
                          zh: '理发师',
                          pt: 'Barbeiro',
                          de: 'Barbier',
                          hi: 'नाई',
                        })}
                      </label>
                      <select
                        value={newBarber}
                        onChange={(e) => setNewBarber(e.target.value)}
                        className="w-full bg-stone-50 dark:bg-zinc-950 text-xs text-slate-900 dark:text-zinc-100 px-3 py-2.5 rounded-xl border border-stone-200 dark:border-zinc-800 focus:outline-none focus:border-amber-500"
                      >
                        {TEAM_MEMBERS.map((b) => (
                          <option key={b.id} value={b.name.fr}>
                            {b.name[lang] || b.name.fr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                      {pickLang(lang, {
                        ar: 'رابط الصورة (URL)',
                        fr: 'URL de la photo',
                        amz: 'ⴰⵣⴷⴰⵢ ⵏ ⵜⵡⵍⴰⴼⵜ',
                        en: 'Photo URL',
                        es: 'URL de la imagen',
                        zh: '照片链接 (URL)',
                        pt: 'URL da foto',
                        de: 'Foto-URL',
                        hi: 'फ़ोटो URL',
                      })}
                    </label>
                    <input
                      type="url"
                      required
                      placeholder="https://..."
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      className="w-full bg-stone-50 dark:bg-zinc-950 text-xs text-slate-900 dark:text-zinc-100 px-3 py-2.5 rounded-xl border border-stone-200 dark:border-zinc-800 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs shadow-sm transition-colors cursor-pointer"
                  >
                    {pickLang(lang, {
                      ar: 'نشر في المعرض',
                      fr: 'Publier dans la galerie',
                      amz: 'ⵙⵉⴼⵖ ⴳ ⵜⵙⴽⴰⵍⴰ',
                      en: 'Publish to Gallery',
                      es: 'Publicar en la galería',
                      zh: '发布到画廊',
                      pt: 'Publicar na galeria',
                      de: 'In Galerie veröffentlichen',
                      hi: 'गैलरी में प्रकाशित करें',
                    })}
                  </button>
                </form>
              )}
            </div>
          </div>
        </ModalPortal>
      )}
    </section>
  );
};
