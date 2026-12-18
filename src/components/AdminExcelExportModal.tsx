import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarRange,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AppointmentBooking,
  CaisseBarberSetting,
  CaisseCycleSettlement,
  CaisseDailyArchive,
  CaisseEntry,
  CaisseEntryChangeRequest,
  CaissePeriodReport,
  ClientCreditRecord,
  RosterMemberAccount,
} from '../types';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { showToast } from '../utils/notifications';
import { useBarberRoster } from '../utils/barberRosterStore';
import {
  getSalonBusinessDate,
  useCaisseArchives,
  useCaisseCycles,
  useCaisseEntries,
  useCaisseEntryRequests,
  useCaissePeriodReports,
  useCaisseSettings,
} from '../utils/caisseStore';
import { useManualClientCredits } from '../utils/creditRegistryStore';
import { useCrmClients } from '../utils/crmStore';
import {
  computeExcelFilterPreviewCounts,
  ExcelExportFilter,
  ExcelExportScope,
  ExcelExportSummary,
  exportSalonExcelWorkbook,
} from '../utils/excelExport';
import { ModalPortal } from './ModalPortal';

export interface AdminExcelExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookings: AppointmentBooking[];
  caisseEntries?: CaisseEntry[];
  caisseSettings?: Record<string, CaisseBarberSetting>;
  caisseCycles?: CaisseCycleSettlement[];
  caissePeriodReports?: CaissePeriodReport[];
  caisseArchives?: Record<string, CaisseDailyArchive>;
  caisseEntryRequests?: CaisseEntryChangeRequest[];
  manualCredits?: ClientCreditRecord[];
  barberRoster?: RosterMemberAccount[];
}

interface SheetDescriptor {
  id: string;
  labelAr: string;
}

const WORKBOOK_SHEETS: SheetDescriptor[] = [
  { id: 'Financial_Summary', labelAr: 'الملخص المالي (كاش / بنك / كريدي / حصص)' },
  { id: 'Monthly_Annual_Reports', labelAr: 'التقارير الشهرية والسنوية لكل حلاق' },
  { id: 'Clients', labelAr: 'دليل الزبناء والزيارات ورصيد الكريدي' },
  { id: 'Bookings_Completed', labelAr: 'المواعيد المكتملة' },
  { id: 'Bookings_Pending_Cancelled', labelAr: 'المواعيد المعلقة والمؤكدة والملغاة' },
  { id: 'Archives_Caisse_Requests', labelAr: 'الأرشيف، التصفيات، لاكيس وطلبات التعديل' },
];

const AdminExcelExportModalBody: React.FC<Omit<AdminExcelExportModalProps, 'isOpen'>> = ({
  onClose,
  bookings,
  caisseEntries: propEntries,
  caisseSettings: propSettings,
  caisseCycles: propCycles,
  caissePeriodReports: propReports,
  caisseArchives: propArchives,
  caisseEntryRequests: propRequests,
  manualCredits: propManualCredits,
  barberRoster: propRoster,
}) => {
  const { lang } = useLanguage();
  const businessToday = getSalonBusinessDate();

  // Only subscribe to missing datasets while modal is mounted
  const storeEntries = useCaisseEntries(propEntries === undefined);
  const storeSettings = useCaisseSettings();
  const storeCycles = useCaisseCycles();
  const storeReports = useCaissePeriodReports();
  const storeArchives = useCaisseArchives();
  const storeRequests = useCaisseEntryRequests(propRequests === undefined);
  const storeManualCredits = useManualClientCredits(propManualCredits === undefined);
  const storeRoster = useBarberRoster();
  const crmClientsMap = useCrmClients(true);

  const caisseEntries = propEntries ?? storeEntries;
  const caisseSettings = propSettings ?? storeSettings;
  const caisseCycles = propCycles ?? storeCycles;
  const caissePeriodReports = propReports ?? storeReports;
  const caisseArchives = propArchives ?? storeArchives;
  const caisseEntryRequests = propRequests ?? storeRequests;
  const manualCredits = propManualCredits ?? storeManualCredits;
  const barberRoster = propRoster ?? storeRoster;

  const [scope, setScope] = useState<ExcelExportScope>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => businessToday.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState<string>(() => businessToday.slice(0, 4));
  const [startDate, setStartDate] = useState<string>(() => `${businessToday.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState<string>(() => businessToday);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatusText, setExportStatusText] = useState('');
  const [lastSummary, setLastSummary] = useState<ExcelExportSummary | null>(null);
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExporting, onClose]);

  const availableYears = useMemo(() => {
    const years = new Set<string>([businessToday.slice(0, 4)]);
    for (const e of caisseEntries) {
      const y = String(e.date || e.createdAt || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    for (const b of bookings) {
      const y = String(b.date || b.createdAt || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    return Array.from(years).sort().reverse();
  }, [bookings, caisseEntries, businessToday]);

  const filter: ExcelExportFilter = useMemo(
    () => ({
      scope,
      month: selectedMonth,
      year: selectedYear,
      startDate,
      endDate,
    }),
    [scope, selectedMonth, selectedYear, startDate, endDate]
  );

  const payload = useMemo(
    () => ({
      filter,
      bookings,
      crmClientsMap,
      caisseEntries,
      caisseSettings,
      caisseCycles,
      caissePeriodReports,
      caisseArchives,
      caisseEntryRequests,
      manualCredits,
      barberRoster,
    }),
    [
      filter,
      bookings,
      crmClientsMap,
      caisseEntries,
      caisseSettings,
      caisseCycles,
      caissePeriodReports,
      caisseArchives,
      caisseEntryRequests,
      manualCredits,
      barberRoster,
    ]
  );

  const previewCounts = useMemo(
    () => computeExcelFilterPreviewCounts(payload),
    [payload]
  );

  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportError('');
    setLastSummary(null);
    setExportProgress(5);
    setExportStatusText('جاري تحضير البيانات للتصدير...');

    try {
      const summary = await exportSalonExcelWorkbook(payload, (pct, msg) => {
        setExportProgress(pct);
        setExportStatusText(msg);
      });
      setLastSummary(summary);
      showToast(
        pickLang(lang, {
          ar: `تم تنزيل ملف Excel (${summary.filename}) بنجاح ✓`,
          fr: `Fichier Excel (${summary.filename}) téléchargé ✓`,
          amz: `ⵉⵜⵜⵓⴳⴳⵯⵣ ⵓⴼⴰⵢⵍⵓ Excel ✓`,
          en: `Excel report (${summary.filename}) downloaded ✓`,
          es: `Informe Excel (${summary.filename}) descargado ✓`,
          zh: `Excel 报表 (${summary.filename}) 已下载 ✓`,
          pt: `Relatório Excel (${summary.filename}) transferido ✓`,
          de: `Excel-Bericht (${summary.filename}) heruntergeladen ✓`,
          hi: `Excel रिपोर्ट (${summary.filename}) डाउनलोड हो गई ✓`,
        }),
        '',
        'success'
      );
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'تعذر إنشاء ملف Excel، يرجى المحاولة مرة أخرى.';
      setExportError(message);
      showToast('تعذر تصدير ملف Excel', message, 'warning');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 sb-modal-backdrop"
        onClick={() => !isExporting && onClose()}
      >
        <div
          dir="rtl"
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-700 shadow-2xl text-xs"
        >
          {/* Header */}
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-white/95 dark:bg-[#141720]/95 backdrop-blur border-b border-stone-200 dark:border-zinc-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base font-black text-zinc-900 dark:text-white truncate">
                    {pickLang(lang, {
                      ar: 'تصدير التقرير الشامل Excel (.xlsx)',
                      fr: 'Export Rapport Complet Excel (.xlsx)',
                      amz: 'ⴰⵙⵙⵓⴼⵖ ⵏ ⵓⵏⵇⵇⵉⵙ Excel (.xlsx)',
                      en: 'Full Excel Workbook Export (.xlsx)',
                      es: 'Exportar Informe Completo Excel (.xlsx)',
                      zh: '导出完整 Excel 报表 (.xlsx)',
                      pt: 'Exportar Relatório Excel (.xlsx)',
                      de: 'Vollständiger Excel-Export (.xlsx)',
                      hi: 'पूर्ण Excel रिपोर्ट निर्यात (.xlsx)',
                    })}
                  </h3>
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-[10px] font-black text-amber-800 dark:text-amber-300 inline-flex items-center gap-1 shrink-0">
                    <ShieldCheck className="w-3 h-3" />
                    <span>الإدارة فقط</span>
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                  ملف متعدد الأوراق منسق بالعربية (RTL): المالية، التقارير الشهرية/السنوية، الزبناء، المواعيد والأرشيف.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isExporting}
              onClick={onClose}
              aria-label="إغلاق"
              className="w-8 h-8 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {/* Step 1: Scope & Period Filters */}
            <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-zinc-900/60 border border-stone-200 dark:border-zinc-800 space-y-3">
              <div className="flex items-center gap-1.5 font-black text-zinc-800 dark:text-zinc-100">
                <Filter className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>نطاق وفترة التقرير</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'all', label: 'جميع البيانات' },
                    { id: 'month', label: 'شهر محدد' },
                    { id: 'year', label: 'سنة محددة' },
                    { id: 'custom', label: 'فترة مخصصة' },
                  ] as const
                ).map((item) => {
                  const active = scope === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setScope(item.id)}
                      className={`min-h-[38px] px-3 py-2 rounded-xl border font-black text-xs transition-colors cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-2xs'
                          : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-emerald-400'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {scope === 'month' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                    <span>اختر الشهر:</span>
                  </label>
                  <input
                    type="month"
                    value={selectedMonth}
                    disabled={isExporting}
                    onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                    dir="ltr"
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 font-mono font-bold text-xs text-zinc-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {scope === 'year' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                    <span>اختر السنة:</span>
                  </label>
                  <select
                    value={selectedYear}
                    disabled={isExporting}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    dir="ltr"
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 font-mono font-bold text-xs text-zinc-900 dark:text-white outline-none focus:border-emerald-500"
                  >
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {scope === 'custom' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700">
                    <span className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-1">
                      <CalendarRange className="w-3.5 h-3.5 text-emerald-600" />
                      <span>من تاريخ:</span>
                    </span>
                    <input
                      type="date"
                      value={startDate}
                      disabled={isExporting}
                      onChange={(e) => setStartDate(e.target.value)}
                      dir="ltr"
                      className="bg-transparent font-mono font-bold text-xs text-zinc-900 dark:text-white outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700">
                    <span className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-1">
                      <CalendarRange className="w-3.5 h-3.5 text-emerald-600" />
                      <span>إلى تاريخ:</span>
                    </span>
                    <input
                      type="date"
                      value={endDate}
                      disabled={isExporting}
                      onChange={(e) => setEndDate(e.target.value)}
                      dir="ltr"
                      className="bg-transparent font-mono font-bold text-xs text-zinc-900 dark:text-white outline-none"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Step 2: Live Preview Counts */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {[
                { label: 'عمليات لاكيس', count: previewCounts.caisseEntries },
                { label: 'مواعيد مكتملة', count: previewCounts.completedBookings },
                { label: 'معلقة / ملغاة', count: previewCounts.pendingCancelledBookings },
                { label: 'الزبناء', count: previewCounts.clients },
                { label: 'الأرشيف والطلبات', count: previewCounts.archivesAndRequests },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-center space-y-0.5"
                >
                  <div className="text-base font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {stat.count}
                  </div>
                  <div className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 leading-tight">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>

            {/* Step 3: Workbook Structure Overview */}
            <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900/50 border border-stone-200 dark:border-zinc-800 space-y-2">
              <div className="font-black text-zinc-800 dark:text-zinc-100 text-[11px]">
                أوراق العمل المضمنة داخل ملف Excel (6 أوراق منظمة):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {WORKBOOK_SHEETS.map((sheet, idx) => (
                  <div
                    key={sheet.id}
                    className="flex items-start gap-2 px-2.5 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800"
                  >
                    <span className="w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-mono font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div dir="ltr" className="font-mono font-bold text-[10.5px] text-zinc-900 dark:text-zinc-100 truncate text-right">
                        {sheet.id}
                      </div>
                      <div className="text-[10.5px] text-zinc-600 dark:text-zinc-400 leading-snug">
                        {sheet.labelAr}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Progress / Status Feedback */}
            {isExporting && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/35 space-y-2">
                <div className="flex items-center justify-between gap-2 text-emerald-900 dark:text-emerald-200 font-bold text-[11px]">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>{exportStatusText || 'جاري إنشاء ملف Excel...'}</span>
                  </span>
                  <span dir="ltr" className="font-mono font-black tabular-nums">
                    {exportProgress}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-emerald-200/70 dark:bg-emerald-950 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-200"
                    style={{ width: `${Math.min(100, Math.max(5, exportProgress))}%` }}
                  />
                </div>
              </div>
            )}

            {exportError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200 text-[11px] font-bold"
              >
                {exportError}
              </div>
            )}

            {lastSummary && !isExporting && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200 space-y-1">
                <div className="flex items-center gap-1.5 font-black text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>تم تصدير التقرير بنجاح:</span>
                  <span dir="ltr" className="font-mono underline">
                    {lastSummary.filename}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  6 أوراق عمل · الملخص المالي ({lastSummary.financialRows}) · تقارير الحلاقين (
                  {lastSummary.monthlyAnnualRows}) · الزبناء ({lastSummary.clientRows}) · المواعيد المكتملة (
                  {lastSummary.completedBookingRows}) · المعلقة/الملغاة (
                  {lastSummary.pendingCancelledBookingRows}) · الأرشيف والطلبات (
                  {lastSummary.archiveRequestRows})
                </p>
              </div>
            )}

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-200 dark:border-zinc-800">
              <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400">
                اسم الملف:{' '}
                <span dir="ltr" className="font-mono font-bold text-zinc-700 dark:text-zinc-200">
                  {`salon-boumlik-report-${businessToday}.xlsx`}
                </span>
              </div>
              <div className="flex items-center gap-2 ms-auto">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onClose}
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-bold text-xs cursor-pointer disabled:opacity-50"
                >
                  إغلاق
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleExport()}
                  className="min-h-[38px] px-4 sm:px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {isExporting ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" />
                  )}
                  <span>{isExporting ? 'جاري التصدير...' : 'تنزيل ملف Excel (.xlsx)'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

export const AdminExcelExportModal: React.FC<AdminExcelExportModalProps> = ({
  isOpen,
  ...rest
}) => {
  if (!isOpen) return null;
  return <AdminExcelExportModalBody {...rest} />;
};
