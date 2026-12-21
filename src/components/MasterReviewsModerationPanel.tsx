import React, { useMemo, useState } from 'react';
import {
  Star,
  Trash2,
  Search,
  UserX,
  Users,
  MessageSquare,
  AlertTriangle,
  MapPin,
  Scissors,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { CustomerReview } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { deleteBarberReview } from '../utils/reviewsStore';
import { useBarberRoster } from '../utils/barberRosterStore';
import { getMergedBarbers, useBarberProfiles } from '../utils/barberProfileStore';
import { showToast } from '../utils/notifications';
import { ModalPortal } from './ModalPortal';
import { ClearableSearchInput } from './SearchInputBar';
import { matchesClientSearch } from '../utils/searchMatch';
import { formatDateDMY, formatDateTimeDMY, useTimeFormatMode } from '../utils/dateFormat';

interface MasterReviewsModerationPanelProps {
  reviews: CustomerReview[];
}

export const MasterReviewsModerationPanel: React.FC<
  MasterReviewsModerationPanelProps
> = ({ reviews }) => {
  const { lang, isRtl } = useLanguage();
  useTimeFormatMode();
  const barberRoster = useBarberRoster();
  const barberProfiles = useBarberProfiles();
  const mergedBarbers = useMemo(
    () => getMergedBarbers(barberProfiles, barberRoster),
    [barberProfiles, barberRoster]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<
    'all' | 'five' | 'low' | 'anonymous'
  >('all');
  const [deleteTarget, setDeleteTarget] = useState<CustomerReview | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const stats = useMemo(() => {
    const total = reviews.length;
    const avg =
      total > 0
        ? (
            reviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) / total
          ).toFixed(1)
        : '5.0';
    const anonymousCount = reviews.filter(
      (r) => Boolean(r.isAnonymous) || r.author.trim() === 'بدون اسم'
    ).length;
    const lowCount = reviews.filter((r) => (Number(r.rating) || 5) <= 3).length;
    return { total, avg, anonymousCount, lowCount };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    return reviews.filter((rev) => {
      const isAnon =
        Boolean(rev.isAnonymous) || rev.author.trim() === 'بدون اسم';
      if (filterMode === 'five' && rev.rating < 5) return false;
      if (filterMode === 'low' && rev.rating > 3) return false;
      if (filterMode === 'anonymous' && !isAnon) return false;

      if (!searchQuery.trim()) return true;
      const commentStr =
        typeof rev.comment === 'string'
          ? rev.comment
          : [rev.comment?.ar, rev.comment?.fr, rev.comment?.en, rev.comment?.amz]
              .filter(Boolean)
              .join(' ');
      const cityStr =
        typeof rev.city === 'string'
          ? rev.city
          : [rev.city?.ar, rev.city?.fr].filter(Boolean).join(' ');
      return matchesClientSearch(searchQuery, {
        names: [rev.author, rev.barberName || '', ...(rev.barberNames || [])],
        extraTexts: [commentStr, cityStr],
      });
    });
  }, [reviews, searchQuery, filterMode]);

  const getBarberBadges = (rev: CustomerReview): string[] => {
    if (rev.allBarbers || rev.barberId === 'all') {
      return [
        pickLang(lang, {
          ar: 'جميع الحلاقين (الكل)',
          fr: 'Tous les barbiers',
          amz: 'ⴰⴽⴽⵯ ⵉⵎⴽⵔⴰⴹⵏ',
          en: 'All Barbers',
          es: 'Todos los barberos',
          zh: '所有理发师（全部）',
          pt: 'Todos os barbeiros',
          de: 'Alle Friseure',
          hi: 'सभी बार्बर',
        }),
      ];
    }
    if (Array.isArray(rev.barberIds) && rev.barberIds.length > 0) {
      return rev.barberIds.map((id, idx) => {
        const found = mergedBarbers.find((b) => b.id === id);
        if (found) return found.name[lang] || found.name.fr;
        return rev.barberNames?.[idx] || id;
      });
    }
    if (rev.barberId) {
      const found = mergedBarbers.find((b) => b.id === rev.barberId);
      if (found) return [found.name[lang] || found.name.fr];
    }
    return rev.barberName ? [rev.barberName] : [];
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteBarberReview(deleteTarget.id);
      showToast(
        pickLang(lang, {
          ar: '🗑️ تم حذف التعليق من الموقع بنجاح',
          fr: '🗑️ Avis supprimé du site avec succès',
          amz: '🗑️ ⵉⵜⵜⵓⴽⴽⵙ ⵓⵙⵏⵉ ⵙ ⵓⵎⵓⵔⵙ',
          en: '🗑️ Review deleted across the site',
          es: '🗑️ Comentario eliminado del sitio',
          zh: '🗑️ 评价已成功从网站删除',
          pt: '🗑️ Avaliação removida do site com sucesso',
          de: '🗑️ Bewertung erfolgreich gelöscht',
          hi: '🗑️ समीक्षा साइट से सफलतापूर्वक हटाई गई',
        }),
        pickLang(lang, {
          ar: 'تمت إزالة التعليق فوراً ولن يظهر للزبناء.',
          fr: 'Le commentaire a été retiré immédiatement.',
          amz: 'ⵉⵜⵜⵓⴽⴽⵙ ⵓⵙⵏⵉ ⵖⵉⵍⴰⴷ.',
          en: 'The comment has been removed immediately.',
          es: 'El comentario ha sido eliminado de inmediato.',
          zh: '该评价已立即移除，不会再向顾客展示。',
          pt: 'O comentário foi removido imediatamente.',
          de: 'Der Kommentar wurde sofort entfernt.',
          hi: 'टिप्पणी तुरंत हटा दी गई है।',
        }),
        'info'
      );
      setDeleteTarget(null);
    } catch (err) {
      console.error('Failed to delete review:', err);
      showToast(
        pickLang(lang, {
          ar: 'تعذر حذف التعليق حالياً',
          fr: 'Impossible de supprimer cet avis',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⴽⴽⵙ ⴰⵙⵏⵉ',
          en: 'Could not delete this review',
          es: 'No se pudo eliminar el comentario',
          zh: '暂时无法删除此评价',
          pt: 'Não foi possível eliminar este comentário',
          de: 'Bewertung konnte nicht gelöscht werden',
          hi: 'यह समीक्षा हटाई नहीं जा सकी',
        }),
        '',
        'warning'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Metrics */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>
                {pickLang(lang, {
                  ar: 'إدارة ومراقبة تعليقات وتقييمات الزبناء',
                  fr: 'Modération des Avis & Commentaires Clients',
                  amz: 'ⴰⵙⵡⵓⴷⴷⵓ ⵏ ⵜⵏⵏⴰⵢⵉⵏ ⵏ ⵉⵎⵣⴷⴰⵖⵏ',
                  en: 'Client Reviews & Comments Moderation',
                  es: 'Moderación de Reseñas y Comentarios',
                  zh: '顾客评价与评论审核管理',
                  pt: 'Moderação de Avaliações e Comentários',
                  de: 'Moderation von Kundenbewertungen',
                  hi: 'ग्राहक समीक्षा एवं टिप्पणी प्रबंधन',
                })}
              </span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
              {pickLang(lang, {
                ar: 'تصفح جميع التعليقات واحذف أي تعليق مخل بالآداب أو غير مناسب ليختفي فوراً من الموقع.',
                fr: 'Consultez tous les avis et supprimez immédiatement tout commentaire inapproprié.',
                amz: 'ⵥⵕ ⴰⴽⴽⵯ ⵜⵉⵏⵏⴰⵢⵉⵏ ⵜⴽⴽⵙⴷ ⵜⵉⵏⵏⴰ ⵓⵔ ⵉⴼⵓⵍⴽⵉⵏ.',
                en: 'Inspect all client comments and immediately remove any inappropriate review.',
                es: 'Revisa los comentarios y elimina al instante cualquier reseña inapropiada.',
                zh: '查看全部顾客评价，并可立即删除任何不当评论。',
                pt: 'Consulte todas as avaliações e remova imediatamente comentários inadequados.',
                de: 'Alle Bewertungen prüfen und unangebrachte Kommentare sofort entfernen.',
                hi: 'सभी समीक्षाएं देखें और किसी भी अनुपयुक्त टिप्पणी को तुरंत हटाएं।',
              })}
            </p>
          </div>
        </div>

        {/* Compact KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
              {pickLang(lang, {
                ar: 'مجموع التعليقات',
                fr: 'Total avis',
                amz: 'ⴰⵎⴹⴰⵏ ⵏ ⵜⵏⵏⴰⵢⵉⵏ',
                en: 'Total Reviews',
                es: 'Total reseñas',
                zh: '评价总数',
                pt: 'Total avaliações',
                de: 'Bewertungen gesamt',
                hi: 'कुल समीक्षाएं',
              })}
            </div>
            <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-0.5">
              {stats.total}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30">
            <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              {pickLang(lang, {
                ar: 'معدل النجوم',
                fr: 'Note moyenne',
                amz: 'ⴰⵜⵉⴳ ⴰⵏⴰⵎⵎⴰⵙ',
                en: 'Average Rating',
                es: 'Media',
                zh: '平均评分',
                pt: 'Média',
                de: 'Durchschnitt',
                hi: 'औसत रेटिंग',
              })}
            </div>
            <div className="text-xl font-black font-mono text-amber-700 dark:text-amber-300 mt-0.5 flex items-center gap-1">
              <span>{stats.avg}</span>
              <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
              {pickLang(lang, {
                ar: 'بدون اسم',
                fr: 'Anonymes',
                amz: 'ⵡⴰⵔ ⵉⵙⵎ',
                en: 'Anonymous',
                es: 'Anónimos',
                zh: '匿名评价',
                pt: 'Anónimos',
                de: 'Anonym',
                hi: 'गुमनाम',
              })}
            </div>
            <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-0.5">
              {stats.anonymousCount}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30">
            <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
              {pickLang(lang, {
                ar: 'تقييم ≤ 3 نجوم',
                fr: 'Notes ≤ 3★',
                amz: '≤ 3★',
                en: 'Low (≤ 3★)',
                es: 'Bajas (≤ 3★)',
                zh: '低分 (≤ 3★)',
                pt: 'Baixas (≤ 3★)',
                de: 'Niedrig (≤ 3★)',
                hi: 'कम (≤ 3★)',
              })}
            </div>
            <div className="text-xl font-black font-mono text-rose-700 dark:text-rose-300 mt-0.5">
              {stats.lowCount}
            </div>
          </div>
        </div>

        {/* Search + Filter Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
          <ClearableSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={pickLang(lang, {
              ar: 'ابحث في التعليقات، اسم الزبون، أو الحلاق...',
              fr: 'Rechercher un commentaire, client ou barbier...',
              amz: 'ⵔⵣⵓ ⴳ ⵜⵏⵏⴰⵢⵉⵏ...',
              en: 'Search comments, customer, or barber...',
              es: 'Buscar comentarios, cliente o barbero...',
              zh: '搜索评论、顾客或理发师...',
              pt: 'Pesquisar comentários, cliente ou barbeiro...',
              de: 'Kommentare, Kunde oder Friseur suchen...',
              hi: 'टिप्पणी, ग्राहक या बार्बर खोजें...',
            })}
            className="flex-1"
            inputClassName="w-full ps-9 pe-9 py-2 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-amber-500"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: 'all',
                  label: pickLang(lang, {
                    ar: 'الكل',
                    fr: 'Tous',
                    amz: 'ⴰⴽⴽⵯ',
                    en: 'All',
                    es: 'Todos',
                    zh: '全部',
                    pt: 'Todos',
                    de: 'Alle',
                    hi: 'सभी',
                  }),
                },
                {
                  id: 'five',
                  label: '5★',
                },
                {
                  id: 'low',
                  label: '≤ 3★',
                },
                {
                  id: 'anonymous',
                  label: pickLang(lang, {
                    ar: 'بدون اسم',
                    fr: 'Sans nom',
                    amz: 'ⵡⴰⵔ ⵉⵙⵎ',
                    en: 'Anonymous',
                    es: 'Anónimos',
                    zh: '匿名',
                    pt: 'Anónimos',
                    de: 'Anonym',
                    hi: 'गुमनाम',
                  }),
                },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilterMode(btn.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  filterMode === btn.id
                    ? 'bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-slate-900 dark:border-zinc-100'
                    : 'bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Reviews List */}
      {filteredReviews.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-xs font-bold text-slate-600 dark:text-zinc-400">
            {pickLang(lang, {
              ar: 'لا توجد تعليقات مطابقة للبحث حالياً.',
              fr: 'Aucun commentaire correspondant.',
              amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⵏⵉⵜⵏ.',
              en: 'No matching reviews found.',
              es: 'No hay comentarios que coincidan.',
              zh: '未找到匹配的评价。',
              pt: 'Sem avaliações correspondentes.',
              de: 'Keine passenden Bewertungen gefunden.',
              hi: 'कोई मेल खाती समीक्षा नहीं मिली।',
            })}
          </p>
          {searchQuery.trim() && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
            >
              {pickLang(lang, { ar: 'عرض الكل', fr: 'Tout afficher', amz: 'ⵙⴼⵙⵔ ⴰⴽⴽⵯ', en: 'Show All', es: 'Ver todo', zh: '显示全部', pt: 'Mostrar Tudo', de: 'Alle anzeigen', hi: 'सभी दिखाएं' })}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredReviews.map((rev) => {
            const isAnon =
              Boolean(rev.isAnonymous) || rev.author.trim() === 'بدون اسم';
            const authorDisplay = isAnon
              ? pickLang(lang, {
                  ar: 'زبون (بدون اسم)',
                  fr: 'Client (Sans nom)',
                  amz: 'ⴰⵎⵣⴷⴰⵖ (ⵡⴰⵔ ⵉⵙⵎ)',
                  en: 'Client (Anonymous)',
                  es: 'Cliente (Anónimo)',
                  zh: '顾客（匿名）',
                  pt: 'Cliente (Anónimo)',
                  de: 'Kunde (Anonym)',
                  hi: 'ग्राहक (गुमनाम)',
                })
              : rev.author;
            const commentText =
              typeof rev.comment === 'string'
                ? rev.comment
                : rev.comment
                ? pickLang(lang, rev.comment)
                : '';
            const cityText =
              typeof rev.city === 'string'
                ? rev.city
                : rev.city
                ? pickLang(lang, rev.city)
                : '';
            const serviceText =
              typeof rev.serviceName === 'string'
                ? rev.serviceName
                : rev.serviceName
                ? pickLang(lang, rev.serviceName)
                : '';
            const barberBadges = getBarberBadges(rev);
            const dateDisplay = rev.createdAt
              ? formatDateTimeDMY(rev.createdAt)
              : typeof rev.date === 'string'
              ? formatDateDMY(rev.date)
              : '';

            return (
              <div
                key={rev.id}
                className="p-4 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center font-black text-xs text-slate-900 dark:text-white shrink-0">
                      {isAnon ? (
                        <UserX className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                      ) : (
                        authorDisplay.charAt(0)
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-black text-xs sm:text-sm text-slate-900 dark:text-white">
                          {authorDisplay}
                        </span>
                        {isAnon && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-[10px] font-bold text-slate-600 dark:text-zinc-300">
                            {pickLang(lang, {
                              ar: 'بدون اسم',
                              fr: 'Anonyme',
                              amz: 'ⵡⴰⵔ ⵉⵙⵎ',
                              en: 'Anonymous',
                              es: 'Anónimo',
                              zh: '匿名',
                              pt: 'Anónimo',
                              de: 'Anonym',
                              hi: 'गुमनाम',
                            })}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                        {cityText && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            <span>{cityText}</span>
                          </span>
                        )}
                        {serviceText && (
                          <span className="inline-flex items-center gap-1">
                            <Scissors className="w-3 h-3" />
                            <span>{serviceText}</span>
                          </span>
                        )}
                        {dateDisplay && (
                          <span dir="ltr" className="inline-flex items-center gap-1 font-mono text-[10px]">
                            <Clock className="w-3 h-3" />
                            <span>{dateDisplay}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= rev.rating
                              ? 'fill-amber-500 text-amber-500'
                              : 'text-slate-300 dark:text-zinc-700'
                          }`}
                        />
                      ))}
                      <span className="ms-1 text-[11px] font-mono font-black text-amber-800 dark:text-amber-300">
                        {rev.rating}/5
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(rev)}
                      className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-600 text-red-700 hover:text-white dark:bg-red-950/40 dark:hover:bg-red-600 dark:text-red-300 dark:hover:text-white border border-red-200 dark:border-red-500/40 text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {pickLang(lang, {
                          ar: 'حذف التعليق',
                          fr: 'Supprimer',
                          amz: 'ⴽⴽⵙ',
                          en: 'Delete',
                          es: 'Eliminar',
                          zh: '删除评价',
                          pt: 'Eliminar',
                          de: 'Löschen',
                          hi: 'हटाएं',
                        })}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Comment Body */}
                <p className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs sm:text-sm text-slate-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap break-words">
                  "{commentText}"
                </p>

                {/* Affected Barbers Badges */}
                {barberBadges.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      <span>
                        {pickLang(lang, {
                          ar: 'الحلاق المعني:',
                          fr: 'Barbier(s) :',
                          amz: 'ⴰⵎⴽⵔⴰⴹ :',
                          en: 'Barber(s):',
                          es: 'Barbero(s):',
                          zh: '相关理发师：',
                          pt: 'Barbeiro(s):',
                          de: 'Friseur(e):',
                          hi: 'संबंधित बार्बर:',
                        })}
                      </span>
                    </span>
                    {barberBadges.map((label, i) => (
                      <span
                        key={`${rev.id}-b-${i}`}
                        className="px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30 text-[11px] font-bold text-amber-800 dark:text-amber-300"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Solid Confirmation Modal for Deleting a Review */}
      {deleteTarget && (
        <ModalPortal>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[115] flex items-center justify-center p-4 sb-modal-backdrop"
          >
            <div className="w-full max-w-md bg-white dark:bg-zinc-950 border border-red-200 dark:border-red-500/40 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 flex items-center justify-center text-red-600 dark:text-red-400 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    {pickLang(lang, {
                      ar: 'تأكيد حذف التعليق نهائياً',
                      fr: 'Confirmer la suppression de l’avis',
                      amz: 'ⵙⵙⵏⵜⵎ ⵜⵓⴽⴽⵙⴰ ⵏ ⵓⵙⵏⵉ',
                      en: 'Confirm Review Deletion',
                      es: 'Confirmar eliminación',
                      zh: '确认永久删除评价',
                      pt: 'Confirmar eliminação',
                      de: 'Löschen bestätigen',
                      hi: 'समीक्षा हटाने की पुष्टि करें',
                    })}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1">
                    {pickLang(lang, {
                      ar: 'هل أنت متأكد من حذف هذا التعليق؟ سيختفي فوراً من واجهة الموقع وإحصائيات الصالون.',
                      fr: 'Voulez-vous vraiment supprimer ce commentaire ? Il disparaîtra immédiatement du site.',
                      amz: 'ⵉⵙ ⵜⵔⵉⴷ ⴰⴷ ⵜⴽⴽⵙⴷ ⴰⵙⵏⵉ ⴰⴷ ⵙⴳ ⵓⵙⵉⵜ ?',
                      en: 'Are you sure you want to delete this review? It will disappear across the site immediately.',
                      es: '¿Seguro que deseas eliminar este comentario? Desaparecerá del sitio al instante.',
                      zh: '确定要删除此评价吗？它将立即从网站展示与统计中移除。',
                      pt: 'Tem a certeza de que pretende eliminar este comentário? Irá desaparecer de imediato.',
                      de: 'Möchten Sie diese Bewertung wirklich löschen? Sie verschwindet sofort von der Website.',
                      hi: 'क्या आप वाकई यह समीक्षा हटाना चाहते हैं? यह वेबसाइट से तुरंत हट जाएगी।',
                    })}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">
                  {deleteTarget.isAnonymous || deleteTarget.author === 'بدون اسم'
                    ? 'بدون اسم'
                    : deleteTarget.author}{' '}
                  ({deleteTarget.rating}/5★)
                </div>
                <div className="text-slate-600 dark:text-zinc-300 italic line-clamp-3">
                  "
                  {typeof deleteTarget.comment === 'string'
                    ? deleteTarget.comment
                    : deleteTarget.comment?.fr || ''}
                  "
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 font-bold text-xs cursor-pointer"
                >
                  {pickLang(lang, {
                    ar: 'إلغاء',
                    fr: 'Annuler',
                    amz: 'ⵙⵔ',
                    en: 'Cancel',
                    es: 'Cancelar',
                    zh: '取消',
                    pt: 'Cancelar',
                    de: 'Abbrechen',
                    hi: 'रद्द करें',
                  })}
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDelete()}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {isDeleting
                      ? '...'
                      : pickLang(lang, {
                          ar: 'نعم، حذف التعليق نهائياً',
                          fr: 'Oui, supprimer',
                          amz: 'ⵢⴰⵀ, ⴽⴽⵙ',
                          en: 'Yes, Delete Review',
                          es: 'Sí, eliminar',
                          zh: '确认删除',
                          pt: 'Sim, Eliminar',
                          de: 'Ja, endgültig löschen',
                          hi: 'हाँ, समीक्षा हटाएं',
                        })}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
