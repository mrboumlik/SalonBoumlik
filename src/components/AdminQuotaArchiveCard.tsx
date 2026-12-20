import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  Calendar,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Gauge,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import {
  FIREBASE_CONSOLE_USAGE_URL,
  resetTodayQuotaCounters,
  setManualLowQuotaMode,
  updateQuotaSoftCaps,
  useQuotaMeter,
} from '../utils/firestoreQuotaStore';
import {
  ArchiveHistoryKind,
  exportArchiveToExcel,
  exportArchiveToJson,
  fetchArchiveHistoryPage,
  getCurrentMonthInputValue,
  getMonthDateBounds,
} from '../utils/archiveHistoryStore';
import { forceRealtimeRefresh } from '../utils/realtimeSync';
import { showToast } from '../utils/notifications';

function formatSyncTime(iso: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  try {
    return parsed.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso.slice(11, 19);
  }
}

export const AdminQuotaArchiveCard: React.FC = () => {
  const { lang } = useLanguage();
  const meter = useQuotaMeter();

  // Soft-cap settings editor state (saved only on explicit click)
  const [capsOpen, setCapsOpen] = useState(false);
  const [readCapInput, setReadCapInput] = useState<string>(() => String(meter.dailyReadSoftCap));
  const [writeCapInput, setWriteCapInput] = useState<string>(() => String(meter.dailyWriteSoftCap));
  const [manualRefreshing, setManualRefreshing] = useState(false);

  // Archive query state (collapsed by default to keep Control Hub clean & fast)
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [kind, setKind] = useState<ArchiveHistoryKind>('caisse');
  const [monthValue, setMonthValue] = useState<string>(() => getCurrentMonthInputValue());
  const defaultBounds = useMemo(() => getMonthDateBounds(monthValue), [monthValue]);
  const [startDate, setStartDate] = useState<string>(() => getMonthDateBounds(getCurrentMonthInputValue()).startDate);
  const [endDate, setEndDate] = useState<string>(() => getMonthDateBounds(getCurrentMonthInputValue()).endDate);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [loadingArchive, setLoadingArchive] = useState(false);
  const [archiveLoadedOnce, setArchiveLoadedOnce] = useState(false);

  const barTone = (pct: number, paused: boolean) => {
    if (paused || pct >= 90) return 'bg-rose-500';
    if (pct >= 70) return 'bg-amber-500';
    return 'bg-emerald-500';
  };

  const levelBadgeClass =
    meter.level === 'red'
      ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-200'
      : meter.level === 'amber'
      ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/40 text-amber-800 dark:text-amber-200'
      : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200';

  const handleToggleCaps = () => {
    const next = !capsOpen;
    if (next) {
      setReadCapInput(String(meter.dailyReadSoftCap));
      setWriteCapInput(String(meter.dailyWriteSoftCap));
    }
    setCapsOpen(next);
  };

  const handleSaveCaps = () => {
    const nextRead = Number(readCapInput);
    const nextWrite = Number(writeCapInput);
    updateQuotaSoftCaps(nextRead, nextWrite);
    setCapsOpen(false);
    showToast(
      pickLang(lang, {
        ar: 'تم حفظ حدود التنبيه اليومية ✓',
        fr: 'Seuils journaliers enregistrés ✓',
        amz: 'ⵉⵜⵜⵓⵃⴹⴰ ✓',
        en: 'Daily soft caps saved ✓',
        es: 'Límites diarios guardados ✓',
        zh: '每日软上限已保存 ✓',
        pt: 'Limites diários guardados ✓',
        de: 'Tageslimits gespeichert ✓',
        hi: 'दैनिक सीमाएँ सहेजी गईं ✓',
      }),
      '',
      'success'
    );
  };

  const handleManualRefresh = () => {
    if (manualRefreshing) return;
    setManualRefreshing(true);
    forceRealtimeRefresh('all', { manual: true });
    showToast(
      pickLang(lang, {
        ar: 'تم إرسال طلب تحديث يدوي للبيانات النشطة',
        fr: 'Actualisation manuelle lancée',
        amz: 'ⴰⵙⵎⴰⵢⵏⵓ...',
        en: 'Manual refresh triggered',
        es: 'Actualización manual iniciada',
        zh: '已触发手动刷新',
        pt: 'Atualização manual iniciada',
        de: 'Manuelle Aktualisierung gestartet',
        hi: 'मैन्युअल रीफ्रेश शुरू हुआ',
      }),
      '',
      'info'
    );
    window.setTimeout(() => setManualRefreshing(false), 1800);
  };

  const handleMonthChange = (val: string) => {
    setMonthValue(val);
    const bounds = getMonthDateBounds(val);
    setStartDate(bounds.startDate);
    setEndDate(bounds.endDate);
  };

  const loadArchivePage = async (opts: { reset: boolean; forceRefresh?: boolean }) => {
    if (loadingArchive) return;
    setLoadingArchive(true);
    try {
      const result = await fetchArchiveHistoryPage({
        kind,
        startDate: startDate || defaultBounds.startDate,
        endDate: endDate || defaultBounds.endDate,
        pageSize: 30,
        cursor: opts.reset ? null : lastDoc,
        forceRefresh: Boolean(opts.forceRefresh),
      });
      setRows((prev) => (opts.reset ? result.items : [...prev, ...result.items]));
      setLastDoc(result.lastDoc);
      setHasMore(result.hasMore);
      setFromCache(result.fromCache);
      setArchiveLoadedOnce(true);
    } catch {
      showToast(
        pickLang(lang, {
          ar: 'تعذّر تحميل بيانات الأرشيف — تحقّق من الاتصال أو الفهارس',
          fr: 'Impossible de charger l’archive — vérifiez la connexion',
          amz: 'ⵜⴰⵣⴳⵍⵜ ⴳ ⵓⵙⴰⵍⵉ',
          en: 'Could not load archive page',
          es: 'No se pudo cargar el archivo',
          zh: '无法加载历史归档',
          pt: 'Erro ao carregar arquivo',
          de: 'Archiv konnte nicht geladen werden',
          hi: 'आर्काइव लोड नहीं हो सका',
        }),
        '',
        'warning'
      );
    } finally {
      setLoadingArchive(false);
    }
  };

  const rangeLabel = kind === 'crm' ? 'all-clients' : `${startDate}_${endDate}`;

  const handleExportExcel = () => {
    if (rows.length === 0) return;
    exportArchiveToExcel(kind, rows, rangeLabel);
    showToast(
      lang === 'fr' ? 'Export Excel (.xlsx) prêt ✓' : 'تم تصدير ملف Excel (.xlsx) ✓',
      '',
      'success'
    );
  };

  const handleExportJson = () => {
    if (rows.length === 0) return;
    exportArchiveToJson(kind, rows, rangeLabel);
    showToast(
      lang === 'fr' ? 'Sauvegarde JSON téléchargée ✓' : 'تم تنزيل نسخة JSON الاحتياطية ✓',
      '',
      'success'
    );
  };

  const datasetLabel = (k: ArchiveHistoryKind) => {
    if (k === 'caisse') return lang === 'fr' ? 'Caisse' : 'الكيس';
    if (k === 'bookings') return lang === 'fr' ? 'RDV' : 'المواعيد';
    if (k === 'credits') return lang === 'fr' ? 'Crédits' : 'الكريدي';
    return lang === 'fr' ? 'Clients CRM' : 'الزبناء CRM';
  };

  const renderRowSummary = (row: Record<string, unknown>, idx: number) => {
    const id = String(row.id ?? idx);
    if (kind === 'caisse') {
      return (
        <div
          key={id}
          className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] min-w-0"
        >
          <div className="min-w-0">
            <span className="font-mono font-bold text-slate-700 dark:text-zinc-300 me-2" dir="ltr">
              {String(row.date ?? '')}
            </span>
            <span className="font-black text-slate-900 dark:text-white">
              {String(row.barberName ?? row.barberId ?? '—')}
            </span>
            {row.clientName ? (
              <span className="text-stone-500 dark:text-zinc-400 ms-1.5">
                • {String(row.clientName)}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-2 font-mono font-bold shrink-0" dir="ltr">
            <span className="text-emerald-700 dark:text-emerald-400">
              {Number(row.amountPaidMAD ?? 0)} MAD
            </span>
            {Number(row.creditAmountMAD ?? 0) > 0 && (
              <span className="text-amber-700 dark:text-amber-400">
                (CR {Number(row.creditAmountMAD ?? 0)})
              </span>
            )}
          </div>
        </div>
      );
    }
    if (kind === 'bookings') {
      return (
        <div
          key={id}
          className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] min-w-0"
        >
          <div className="min-w-0">
            <span className="font-mono font-bold text-slate-700 dark:text-zinc-300 me-2" dir="ltr">
              {String(row.date ?? '')} {String(row.timeSlot ?? '')}
            </span>
            <span className="font-black text-slate-900 dark:text-white">
              {String(row.clientName ?? '—')}
            </span>
            <span className="text-stone-500 dark:text-zinc-400 ms-1.5">
              • {String(row.barberName ?? row.barberId ?? '')}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200">
              {String(row.status ?? '—')}
            </span>
            <span className="font-mono font-bold text-amber-700 dark:text-amber-400" dir="ltr">
              {Number(row.finalTotalMAD ?? 0)} MAD
            </span>
          </div>
        </div>
      );
    }
    if (kind === 'credits') {
      return (
        <div
          key={id}
          className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] min-w-0"
        >
          <div className="min-w-0">
            <span className="font-black text-slate-900 dark:text-white">
              {String(row.clientName ?? '—')}
            </span>
            <span className="text-stone-500 dark:text-zinc-400 ms-1.5 font-mono" dir="ltr">
              {String(row.clientPhone ?? '')}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0 font-mono font-bold" dir="ltr">
            <span className="text-rose-700 dark:text-rose-400">
              {Number(row.amountOwedMAD ?? 0)} / {Number(row.originalAmountMAD ?? 0)} MAD
            </span>
          </div>
        </div>
      );
    }
    return (
      <div
        key={id}
        className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] min-w-0"
      >
        <div className="min-w-0">
          <span className="font-black text-slate-900 dark:text-white">
            {String(row.clientName ?? '—')}
          </span>
          <span className="text-stone-500 dark:text-zinc-400 ms-1.5 font-mono" dir="ltr">
            {String(row.phoneDisplay ?? row.normalizedPhone ?? '')}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0 font-mono font-bold" dir="ltr">
          <span className="text-amber-700 dark:text-amber-400">
            {Number(row.loyaltyPoints ?? 0)} pts
          </span>
          <span className="text-stone-500 dark:text-zinc-400">
            ({Number(row.verifiedVisits ?? 0)} visits)
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs p-4 sm:p-5 space-y-4 max-w-full min-w-0 overflow-x-clip">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 min-w-0">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
            <Gauge className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                {pickLang(lang, {
                  ar: 'مؤشر الاستهلاك اليومي وحماية حصة Firestore',
                  fr: 'Compteur quotidien & Protection Quota Firestore',
                  amz: 'ⴰⵙⴰⵏⴰⵢ ⵏ Firestore',
                  en: 'Daily Firestore Quota Meter',
                  es: 'Medidor diario de Firestore',
                  zh: 'Firestore 每日配额监测',
                  pt: 'Monitor diário Firestore',
                  de: 'Täglicher Firestore-Verbrauch',
                  hi: 'दैनिक Firestore कोटा मीटर',
                })}
              </h3>
              <span
                className={`px-2 py-0.5 rounded-md border text-[10px] font-black inline-flex items-center gap-1 shrink-0 ${levelBadgeClass}`}
              >
                {meter.softCapReached ? (
                  <>
                    <PauseCircle className="w-3 h-3" />
                    <span>{lang === 'fr' ? 'Mode économie (manuel)' : 'تحديث تلقائي متوقف مؤقتاً'}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3 h-3" />
                    <span>
                      {meter.level === 'amber'
                        ? lang === 'fr'
                          ? 'Alerte 70%'
                          : 'تنبيه 70%'
                        : lang === 'fr'
                        ? 'Normal'
                        : 'وضع آمن'}
                    </span>
                  </>
                )}
              </span>
            </div>
            <p className="text-[11px] text-stone-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
              {pickLang(lang, {
                ar: 'تقدير محلي للجلسة والمتصفح فقط لحماية الحصة المجانية — راجع الأرقام الدقيقة في Firebase Console.',
                fr: 'Estimation locale du navigateur uniquement — vérifiez les totaux exacts dans Firebase Console.',
                amz: 'ⴰⵙⵖⴰⵍ ⴰⴷⵖⴰⵔⴰⵏ ⵡⴰⵀⴰ — ⵙⵙⵏⵇⴷ Firebase Console.',
                en: 'Local browser estimate only — verify exact totals in Firebase Console.',
                es: 'Estimación local — verifica totales exactos en Firebase Console.',
                zh: '仅作本地浏览器估算 — 请在 Firebase 控制台核对精确用量。',
                pt: 'Estimativa local — verifique os totais no Firebase Console.',
                de: 'Lokale Schätzung — genaue Werte in der Firebase Console prüfen.',
                hi: 'केवल स्थानीय अनुमान — सटीक आंकड़े Firebase Console में देखें।',
              })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={manualRefreshing}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-zinc-900 hover:bg-stone-200 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${manualRefreshing ? 'animate-spin' : ''}`} />
            <span>{lang === 'fr' ? 'Actualiser' : 'تحديث يدوي'}</span>
          </button>

          <button
            type="button"
            onClick={() => setManualLowQuotaMode(!meter.manualLowQuotaMode)}
            className={`min-h-[34px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              meter.manualLowQuotaMode
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white dark:bg-zinc-900 text-slate-800 dark:text-zinc-200 border-stone-200 dark:border-zinc-700 hover:border-amber-400'
            }`}
          >
            {meter.manualLowQuotaMode ? (
              <PlayCircle className="w-3.5 h-3.5" />
            ) : (
              <PauseCircle className="w-3.5 h-3.5" />
            )}
            <span>
              {meter.manualLowQuotaMode
                ? lang === 'fr'
                  ? 'Reprendre sync'
                  : 'استئناف المزامنة'
                : lang === 'fr'
                ? 'Mode éco'
                : 'توفير الحصة'}
            </span>
          </button>

          <a
            href={FIREBASE_CONSOLE_USAGE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 text-xs font-black inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span>Firebase Console</span>
          </a>
        </div>
      </div>

      {/* Read / Write Meters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 min-w-0">
        {/* Reads */}
        <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-2 min-w-0">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 dark:text-zinc-300">
              {lang === 'fr' ? 'Lectures estimées (jour)' : 'القراءات التقديرية اليوم'}
            </span>
            <span className="font-mono font-black text-slate-900 dark:text-white" dir="ltr">
              {meter.readPercent}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-stone-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${barTone(
                meter.readPercent,
                meter.softCapReached
              )}`}
              style={{ width: `${meter.readPercent}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-stone-600 dark:text-zinc-400" dir="ltr">
            <span>{meter.estimatedReads.toLocaleString()}</span>
            <span>/ {meter.dailyReadSoftCap.toLocaleString()}</span>
          </div>
        </div>

        {/* Writes */}
        <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-2 min-w-0">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 dark:text-zinc-300">
              {lang === 'fr' ? 'Écritures estimées (jour)' : 'الكتابات التقديرية اليوم'}
            </span>
            <span className="font-mono font-black text-slate-900 dark:text-white" dir="ltr">
              {meter.writePercent}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-stone-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${barTone(
                meter.writePercent,
                meter.softCapReached
              )}`}
              style={{ width: `${meter.writePercent}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-stone-600 dark:text-zinc-400" dir="ltr">
            <span>{meter.estimatedWrites.toLocaleString()}</span>
            <span>/ {meter.dailyWriteSoftCap.toLocaleString()}</span>
          </div>
        </div>

        {/* Last Sync Info + Caps toggle */}
        <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between text-[11px] gap-2">
            <span className="font-bold text-stone-600 dark:text-zinc-400 inline-flex items-center gap-1">
              <Activity className="w-3.5 h-3.5 text-amber-600" />
              <span>{lang === 'fr' ? 'Dernière sync' : 'آخر مزامنة'}</span>
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
              {formatSyncTime(meter.lastSyncAt)}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleToggleCaps}
              className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
            >
              {lang === 'fr' ? 'Ajuster les seuils' : 'تعديل حدود التنبيه'}
            </button>
            <button
              type="button"
              onClick={() => {
                resetTodayQuotaCounters();
                showToast(
                  lang === 'fr' ? 'Compteur local remis à zéro' : 'تم تصفير العداد المحلي',
                  '',
                  'info'
                );
              }}
              className="text-[11px] font-bold text-stone-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{lang === 'fr' ? 'Reset local' : 'تصفير'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Warning banner when soft cap reached */}
      {meter.softCapReached && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/35 text-rose-900 dark:text-rose-200 text-[11px] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <span className="leading-relaxed">
            {lang === 'fr'
              ? 'Les rafraîchissements automatiques en arrière-plan sont mis en pause (mode cache/manuel). Les opérations critiques de Caisse et PIN restent actives.'
              : 'تم إيقاف التحديثات التلقائية في الخلفية مؤقتاً (وضع الكاش/التحديث اليدوي). عمليات الكيس والـ PIN الأساسية تبقى شغالة بأمان.'}
          </span>
        </div>
      )}

      {/* Collapsible Soft Cap Settings */}
      {capsOpen && (
        <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 block">
              {lang === 'fr' ? 'Seuil lectures / jour' : 'حد القراءات اليومي'}
            </label>
            <input
              type="number"
              min={500}
              max={500000}
              dir="ltr"
              value={readCapInput}
              onChange={(e) => setReadCapInput(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 block">
              {lang === 'fr' ? 'Seuil écritures / jour' : 'حد الكتابات اليومي'}
            </label>
            <input
              type="number"
              min={200}
              max={200000}
              dir="ltr"
              value={writeCapInput}
              onChange={(e) => setWriteCapInput(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveCaps}
            className="min-h-[36px] px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{lang === 'fr' ? 'Enregistrer' : 'حفظ الحدود'}</span>
          </button>
        </div>
      )}

      {/* Collapsible Monthly / Date-Range Archive & Backup */}
      <div className="border-t border-stone-200 dark:border-zinc-800 pt-3">
        <button
          type="button"
          onClick={() => setArchiveOpen((o) => !o)}
          className="w-full flex items-center justify-between gap-2 text-start py-1 cursor-pointer group"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Archive className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
              {lang === 'fr'
                ? 'Archives mensuelles & sauvegarde (Excel / JSON)'
                : 'الأرشيف الشهري والنسخ الاحتياطي (Excel / JSON)'}
            </span>
          </div>
          {archiveOpen ? (
            <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
          )}
        </button>

        {archiveOpen && (
          <div className="mt-3 space-y-3 min-w-0">
            <p className="text-[11px] text-stone-500 dark:text-zinc-400 leading-relaxed">
              {lang === 'fr'
                ? 'Requêtes paginées (30 éléments) avec cache local 10 min. Exportez toujours une sauvegarde Excel/JSON avant tout nettoyage.'
                : 'استعلام شهري مقسّم (30 سجلاً بالصفحة) مع كاش محلي 10 دقائق. يُنصح دائماً بتصدير نسخة احتياطية قبل أي تنظيف للأرشيف.'}
            </p>

            {/* Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1">
                  <Database className="w-3 h-3" />
                  <span>{lang === 'fr' ? 'Collection' : 'السجل'}</span>
                </label>
                <select
                  value={kind}
                  onChange={(e) => {
                    setKind(e.target.value as ArchiveHistoryKind);
                    setRows([]);
                    setLastDoc(null);
                    setHasMore(false);
                    setArchiveLoadedOnce(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white"
                >
                  <option value="caisse">{datasetLabel('caisse')}</option>
                  <option value="bookings">{datasetLabel('bookings')}</option>
                  <option value="credits">{datasetLabel('credits')}</option>
                  <option value="crm">{datasetLabel('crm')}</option>
                </select>
              </div>

              {kind !== 'crm' && (
                <>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      <span>{lang === 'fr' ? 'Mois' : 'الشهر'}</span>
                    </label>
                    <input
                      type="month"
                      dir="ltr"
                      value={monthValue}
                      onChange={(e) => handleMonthChange(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 block">
                      {lang === 'fr' ? 'Du' : 'من'}
                    </label>
                    <input
                      type="date"
                      dir="ltr"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 block">
                      {lang === 'fr' ? 'Au' : 'إلى'}
                    </label>
                    <input
                      type="date"
                      dir="ltr"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </>
              )}
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loadingArchive}
                onClick={() => void loadArchivePage({ reset: true, forceRefresh: false })}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Database className="w-3.5 h-3.5" />
                <span>
                  {loadingArchive
                    ? '...'
                    : lang === 'fr'
                    ? 'Charger la page'
                    : 'تحميل السجلات'}
                </span>
              </button>

              {archiveLoadedOnce && (
                <button
                  type="button"
                  disabled={loadingArchive}
                  onClick={() => void loadArchivePage({ reset: true, forceRefresh: true })}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{lang === 'fr' ? 'Sans cache' : 'تحديث بدون كاش'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={rows.length === 0}
                onClick={handleExportExcel}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-300 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel (.xlsx)</span>
              </button>

              <button
                type="button"
                disabled={rows.length === 0}
                onClick={handleExportJson}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>

              {archiveLoadedOnce && (
                <span className="text-[10px] font-bold text-stone-500 dark:text-zinc-400 ms-auto">
                  {rows.length} {lang === 'fr' ? 'lignes' : 'سجل'}
                  {fromCache ? (lang === 'fr' ? ' • cache' : ' • من الكاش') : ''}
                </span>
              )}
            </div>

            {/* Results List */}
            {archiveLoadedOnce && rows.length === 0 && (
              <div className="p-4 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-center text-xs text-stone-500 dark:text-zinc-400">
                {lang === 'fr' ? 'Aucun enregistrement trouvé.' : 'لا توجد سجلات في هذه الفترة.'}
              </div>
            )}

            {rows.length > 0 && (
              <div className="space-y-1.5 max-h-64 overflow-y-auto pe-1">
                {rows.map((r, i) => renderRowSummary(r, i))}
              </div>
            )}

            {hasMore && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  disabled={loadingArchive}
                  onClick={() => void loadArchivePage({ reset: false, forceRefresh: false })}
                  className="min-h-[34px] px-4 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-bold cursor-pointer hover:border-amber-400 disabled:opacity-50"
                >
                  {loadingArchive
                    ? '...'
                    : lang === 'fr'
                    ? 'Charger plus (+30)'
                    : 'عرض المزيد (+30)'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
