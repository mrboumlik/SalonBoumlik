import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarRange,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  Layers,
  Loader2,
  ShieldCheck,
  Users,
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
  getAuthoritativeCaisseEntryDate,
  getCaisseBarbersFromRoster,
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
  ALL_EXCEL_EXPORT_SECTIONS,
  computeExcelFilterPreviewCounts,
  ExcelExportFilter,
  ExcelExportScope,
  ExcelExportSection,
  ExcelExportSummary,
  exportSalonExcelWorkbook,
  getPlannedExcelSheetNames,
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

const SECTION_OPTIONS: Array<{ id: ExcelExportSection; label: string; sub: string }> = [
  { id: 'caisse', label: 'الحساب (لاكيس)', sub: 'الملخص + سجل العمليات' },
  { id: 'barbers', label: 'الحلاقين', sub: 'ورقة يومية لكل حلاق بمعادلات' },
  { id: 'settlements', label: 'التصفيات', sub: 'الدورات والتقارير المغلقة' },
  { id: 'credits', label: 'الكريدي', sub: 'الذمم المفتوحة والتفاصيل' },
  { id: 'clients', label: 'الزبناء', sub: 'دليل الزبناء والزيارات' },
  { id: 'bookings', label: 'الحجوزات', sub: 'المكتملة والمعلقة والملغاة' },
  { id: 'loyalty', label: 'الولاء', sub: 'نقاط ومكافآت الزبناء' },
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
  const [selectedDay, setSelectedDay] = useState<string>(() => businessToday);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => businessToday.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState<string>(() => businessToday.slice(0, 4));
  const [startDate, setStartDate] = useState<string>(() => `${businessToday.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState<string>(() => businessToday);

  const [selectedSections, setSelectedSections] = useState<ExcelExportSection[]>(() => [
    ...ALL_EXCEL_EXPORT_SECTIONS,
  ]);
  const [selectedBarberIds, setSelectedBarberIds] = useState<string[]>([]); // empty = all
  const [includeTrialMonths, setIncludeTrialMonths] = useState<boolean>(false);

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

  const availableBarbers = useMemo(
    () => getCaisseBarbersFromRoster(barberRoster, caisseEntries),
    [barberRoster, caisseEntries]
  );

  const availableYears = useMemo(() => {
    const years = new Set<string>([businessToday.slice(0, 4)]);
    for (const e of caisseEntries) {
      const y = getAuthoritativeCaisseEntryDate(e).slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    for (const b of bookings) {
      const y = String(b.date || b.createdAt || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    return Array.from(years).sort().reverse();
  }, [bookings, caisseEntries, businessToday]);

  const allSectionsSelected = selectedSections.length === ALL_EXCEL_EXPORT_SECTIONS.length;

  const toggleSection = (sec: ExcelExportSection) => {
    setSelectedSections((prev) =>
      prev.includes(sec) ? prev.filter((item) => item !== sec) : [...prev, sec]
    );
  };

  const toggleAllSections = () => {
    setSelectedSections(allSectionsSelected ? [] : [...ALL_EXCEL_EXPORT_SECTIONS]);
  };

  const toggleBarber = (barberId: string) => {
    setSelectedBarberIds((prev) => {
      if (prev.length === 0) {
        // Switching from "All" to single selected barber
        return [barberId];
      }
      if (prev.includes(barberId)) {
        const next = prev.filter((id) => id !== barberId);
        return next;
      }
      const next = [...prev, barberId];
      return next.length === availableBarbers.length ? [] : next;
    });
  };

  const filter: ExcelExportFilter = useMemo(
    () => ({
      scope,
      day: selectedDay,
      month: selectedMonth,
      year: selectedYear,
      startDate,
      endDate,
      sections: selectedSections,
      selectedBarberIds: selectedBarberIds.length > 0 ? selectedBarberIds : undefined,
      includeTrialMonths,
    }),
    [
      scope,
      selectedDay,
      selectedMonth,
      selectedYear,
      startDate,
      endDate,
      selectedSections,
      selectedBarberIds,
      includeTrialMonths,
    ]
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

  const previewCounts = useMemo(() => computeExcelFilterPreviewCounts(payload), [payload]);
  const plannedSheets = useMemo(() => getPlannedExcelSheetNames(payload), [payload]);

  const showBarberPicker =
    selectedSections.includes('barbers') ||
    selectedSections.includes('caisse') ||
    selectedSections.includes('credits') ||
    selectedSections.includes('bookings') ||
    selectedSections.includes('settlements');

  const handleExport = async () => {
    if (isExporting || selectedSections.length === 0) return;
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

  const expectedFilename = `salon-boumlik-report-${
    scope === 'day'
      ? selectedDay
      : scope === 'month'
      ? selectedMonth
      : scope === 'year'
      ? selectedYear
      : businessToday
  }.xlsx`;

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center p-2.5 sm:p-4 bg-black/45"
        onClick={() => !isExporting && onClose()}
      >
        <div
          dir="rtl"
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-700 shadow-lg text-xs"
        >
          {/* Header */}
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-white dark:bg-[#141720] border-b border-stone-200 dark:border-zinc-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base font-black text-zinc-900 dark:text-white truncate">
                    {pickLang(lang, {
                      ar: 'تصدير مخصص Excel (.xlsx)',
                      fr: 'Export sélectif Excel (.xlsx)',
                      amz: 'ⴰⵙⵙⵓⴼⵖ Excel (.xlsx)',
                      en: 'Selective Excel Export (.xlsx)',
                      es: 'Exportación selectiva Excel (.xlsx)',
                      zh: '选择性导出 Excel (.xlsx)',
                      pt: 'Exportação seletiva Excel (.xlsx)',
                      de: 'Selektiver Excel-Export (.xlsx)',
                      hi: 'चयनित Excel निर्यात (.xlsx)',
                    })}
                  </h3>
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-[10px] font-black text-amber-800 dark:text-amber-300 inline-flex items-center gap-1 shrink-0">
                    <ShieldCheck className="w-3 h-3" />
                    <span>الإدارة</span>
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                  اختر الأقسام والفترة والحلاقين · التواريخ معتمدة من السيرفر تلقائياً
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

          <div className="p-4 sm:p-5 space-y-3.5">
            {/* 1. Sections Multi-Select */}
            <div className="p-3 rounded-2xl bg-stone-50 dark:bg-zinc-900/60 border border-stone-200 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-black text-zinc-800 dark:text-zinc-100">
                  <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>الأقسام المطلوبة</span>
                  <span className="text-[10.5px] font-mono text-zinc-500">
                    ({selectedSections.length}/{ALL_EXCEL_EXPORT_SECTIONS.length})
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={toggleAllSections}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-[10.5px] font-black text-emerald-700 dark:text-emerald-300 hover:border-emerald-400 cursor-pointer disabled:opacity-50"
                >
                  {allSectionsSelected ? 'إلغاء الكل' : 'تحديد الكل'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {SECTION_OPTIONS.map((sec) => {
                  const checked = selectedSections.includes(sec.id);
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      disabled={isExporting}
                      onClick={() => toggleSection(sec.id)}
                      className={`flex items-start gap-2 p-2 rounded-xl border text-right transition-colors cursor-pointer disabled:opacity-60 ${
                        checked
                          ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-400 dark:border-emerald-500/60'
                          : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-700 hover:border-stone-300'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                          checked
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white dark:bg-zinc-950 border-stone-300 dark:border-zinc-600'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <div className="min-w-0">
                        <div className="font-black text-[11px] text-zinc-900 dark:text-white leading-tight">
                          {sec.label}
                        </div>
                        <div className="text-[9.5px] text-zinc-500 dark:text-zinc-400 leading-tight mt-0.5">
                          {sec.sub}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Barber Picker */}
            {showBarberPicker && (
              <div className="p-3 rounded-2xl bg-stone-50 dark:bg-zinc-900/60 border border-stone-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-black text-zinc-800 dark:text-zinc-100">
                    <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>الحلاقين المضمنين</span>
                  </div>
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => setSelectedBarberIds([])}
                    className={`px-2.5 py-0.5 rounded-lg border text-[10.5px] font-black cursor-pointer ${
                      selectedBarberIds.length === 0
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white dark:bg-zinc-800 border-stone-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    الكل ({availableBarbers.length})
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availableBarbers.map((barber) => {
                    const isPicked =
                      selectedBarberIds.length === 0 || selectedBarberIds.includes(barber.id);
                    return (
                      <button
                        key={barber.id}
                        type="button"
                        disabled={isExporting}
                        onClick={() => toggleBarber(barber.id)}
                        className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 ${
                          isPicked
                            ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-400 dark:border-emerald-500/60 text-emerald-900 dark:text-emerald-200'
                            : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {isPicked && <Check className="w-3 h-3 text-emerald-600 shrink-0" />}
                        <span>{barber.arName || barber.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. Scope & Period Filters */}
            <div className="p-3 rounded-2xl bg-stone-50 dark:bg-zinc-900/60 border border-stone-200 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center gap-1.5 font-black text-zinc-800 dark:text-zinc-100">
                <Filter className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>الفترة الزمنية</span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {(
                  [
                    { id: 'day', label: 'اليوم' },
                    { id: 'month', label: 'الشهر' },
                    { id: 'year', label: 'السنة' },
                    { id: 'all', label: 'الكل' },
                    { id: 'custom', label: 'مخصص' },
                  ] as const
                ).map((item) => {
                  const active = scope === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setScope(item.id)}
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border font-black text-xs transition-colors cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-emerald-400'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {scope === 'day' && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                    <span>اختر اليوم:</span>
                  </label>
                  <input
                    type="date"
                    value={selectedDay}
                    disabled={isExporting}
                    onChange={(e) => e.target.value && setSelectedDay(e.target.value)}
                    dir="ltr"
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 font-mono font-bold text-xs text-zinc-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {scope === 'month' && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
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
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                  <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700">
                    <span className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-1">
                      <CalendarRange className="w-3.5 h-3.5 text-emerald-600" />
                      <span>من:</span>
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
                      <span>إلى:</span>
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

              {(scope === 'all' || scope === 'year') && (
                <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeTrialMonths}
                    disabled={isExporting}
                    onChange={(e) => setIncludeTrialMonths(e.target.checked)}
                    className="w-4 h-4 rounded accent-emerald-600"
                  />
                  <span className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                    تضمين الشهور التجريبية (10 و11) في نفس الحسابات
                    {!includeTrialMonths && previewCounts.trialEntries > 0 && (
                      <span className="text-amber-700 dark:text-amber-400">
                        {' '}
                        (معزولة في ورقة «تجريبي (10-11)»: {previewCounts.trialEntries} عملية)
                      </span>
                    )}
                  </span>
                </label>
              )}
            </div>

            {/* 4. Live Preview Counts */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {[
                { label: 'لاكيس', count: previewCounts.caisseEntries },
                { label: 'التصفيات', count: previewCounts.settlements },
                { label: 'الكريدي', count: previewCounts.credits },
                { label: 'الزبناء', count: previewCounts.clients },
                { label: 'الحجوزات', count: previewCounts.completedBookings + previewCounts.pendingCancelledBookings },
                { label: 'الولاء', count: previewCounts.loyalty },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-center"
                >
                  <div className="text-sm font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {stat.count}
                  </div>
                  <div className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>

            {/* 5. Planned Sheets Preview */}
            <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900/50 border border-stone-200 dark:border-zinc-800 space-y-1.5">
              <div className="font-black text-zinc-800 dark:text-zinc-100 text-[11px]">
                أوراق Excel التي سيتم إنشاؤها ({plannedSheets.length}):
              </div>
              {plannedSheets.length === 0 ? (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 font-bold">
                  اختر قسماً واحداً على الأقل لبدء التصدير.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {plannedSheets.map((name, idx) => (
                    <span
                      key={name}
                      className="px-2 py-1 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-[10.5px] font-bold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1"
                    >
                      <span className="text-[9.5px] font-mono text-emerald-700 dark:text-emerald-400">
                        {idx + 1}
                      </span>
                      <span>{name}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Progress / Error / Success */}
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
                  <span>تم التصدير بنجاح:</span>
                  <span dir="ltr" className="font-mono underline">
                    {lastSummary.filename}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  {lastSummary.sheetCount} أوراق: {lastSummary.includedSheets.join(' · ')}
                  {lastSummary.trialRows > 0 && !includeTrialMonths
                    ? ` (تجريبي معزول: ${lastSummary.trialRows})`
                    : ''}
                </p>
              </div>
            )}

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200 dark:border-zinc-800">
              <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400">
                الملف:{' '}
                <span dir="ltr" className="font-mono font-bold text-zinc-700 dark:text-zinc-200">
                  {expectedFilename}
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
                  disabled={isExporting || selectedSections.length === 0}
                  onClick={() => void handleExport()}
                  className="min-h-[38px] px-4 sm:px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isExporting ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" />
                  )}
                  <span>{isExporting ? 'جاري التصدير...' : 'تنزيل Excel (.xlsx)'}</span>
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
