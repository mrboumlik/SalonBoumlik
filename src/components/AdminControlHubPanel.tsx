import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Landmark,
  LayoutGrid,
  Palette,
  QrCode,
  Scissors,
  Settings,
  ShieldCheck,
  Tag,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  Sliders,
} from 'lucide-react';
import {
  AppointmentBooking,
  BarberProfileOverride,
  BarberScheduleConfig,
  CaisseEntry,
  ClientCreditRecord,
  CreditDisputeRecord,
  CreditSettlementRequest,
  RosterMemberAccount,
  SalonProfileSettings,
} from '../types';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { getBarberIdentityTokens } from '../utils/barberIdentity';
import { getMergedBarbers } from '../utils/barberProfileStore';
import { getActiveRosterBarbers, getArchivedRosterBarbers } from '../utils/barberRosterStore';
import {
  addDaysYmd,
  evaluateBarberDayAvailability,
  getLocalTodayString,
} from '../utils/barberScheduleStore';
import {
  BarberQrCardSubject,
  buildBarberBookingUrl,
  downloadBarberChairQrCardPng,
  toBarberQrSubjectFromRoster,
} from '../utils/barberQr';
import {
  computeShopDrawerTotals,
  getEffectiveCaisseCreditRemaining,
  getSalonBusinessDate,
  matchesCaisseBarber,
  useCaisseCycles,
  useCaisseSettings,
  useCaisseSettlements,
} from '../utils/caisseStore';
import {
  buildUnifiedClientCreditAccounts,
  getEffectiveManualCreditRemaining,
} from '../utils/creditRegistryStore';
import {
  DEFAULT_GA4_MEASUREMENT_ID,
  GTM_CONTAINER_ID,
  getConfiguredGaMeasurementId,
} from '../utils/analytics';
import { CIH_BANK_DETAILS } from '../utils/cihReceipt';
import { safeCopyToClipboard } from '../utils/safeBrowser';
import { showToast } from '../utils/notifications';
import { AdminExcelExportModal } from './AdminExcelExportModal';
import { AdminQuotaArchiveCard } from './AdminQuotaArchiveCard';
import { BarberQrCardModal } from './BarberQrCardModal';
import { PrintablePriceMenuModal } from './PrintablePriceMenuModal';

export type AdminHubTargetSection =
  | 'hub'
  | 'bookings'
  | 'queue'
  | 'caisse'
  | 'credits'
  | 'staff'
  | 'schedules'
  | 'profile'
  | 'pricing'
  | 'analytics'
  | 'summary'
  | 'crm'
  | 'loyalty'
  | 'waitlist'
  | 'reviews'
  | 'shifts'
  | 'booking_tracking_config'
  | 'site_brand_studio';

interface AdminControlHubPanelProps {
  bookings: AppointmentBooking[];
  todayStr: string;
  barberRoster: RosterMemberAccount[];
  barberProfiles: Partial<Record<string, BarberProfileOverride>>;
  barberSchedules: Record<string, BarberScheduleConfig>;
  caisseEntries: CaisseEntry[];
  manualCredits: ClientCreditRecord[];
  creditDisputes: CreditDisputeRecord[];
  settlementRequests: CreditSettlementRequest[];
  salonSettings: SalonProfileSettings;
  onNavigateSection: (section: AdminHubTargetSection, barberFilter?: string) => void;
  onOpenSettings: () => void;
  onOpenQrGenerator: () => void;
  onOpenWalkIn: (barberId?: string) => void;
}

function formatMAD(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
  return safe.toLocaleString('en-US');
}

export const AdminControlHubPanel: React.FC<AdminControlHubPanelProps> = ({
  bookings,
  todayStr,
  barberRoster,
  barberProfiles,
  barberSchedules,
  caisseEntries,
  manualCredits,
  creditDisputes,
  settlementRequests,
  salonSettings,
  onNavigateSection,
  onOpenSettings,
  onOpenQrGenerator,
  onOpenWalkIn,
}) => {
  const { lang } = useLanguage();
  const caisseSettings = useCaisseSettings();
  const caisseCycles = useCaisseCycles();
  const caisseSettlements = useCaisseSettlements();
  const [qrModalBarber, setQrModalBarber] = useState<BarberQrCardSubject | null>(null);
  const [copiedBarberUrlId, setCopiedBarberUrlId] = useState<string | null>(null);
  const [downloadingBarberId, setDownloadingBarberId] = useState<string | null>(null);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [priceMenuOpen, setPriceMenuOpen] = useState(false);

  const activeBarbers = useMemo(
    () => getActiveRosterBarbers(barberRoster).filter((m) => m.role !== 'caisse'),
    [barberRoster]
  );
  const archivedBarbers = useMemo(
    () => getArchivedRosterBarbers(barberRoster),
    [barberRoster]
  );
  const mergedBarbers = useMemo(
    () => getMergedBarbers(barberProfiles, barberRoster),
    [barberProfiles, barberRoster]
  );

  // 1) Live Bookings & Per-Barber Live Status
  const bookingSummary = useMemo(() => {
    const todayItems = bookings.filter((b) => b.date === todayStr);
    const pendingItems = bookings.filter((b) =>
      ['pending', 'pending_quote', 'flexible_pending'].includes(b.status)
    );
    const todayConfirmed = todayItems.filter((b) => b.status === 'confirmed').length;
    const todayCompleted = todayItems.filter((b) => b.status === 'completed').length;

    const perBarber = activeBarbers.map((member) => {
      const merged = mergedBarbers.find((b) => b.id === member.id);
      const tone = getBarberIdentityTokens(member.id, member.nameAr, member.colorKey);
      const barberBookingsToday = todayItems.filter((b) =>
        matchesCaisseBarber(b.barberId, b.barberName, member.id, barberRoster)
      );
      const pendingForBarber = bookings.filter(
        (b) =>
          ['pending', 'pending_quote', 'flexible_pending'].includes(b.status) &&
          matchesCaisseBarber(b.barberId, b.barberName, member.id, barberRoster)
      ).length;
      const confirmedToday = barberBookingsToday.filter((b) => b.status === 'confirmed').length;
      const completedToday = barberBookingsToday.filter((b) => b.status === 'completed').length;

      const todayAvail = evaluateBarberDayAvailability(
        member.id,
        todayStr,
        barberSchedules,
        bookings,
        30
      );
      const tomorrowStr = addDaysYmd(getLocalTodayString(), 1);
      const tomorrowAvail = evaluateBarberDayAvailability(
        member.id,
        tomorrowStr,
        barberSchedules,
        bookings,
        30
      );

      return {
        member,
        displayName: merged ? pickLang(lang, merged.name) : member.nameAr,
        tone,
        pendingCount: pendingForBarber,
        confirmedToday,
        completedToday,
        totalToday: barberBookingsToday.length,
        todayAvail,
        nextOpenToday: todayAvail.availableSlots[0] || null,
        nextOpenTomorrow: tomorrowAvail.availableSlots[0] || null,
      };
    });

    return {
      todayTotal: todayItems.length,
      pendingTotal: pendingItems.length,
      todayConfirmed,
      todayCompleted,
      perBarber,
    };
  }, [activeBarbers, mergedBarbers, bookings, todayStr, barberRoster, barberSchedules, lang]);

  // 2) Unified Client Credits Overview (Read-Only Reuse)
  const creditSummary = useMemo(() => {
    const unified = buildUnifiedClientCreditAccounts(
      manualCredits,
      caisseEntries,
      barberRoster
    );
    const activeAccounts = unified.filter((a) => a.totalOwedMAD > 0);
    const totalRemainingMAD =
      Math.round(activeAccounts.reduce((s, a) => s + a.totalOwedMAD, 0) * 100) / 100;
    const multiBarberAccountsCount = activeAccounts.filter(
      (a) => a.barberBreakdowns.length > 1
    ).length;
    const openDisputes = creditDisputes.filter((d) => d.status !== 'resolved').length;
    const openManualCount = manualCredits.filter(
      (r) => getEffectiveManualCreditRemaining(r) > 0
    ).length;
    const openCaisseCreditCount = caisseEntries.filter(
      (e) => getEffectiveCaisseCreditRemaining(e) > 0
    ).length;

    return {
      activeClientsCount: activeAccounts.length,
      totalRemainingMAD,
      multiBarberAccountsCount,
      openDisputes,
      openEntriesCount: openManualCount + openCaisseCreditCount,
    };
  }, [manualCredits, caisseEntries, barberRoster, creditDisputes]);

  // 3) Caisse, Bank Transfers ("داز للبنك") & Settlements ("شحال هز") Overview — Reusing exact existing helpers!
  const caisseSummary = useMemo(() => {
    const businessDate = getSalonBusinessDate();
    const drawer = computeShopDrawerTotals({
      entries: caisseEntries,
      settingsMap: caisseSettings,
      cycles: caisseCycles,
      rosterMembers: barberRoster,
      scope: 'open_daily',
      date: businessDate,
      settlementsMap: caisseSettlements,
      respectDailyIntakeClose: true,
    });
    const pendingSettlementsCount = settlementRequests.filter(
      (req) => req.status === 'pending'
    ).length;
    const pendingBankEntriesCount = caisseEntries.filter(
      (e) => e.paymentMethod === 'online_bank' && e.serverTimestampPending
    ).length;
    const openCycle = computeShopDrawerTotals({
      entries: caisseEntries,
      settingsMap: caisseSettings,
      cycles: caisseCycles,
      rosterMembers: barberRoster,
      scope: 'open_cycle',
      date: businessDate,
      settlementsMap: caisseSettlements,
      respectDailyIntakeClose: false,
    });

    return {
      businessDate,
      cashInDrawerMAD: drawer.netTotalMAD,
      todayIncomeMAD: drawer.totalIncomeMAD,
      onlineBankOpenDailyMAD: drawer.totalOnlineBankIncomeMAD,
      onlineBankOpenCycleMAD: openCycle.totalOnlineBankIncomeMAD,
      openCycleTotalMAD: openCycle.netTotalMAD,
      pendingSettlementsCount,
      pendingBankEntriesCount,
      byBarber: openCycle.byBarber,
    };
  }, [
    caisseEntries,
    caisseSettings,
    caisseCycles,
    barberRoster,
    caisseSettlements,
    settlementRequests,
  ]);

  const gaMeasurementId = getConfiguredGaMeasurementId() || DEFAULT_GA4_MEASUREMENT_ID;

  const handleCopyBarberLink = async (member: RosterMemberAccount) => {
    const url = buildBarberBookingUrl(member.id);
    const copied = await safeCopyToClipboard(url);
    if (copied) {
      setCopiedBarberUrlId(member.id);
      window.setTimeout(() => {
        setCopiedBarberUrlId((prev) => (prev === member.id ? null : prev));
      }, 2000);
      showToast(
        pickLang(lang, {
          ar: `تم نسخ رابط الحجز المباشر لـ ${member.nameAr} ✓`,
          fr: `Lien direct copié pour ${member.nameFr} ✓`,
          amz: `ⵉⵜⵜⵓⵏⵖⵍ ⵓⵙⵖⵏ ⵏ ${member.nameAr} ✓`,
          en: `Direct booking link copied for ${member.nameFr} ✓`,
          es: `Enlace copiado para ${member.nameFr} ✓`,
          zh: `已复制 ${member.nameFr} 的直约链接 ✓`,
          pt: `Link copiado para ${member.nameFr} ✓`,
          de: `Direktlink für ${member.nameFr} kopiert ✓`,
          hi: `${member.nameFr} का सीधा बुकिंग लिंक कॉपी किया गया ✓`,
        }),
        '',
        'success'
      );
    }
  };

  const handleDownloadBarberCard = async (member: RosterMemberAccount) => {
    setDownloadingBarberId(member.id);
    try {
      await downloadBarberChairQrCardPng({
        barber: toBarberQrSubjectFromRoster(member),
        lang,
      });
      showToast(
        pickLang(lang, {
          ar: `تم تنزيل بطاقة QR لـ ${member.nameAr} ✓`,
          fr: `Carte QR téléchargée pour ${member.nameFr} ✓`,
          amz: `ⵜⵓⴳⴳⵯⵣ ⵜⴽⴰⵕⴹⴰ QR ⵏ ${member.nameAr} ✓`,
          en: `QR Card downloaded for ${member.nameFr} ✓`,
          es: `Tarjeta QR descargada para ${member.nameFr} ✓`,
          zh: `已下载 ${member.nameFr} 的二维码台卡 ✓`,
          pt: `Cartão QR transferido para ${member.nameFr} ✓`,
          de: `QR-Karte für ${member.nameFr} heruntergeladen ✓`,
          hi: `${member.nameFr} का QR कार्ड डाउनलोड हो गया ✓`,
        }),
        '',
        'success'
      );
    } catch {
      showToast(
        pickLang(lang, {
          ar: 'تعذر تنزيل بطاقة QR',
          fr: 'Téléchargement QR impossible',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵢⴰⴳⴳⵯⵣ QR',
          en: 'Could not download QR card',
          es: 'No se pudo descargar la tarjeta QR',
          zh: '无法下载二维码台卡',
          pt: 'Não foi possível transferir o cartão QR',
          de: 'QR-Karte konnte nicht heruntergeladen werden',
          hi: 'QR कार्ड डाउनलोड नहीं हो सका',
        }),
        '',
        'warning'
      );
    } finally {
      setDownloadingBarberId(null);
    }
  };

  return (
    <div className="space-y-5 pb-20 max-w-full min-w-0 overflow-x-clip">
      {/* Unified Admin Hub Top Header Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 max-w-full min-w-0 overflow-x-clip">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
            <LayoutGrid className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white break-words min-w-0">
                {pickLang(lang, {
                  ar: 'مركز التحكم والإشراف العام — الإدارة',
                  fr: 'Centre de Contrôle & Supervision — Admin',
                  amz: 'ⴰⵎⵎⴰⵙ ⵏ ⵓⵙⵡⵓⴷⴷⵓ ⴰⵎⴰⵜⴰⵢ — ⵜⴰⵎⵙⵙⵓⴳⵓⵔⵜ',
                  en: 'Unified Admin Control & Oversight Hub',
                  es: 'Centro Unificado de Control y Supervisión',
                  zh: '总管理员统一控制中心',
                  pt: 'Centro Unificado de Controlo e Supervisão',
                  de: 'Zentrale Admin-Steuerung & Übersicht',
                  hi: 'एकीकृत व्यवस्थापक नियंत्रण केंद्र',
                })}
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-[10px] font-black text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                <span>
                  {pickLang(lang, {
                    ar: 'وصول الإدارة فقط',
                    fr: 'Admin uniquement',
                    amz: 'ⵜⴰⵎⵙⵙⵓⴳⵓⵔⵜ ⴽⴰ',
                    en: 'Master Admin Only',
                    es: 'Solo Admin',
                    zh: '仅限总管理员',
                    pt: 'Apenas Admin',
                    de: 'Nur Hauptadmin',
                    hi: 'केवल मुख्य एडमिन',
                  })}
                </span>
              </span>
            </div>
            <p className="text-xs text-stone-600 dark:text-zinc-400 mt-0.5">
              {pickLang(lang, {
                ar: 'نظرة شاملة وفورية على المواعيد، حالة الحلاقين، الكريدي، صندوق لاكيس والتحويلات البنكية، روابط QR، والإحصائيات.',
                fr: 'Vue directe sur les RDV, état des barbiers, crédits clients, caisse & virements CIH, QR barbiers et statistiques.',
                amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵜⵓⵙⵔⵉⴷⵜ ⵖⴼ ⵉⵙⵉⵀⴰⵔⵏ, ⵉⵎⴽⵕⴰⴹⵏ, ⴰⴽⵔⵉⴷⵉ, ⵍⴰⴽⵉⵙ ⴷ QR.',
                en: 'Live oversight of bookings, barber chairs, credit ledger, Caisse/CIH bank transfers, barber QR links, and analytics.',
                es: 'Vista en vivo de citas, barberos, créditos, caja y transferencias CIH, enlaces QR y analíticas.',
                zh: '实时掌控今日预约、理发师状态、客户赊账、收银与 CIH 银行转账、理发师二维码及数据统计。',
                pt: 'Visão em direto de marcações, barbeiros, fiados, caixa e transferências CIH, QR e estatísticas.',
                de: 'Live-Übersicht über Termine, Friseure, Kredite, Kasse & Banküberweisungen, QR-Links und Analysen.',
                hi: 'बुकिंग, नाई स्थिति, उधार बही, कैश व बैंक ट्रांसफर, QR लिंक और एनालिटिक्स का लाइव अवलोकन।',
              })}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto min-w-0">
          <button
            type="button"
            onClick={() => onOpenWalkIn()}
            className="min-h-[38px] min-w-0 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs inline-flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer shadow-xs"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span className="min-w-0 truncate">
              {pickLang(lang, {
                ar: 'حجز مباشر (بدون حد)',
                fr: 'RDV Direct',
                amz: 'ⴰⵙⵉⵀⴰⵔ ⵓⵙⵔⵉⴷ',
                en: 'Walk-In Booking',
                es: 'Reserva directa',
                zh: '门店开单预约',
                pt: 'Marcação Direta',
                de: 'Walk-In Buchung',
                hi: 'सीधी बुकिंग',
              })}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setExcelModalOpen(true)}
            title={pickLang(lang, {
              ar: 'تصدير قاعدة البيانات والتقارير في ملف Excel (.xlsx)',
              fr: 'Exporter les rapports complets en Excel (.xlsx)',
              amz: 'ⴰⵙⵙⵓⴼⵖ ⵏ Excel (.xlsx)',
              en: 'Export full workbook report to Excel (.xlsx)',
              es: 'Exportar informe completo a Excel (.xlsx)',
              zh: '导出完整 Excel 报表 (.xlsx)',
              pt: 'Exportar relatório completo para Excel (.xlsx)',
              de: 'Vollständigen Bericht als Excel (.xlsx) exportieren',
              hi: 'पूर्ण रिपोर्ट Excel (.xlsx) में निर्यात करें',
            })}
            className="min-h-[38px] min-w-0 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 font-black text-xs inline-flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span className="min-w-0 truncate">
              {pickLang(lang, {
                ar: 'تصدير Excel (.xlsx)',
                fr: 'Exporter Excel (.xlsx)',
                amz: 'Excel (.xlsx)',
                en: 'Export Excel (.xlsx)',
                es: 'Exportar Excel (.xlsx)',
                zh: '导出 Excel (.xlsx)',
                pt: 'Exportar Excel (.xlsx)',
                de: 'Excel (.xlsx)',
                hi: 'Excel (.xlsx)',
              })}
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[38px] min-w-0 px-3 py-2 rounded-xl bg-stone-100 dark:bg-zinc-900 hover:bg-stone-200 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 font-bold text-xs inline-flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="min-w-0 truncate">
              {pickLang(lang, {
                ar: 'إعدادات الموقع وواتساب',
                fr: 'Paramètres Salon',
                amz: 'ⵜⵉⵙⵖⴰⵍ',
                en: 'Salon Settings',
                es: 'Ajustes Salón',
                zh: '门店设置',
                pt: 'Definições',
                de: 'Einstellungen',
                hi: 'सैलून सेटिंग्स',
              })}
            </span>
          </button>
        </div>
      </div>

      {/* Top 4 Quick Oversight KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* Card A: Bookings & Pending */}
        <button
          type="button"
          onClick={() => onNavigateSection('bookings', 'all')}
          className="text-start p-4 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 hover:border-amber-400 transition-all shadow-xs cursor-pointer space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center text-amber-700 dark:text-amber-400">
              <CalendarDays className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
              <span>
                {pickLang(lang, {
                  ar: 'فتح الحجوزات',
                  fr: 'Ouvrir RDV',
                  amz: 'ⵕⵥⵎ ⵉⵙⵉⵀⴰⵔⵏ',
                  en: 'Open Bookings',
                  es: 'Abrir Citas',
                  zh: '查看预约',
                  pt: 'Abrir Marcações',
                  de: 'Termine öffnen',
                  hi: 'बुकिंग खोलें',
                })}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">
              {pickLang(lang, {
                ar: 'حجوزات اليوم وطلبات الموافقة',
                fr: 'RDV du jour & demandes en attente',
                amz: 'ⵉⵙⵉⵀⴰⵔⵏ ⵏ ⵡⴰⵙⵙⴰ',
                en: 'Today Bookings & Pending Approval',
                es: 'Citas de hoy y pendientes',
                zh: '今日预约与待确认',
                pt: 'Marcações de hoje e pendentes',
                de: 'Heutige & offene Termine',
                hi: 'आज की बुकिंग और प्रतीक्षारत',
              })}
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-black text-slate-900 dark:text-white font-mono tabular-nums">
                {bookingSummary.todayTotal}
              </span>
              <span className="text-xs font-bold text-amber-700 dark:text-amber-300">
                ({bookingSummary.pendingTotal}{' '}
                {pickLang(lang, {
                  ar: 'بانتظار الموافقة',
                  fr: 'en attente',
                  amz: 'ⵉⵜⵜⵔⴰⵊⵓ',
                  en: 'pending',
                  es: 'pendientes',
                  zh: '待确认',
                  pt: 'pendentes',
                  de: 'offen',
                  hi: 'लंबित',
                })}
                )
              </span>
            </div>
          </div>
        </button>

        {/* Card B: Unified Credit Ledger */}
        <button
          type="button"
          onClick={() => onNavigateSection('credits')}
          className="text-start p-4 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 hover:border-orange-400 transition-all shadow-xs cursor-pointer space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/30 flex items-center justify-center text-orange-700 dark:text-orange-400">
              <CreditCard className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-bold text-orange-700 dark:text-orange-400 inline-flex items-center gap-1">
              <span>
                {pickLang(lang, {
                  ar: 'سجل الكريدي',
                  fr: 'Carnet Crédits',
                  amz: 'ⴰⵍⵓⴳ ⵏ ⵓⴽⵔⵉⴷⵉ',
                  en: 'Credit Ledger',
                  es: 'Registro Créditos',
                  zh: '赊账账本',
                  pt: 'Caderno Fiados',
                  de: 'Kreditbuch',
                  hi: 'उधार बही',
                })}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">
              {pickLang(lang, {
                ar: 'إجمالي الكريدي المفتوح بالهاتف الموحد',
                fr: 'Total crédits ouverts (par téléphone)',
                amz: 'ⴰⵎⵖⵔⵓⴷ ⵏ ⵓⴽⵔⵉⴷⵉ',
                en: 'Open Client Credits (Unified Phone)',
                es: 'Total créditos abiertos',
                zh: '未结赊账总额（按手机号合并）',
                pt: 'Total de fiados em aberto',
                de: 'Offene Kundenkredite gesamt',
                hi: 'कुल बकाया उधार (यूनिफाइड फोन)',
              })}
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-black text-slate-900 dark:text-white font-mono tabular-nums" dir="ltr">
                {formatMAD(creditSummary.totalRemainingMAD)} MAD
              </span>
              <span className="text-xs font-bold text-stone-600 dark:text-zinc-400">
                ({creditSummary.activeClientsCount}{' '}
                {pickLang(lang, {
                  ar: 'زبون',
                  fr: 'clients',
                  amz: 'ⵉⵎⵣⴷⴰⵖⵏ',
                  en: 'clients',
                  es: 'clientes',
                  zh: '位客户',
                  pt: 'clientes',
                  de: 'Kunden',
                  hi: 'ग्राहक',
                })}
                )
              </span>
            </div>
          </div>
        </button>

        {/* Card C: Caisse Drawer & Bank Transfers */}
        <button
          type="button"
          onClick={() => onNavigateSection('caisse')}
          className="text-start p-4 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 hover:border-emerald-400 transition-all shadow-xs cursor-pointer space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <Wallet className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
              <span>
                {pickLang(lang, {
                  ar: 'فتح لاكيس',
                  fr: 'Ouvrir Caisse',
                  amz: 'ⵕⵥⵎ ⵍⴰⴽⵉⵙ',
                  en: 'Open Caisse',
                  es: 'Abrir Caja',
                  zh: '打开收银台',
                  pt: 'Abrir Caixa',
                  de: 'Kasse öffnen',
                  hi: 'कैश खोलें',
                })}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">
              {pickLang(lang, {
                ar: 'صافي صندوق اليوم ("داز للبنك": CIH)',
                fr: 'Caisse nette du jour (CIH inclus)',
                amz: 'ⵍⴰⴽⵉⵙ ⵏ ⵡⴰⵙⵙⴰ',
                en: 'Open Daily Drawer & Bank Transfers',
                es: 'Caja neta del día y Banco CIH',
                zh: '今日实收净额与银行转账',
                pt: 'Caixa líquida de hoje & Banco',
                de: 'Heutige Kasse & Banküberweisungen',
                hi: 'आज का शुद्ध कैश और बैंक ट्रांसफर',
              })}
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-black text-emerald-700 dark:text-emerald-300 font-mono tabular-nums" dir="ltr">
                {formatMAD(caisseSummary.cashInDrawerMAD)} MAD
              </span>
              <span className="text-xs font-bold text-sky-700 dark:text-sky-300 font-mono" dir="ltr">
                · {formatMAD(caisseSummary.onlineBankOpenDailyMAD)} CIH
              </span>
            </div>
          </div>
        </button>

        {/* Card D: Barber Roster & QR Lifecycle */}
        <button
          type="button"
          onClick={() => onNavigateSection('staff')}
          className="text-start p-4 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 hover:border-blue-400 transition-all shadow-xs cursor-pointer space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 flex items-center justify-center text-blue-700 dark:text-blue-400">
              <QrCode className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-bold text-blue-700 dark:text-blue-400 inline-flex items-center gap-1">
              <span>
                {pickLang(lang, {
                  ar: 'إدارة الطاقم وQR',
                  fr: 'Équipe & QR',
                  amz: 'ⵜⴰⵔⴰⴱⴱⵓⵜ & QR',
                  en: 'Roster & QR',
                  es: 'Equipo y QR',
                  zh: '团队与二维码',
                  pt: 'Equipa e QR',
                  de: 'Team & QR',
                  hi: 'टीम और QR',
                })}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">
              {pickLang(lang, {
                ar: 'الحلاقون النشطون وروابط QR المباشرة',
                fr: 'Barbiers actifs & liens QR directs',
                amz: 'ⵉⵎⴽⵕⴰⴹⵏ ⵉⵜⵜⵓⵔⵎⵏ & QR',
                en: 'Active Barbers & Live QR Links',
                es: 'Barberos activos y enlaces QR',
                zh: '在职理发师与直约二维码',
                pt: 'Barbeiros ativos & QR direto',
                de: 'Aktive Friseure & QR-Links',
                hi: 'सक्रिय नाई और QR लिंक',
              })}
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-black text-slate-900 dark:text-white font-mono tabular-nums">
                {activeBarbers.length}
              </span>
              <span className="text-xs font-bold text-stone-600 dark:text-zinc-400">
                {pickLang(lang, {
                  ar: `نشطون (${archivedBarbers.length} مؤرشف)`,
                  fr: `actifs (${archivedBarbers.length} archivés)`,
                  amz: `ⵉⵜⵜⵓⵔⵎⵏ (${archivedBarbers.length})`,
                  en: `active (${archivedBarbers.length} archived)`,
                  es: `activos (${archivedBarbers.length} archivados)`,
                  zh: `在职 (${archivedBarbers.length} 已归档)`,
                  pt: `ativos (${archivedBarbers.length} arquivados)`,
                  de: `aktiv (${archivedBarbers.length} archiviert)`,
                  hi: `सक्रिय (${archivedBarbers.length} संग्रहित)`,
                })}
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* Main Oversight Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Live Bookings & Barber Chair Status */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3.5 min-w-0 max-w-full overflow-x-clip">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-zinc-800 pb-3 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <Scissors className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h3 className="text-sm font-black text-slate-900 dark:text-white min-w-0 break-words">
                {pickLang(lang, {
                  ar: 'حالة الحلاقين والحجوزات المباشرة',
                  fr: 'Statut en direct des barbiers & RDV',
                  amz: 'ⴰⴷⴷⴰⴷ ⵏ ⵉⵎⴽⵕⴰⴹⵏ ⴷ ⵉⵙⵉⵀⴰⵔⵏ',
                  en: 'Live Barber Status & Today Bookings',
                  es: 'Estado en vivo de barberos y citas',
                  zh: '理发师实时状态与今日预约',
                  pt: 'Estado ao vivo dos barbeiros e agenda',
                  de: 'Live-Status Friseure & Termine',
                  hi: 'लाइव नाई स्थिति और आज की बुकिंग',
                })}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => onNavigateSection('queue')}
                className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold cursor-pointer hover:bg-emerald-100"
              >
                {pickLang(lang, {
                  ar: 'الطابور المباشر',
                  fr: 'File en direct',
                  amz: 'ⴰⴱⵔⵉⴷ ⵓⵙⵔⵉⴷ',
                  en: 'Live Queue',
                  es: 'Cola en vivo',
                  zh: '实时排队',
                  pt: 'Fila ao vivo',
                  de: 'Live-Warteschlange',
                  hi: 'लाइव कतार',
                })}
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('schedules')}
                className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 text-[11px] font-bold cursor-pointer hover:border-amber-400"
              >
                {pickLang(lang, {
                  ar: 'الأوقات',
                  fr: 'Horaires',
                  amz: 'ⵉⴽⵓⴷⵏ',
                  en: 'Schedules',
                  es: 'Horarios',
                  zh: '排班',
                  pt: 'Horários',
                  de: 'Zeiten',
                  hi: 'समय',
                })}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {bookingSummary.perBarber.map((row) => (
              <div
                key={row.member.id}
                className={`p-3 rounded-xl border space-y-2 ${row.tone.cardSurfaceClass} ${row.tone.borderLeftClass}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${row.tone.dotClass}`} />
                    <span className="font-black text-xs text-slate-900 dark:text-white truncate">
                      {row.displayName}
                    </span>
                  </div>
                  {row.pendingCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-black text-[10px] font-mono font-black shrink-0">
                      +{row.pendingCount}{' '}
                      {pickLang(lang, {
                        ar: 'طلب',
                        fr: 'att.',
                        amz: 'ⵜⵓⵜⵜⵔⴰ',
                        en: 'pend',
                        es: 'pend',
                        zh: '待办',
                        pt: 'pend',
                        de: 'offen',
                        hi: 'लंबित',
                      })}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-700 dark:text-zinc-300">
                  <span className="font-semibold">
                    {row.todayAvail.isBarberOffDay
                      ? pickLang(lang, {
                          ar: 'عطلة اليوم',
                          fr: 'Repos aujourd’hui',
                          amz: 'ⴰⵙⵓⵏⴼⵓ ⴰⵙⵙⴰ',
                          en: 'Off today',
                          es: 'Libre hoy',
                          zh: '今日休息',
                          pt: 'Folga hoje',
                          de: 'Heute frei',
                          hi: 'आज अवकाश',
                        })
                      : row.nextOpenToday
                      ? pickLang(lang, {
                          ar: `أقرب وقت: ${row.nextOpenToday}`,
                          fr: `Prochain libre : ${row.nextOpenToday}`,
                          amz: `ⵉⵇⵔⴱ: ${row.nextOpenToday}`,
                          en: `Next open: ${row.nextOpenToday}`,
                          es: `Próximo: ${row.nextOpenToday}`,
                          zh: `最近空位：${row.nextOpenToday}`,
                          pt: `Próximo livre: ${row.nextOpenToday}`,
                          de: `Nächste frei: ${row.nextOpenToday}`,
                          hi: `अगला खाली: ${row.nextOpenToday}`,
                        })
                      : row.nextOpenTomorrow
                      ? pickLang(lang, {
                          ar: `اليوم عامر · غداً ${row.nextOpenTomorrow}`,
                          fr: `Complet · Demain ${row.nextOpenTomorrow}`,
                          amz: `ⵉⵞⵞⵓⵔ · ⴰⵣⴽⴽⴰ ${row.nextOpenTomorrow}`,
                          en: `Full today · Tmrw ${row.nextOpenTomorrow}`,
                          es: `Lleno hoy · Mañana ${row.nextOpenTomorrow}`,
                          zh: `今日已满 · 明日 ${row.nextOpenTomorrow}`,
                          pt: `Cheio hoje · Amanhã ${row.nextOpenTomorrow}`,
                          de: `Heute voll · Morgen ${row.nextOpenTomorrow}`,
                          hi: `आज पूरा · कल ${row.nextOpenTomorrow}`,
                        })
                      : pickLang(lang, {
                          ar: 'ممتلئ اليوم',
                          fr: 'Complet aujourd’hui',
                          amz: 'ⵉⵞⵞⵓⵔ ⴰⵙⵙⴰ',
                          en: 'Full today',
                          es: 'Lleno hoy',
                          zh: '今日已满',
                          pt: 'Cheio hoje',
                          de: 'Heute voll',
                          hi: 'आज पूरा',
                        })}
                  </span>
                  <span className="text-stone-400">·</span>
                  <span className="font-mono text-[10px] text-stone-600 dark:text-zinc-400">
                    {row.confirmedToday}✓ / {row.completedToday}{' '}
                    {pickLang(lang, {
                      ar: 'مكتمل',
                      fr: 'fin.',
                      amz: 'ⵉⵙⵎⴷ',
                      en: 'done',
                      es: 'hecho',
                      zh: '完成',
                      pt: 'conc.',
                      de: 'erl.',
                      hi: 'पूर्ण',
                    })}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onNavigateSection('bookings', row.member.id)}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-[11px] font-bold text-slate-800 dark:text-zinc-100 hover:border-amber-400 cursor-pointer"
                  >
                    {pickLang(lang, {
                      ar: 'عرض حجوزاته',
                      fr: 'Voir ses RDV',
                      amz: 'ⵥⵕ ⵉⵙⵉⵀⴰⵔⵏ',
                      en: 'View Bookings',
                      es: 'Ver citas',
                      zh: '查看预约',
                      pt: 'Ver marcações',
                      de: 'Termine ansehen',
                      hi: 'बुकिंग देखें',
                    })}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWalkIn(row.member.id)}
                    className="py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black cursor-pointer"
                  >
                    + {pickLang(lang, { ar: 'حجز', fr: 'RDV', amz: 'ⵃⵊⵣ', en: 'Add', es: 'Cita', zh: '加单', pt: 'Add', de: 'Neu', hi: 'जोड़ें' })}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2. Caisse, Bank Transfers ("داز للبنك") & Settlements ("شحال هز") */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3.5 min-w-0 max-w-full overflow-x-clip">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-zinc-800 pb-3 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <h3 className="text-sm font-black text-slate-900 dark:text-white min-w-0 break-words">
                {pickLang(lang, {
                  ar: 'إشراف لاكيس، البنك (CIH) والتصفية (شحال هز)',
                  fr: 'Supervision Caisse, Banque CIH & Règlements',
                  amz: 'ⴰⴹⴼⴰⵕ ⵏ ⵍⴰⴽⵉⵙ, ⵍⴱⴰⵏⴽ CIH & ⵓⵙⵉⴹⵏ',
                  en: 'Caisse Drawer, Bank Transfers & Settlements',
                  es: 'Caja, Transferencias CIH y Liquidaciones',
                  zh: '收银台、银行转账 (CIH) 与分成结算',
                  pt: 'Caixa, Transferências CIH e Acertos',
                  de: 'Kasse, CIH-Bank & Abrechnungen',
                  hi: 'कैश ड्रॉअर, CIH बैंक और निपटान',
                })}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('caisse')}
              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black cursor-pointer inline-flex items-center gap-1"
            >
              <span>
                {pickLang(lang, {
                  ar: 'إدارة لاكيس',
                  fr: 'Gérer Caisse',
                  amz: 'ⵙⵡⵓⴷⴷⵓ ⵍⴰⴽⵉⵙ',
                  en: 'Open Caisse',
                  es: 'Abrir Caja',
                  zh: '进入收银台',
                  pt: 'Gerir Caixa',
                  de: 'Kasse verwalten',
                  hi: 'कैश खोलें',
                })}
              </span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/30">
              <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                {pickLang(lang, {
                  ar: 'صافي صندوق اليوم',
                  fr: 'Caisse nette ouverte',
                  amz: 'ⵍⴰⴽⵉⵙ ⵏ ⵡⴰⵙⵙ',
                  en: 'Open Daily Drawer',
                  es: 'Caja diaria abierta',
                  zh: '今日待结实收',
                  pt: 'Caixa diário aberto',
                  de: 'Offene Tageskasse',
                  hi: 'आज का खुला कैश',
                })}
              </div>
              <div className="text-lg font-black text-slate-900 dark:text-white font-mono mt-0.5" dir="ltr">
                {formatMAD(caisseSummary.cashInDrawerMAD)} MAD
              </div>
              <div className="text-[10px] text-stone-600 dark:text-zinc-400">
                {pickLang(lang, {
                  ar: `المداخيل: ${formatMAD(caisseSummary.todayIncomeMAD)} MAD`,
                  fr: `Entrées : ${formatMAD(caisseSummary.todayIncomeMAD)} MAD`,
                  amz: `ⵉⴽⵛⵓⵎⵏ: ${formatMAD(caisseSummary.todayIncomeMAD)} MAD`,
                  en: `Income: ${formatMAD(caisseSummary.todayIncomeMAD)} MAD`,
                  es: `Ingresos: ${formatMAD(caisseSummary.todayIncomeMAD)} MAD`,
                  zh: `总收入：${formatMAD(caisseSummary.todayIncomeMAD)} MAD`,
                  pt: `Entradas: ${formatMAD(caisseSummary.todayIncomeMAD)} MAD`,
                  de: `Einnahmen: ${formatMAD(caisseSummary.todayIncomeMAD)} MAD`,
                  hi: `आय: ${formatMAD(caisseSummary.todayIncomeMAD)} MAD`,
                })}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-sky-50/80 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-500/30">
              <div className="flex items-center gap-1 text-[11px] font-bold text-sky-800 dark:text-sky-300">
                <Landmark className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {pickLang(lang, {
                    ar: 'داز للبنك (CIH)',
                    fr: 'Passé en banque (CIH)',
                    amz: 'ⵉⵣⵔⵉ ⵙ ⵍⴱⴰⵏⴽ',
                    en: 'Sent to Bank (CIH)',
                    es: 'Banco CIH',
                    zh: '银行转账 (CIH)',
                    pt: 'Transferido Banco (CIH)',
                    de: 'Banktransfer (CIH)',
                    hi: 'बैंक ट्रांसफर (CIH)',
                  })}
                </span>
              </div>
              <div className="text-lg font-black text-slate-900 dark:text-white font-mono mt-0.5" dir="ltr">
                {formatMAD(caisseSummary.onlineBankOpenCycleMAD)} MAD
              </div>
              <div className="text-[10px] text-sky-900/80 dark:text-sky-200/80 font-mono truncate" dir="ltr">
                {CIH_BANK_DETAILS.accountHolder} · {CIH_BANK_DETAILS.accountNumber}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-500/30">
              <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                {pickLang(lang, {
                  ar: 'الدورة المفتوحة (شحال هز)',
                  fr: 'Cycle ouvert (Parts)',
                  amz: 'ⵜⴰⵡⴰⵍⴰ ⵉⵕⵥⵎⵏ',
                  en: 'Open Cycle (Shares)',
                  es: 'Ciclo abierto',
                  zh: '本周期未结净额',
                  pt: 'Ciclo aberto',
                  de: 'Offener Zyklus',
                  hi: 'खुला चक्र',
                })}
              </div>
              <div className="text-lg font-black text-slate-900 dark:text-white font-mono mt-0.5" dir="ltr">
                {formatMAD(caisseSummary.openCycleTotalMAD)} MAD
              </div>
              <div className="text-[10px] text-amber-900/80 dark:text-amber-200/80">
                {caisseSummary.pendingSettlementsCount > 0
                  ? pickLang(lang, {
                      ar: `${caisseSummary.pendingSettlementsCount} طلب تصفية معلق`,
                      fr: `${caisseSummary.pendingSettlementsCount} demande(s) en attente`,
                      amz: `${caisseSummary.pendingSettlementsCount} ⵉⵙⵓⵜⵓⵔⵏ`,
                      en: `${caisseSummary.pendingSettlementsCount} settlement req(s)`,
                      es: `${caisseSummary.pendingSettlementsCount} solicitudes`,
                      zh: `${caisseSummary.pendingSettlementsCount} 条待审结算请求`,
                      pt: `${caisseSummary.pendingSettlementsCount} pedidos pendentes`,
                      de: `${caisseSummary.pendingSettlementsCount} offene Anträge`,
                      hi: `${caisseSummary.pendingSettlementsCount} लंबित अनुरोध`,
                    })
                  : pickLang(lang, {
                      ar: 'صافي لكل حلاق جاهز بالتفصيل',
                      fr: 'Détail net par barbier prêt',
                      amz: 'ⵉⵙⵉⴹⴰⵏ ⵏ ⴽⵓ ⴰⵎⴽⵕⴰⴹ',
                      en: 'Per-barber split live & synced',
                      es: 'Detalle por barbero al día',
                      zh: '每位理发师分成实时同步',
                      pt: 'Detalhe por barbeiro ao vivo',
                      de: 'Friseur-Anteile live synchron',
                      hi: 'प्रति नाई हिस्सा लाइव सिंक',
                    })}
              </div>
            </div>
          </div>

          {/* Read-only per-barber net split summary ("شحال هز") */}
          <div className="rounded-xl bg-stone-50 dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800 p-3 space-y-2 text-xs">
            <div className="font-black text-[11px] text-stone-700 dark:text-zinc-300 flex items-center justify-between">
              <span>
                {pickLang(lang, {
                  ar: 'حصة كل حلاق من الدورة المفتوحة ("شحال هز") — بدون تعديل الحسابات:',
                  fr: 'Part nette ouverte par barbier (« شحال هز ») :',
                  amz: 'ⵜⴰⵡⵓⵔⵉ ⵏ ⴽⵓ ⴰⵎⴽⵕⴰⴹ:',
                  en: 'Open Cycle Barber Split Summary:',
                  es: 'Resumen de parte neta por barbero:',
                  zh: '当前周期理发师应得净额概览：',
                  pt: 'Resumo da parte líquida por barbeiro:',
                  de: 'Offener Friseur-Anteil je Mitarbeiter:',
                  hi: 'खुले चक्र में प्रति नाई शुद्ध हिस्सा:',
                })}
              </span>
              <span className="font-mono text-[10px] text-stone-500">{caisseSummary.businessDate}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {caisseSummary.byBarber.slice(0, 8).map((bRow) => {
                const tone = getBarberIdentityTokens(bRow.barberId, bRow.arName);
                return (
                  <div
                    key={bRow.barberId}
                    className={`px-2.5 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 ${tone.borderLeftClass}`}
                  >
                    <div className="font-bold text-[11px] text-slate-900 dark:text-white truncate">
                      {bRow.arName}
                    </div>
                    <div className="font-mono font-black text-xs text-emerald-700 dark:text-emerald-400 mt-0.5" dir="ltr">
                      {formatMAD(bRow.barberNetShareMAD)} MAD
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Credits + Barber QR Lifecycle + Analytics Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 3. Client Credits Oversight & Quick Jump */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs flex flex-col justify-between space-y-3 min-w-0 max-w-full overflow-x-clip">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-zinc-800 pb-2.5 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <CreditCard className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white min-w-0 break-words">
                  {pickLang(lang, {
                    ar: 'كشف الكريدي الموحد',
                    fr: 'Suivi Crédits Clients',
                    amz: 'ⴰⵍⵓⴳ ⵏ ⵓⴽⵔⵉⴷⵉ',
                    en: 'Client Credit Ledger',
                    es: 'Control de Créditos',
                    zh: '客户赊账总览',
                    pt: 'Controlo de Fiados',
                    de: 'Kundenkredit-Übersicht',
                    hi: 'ग्राहक उधार नियंत्रण',
                  })}
                </h3>
              </div>
              {creditSummary.openDisputes > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[10px] font-black">
                  {creditSummary.openDisputes}{' '}
                  {pickLang(lang, {
                    ar: 'مراجعة',
                    fr: 'litige',
                    amz: 'ⵜⴰⵣⴳⵍⵜ',
                    en: 'review',
                    es: 'revisión',
                    zh: '争议',
                    pt: 'revisão',
                    de: 'Prüfung',
                    hi: 'विवाद',
                  })}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-orange-50/70 dark:bg-orange-950/25 border border-orange-200 dark:border-orange-500/30">
                <div className="text-[10px] font-bold text-orange-800 dark:text-orange-300">
                  {pickLang(lang, {
                    ar: 'المتبقي الكلي',
                    fr: 'Solde restant',
                    amz: 'ⴰⵎⵖⵔⵓⴷ',
                    en: 'Total Balance',
                    es: 'Saldo total',
                    zh: '总未结余额',
                    pt: 'Saldo total',
                    de: 'Offener Saldo',
                    hi: 'कुल बकाया',
                  })}
                </div>
                <div className="font-mono font-black text-sm text-slate-900 dark:text-white mt-0.5" dir="ltr">
                  {formatMAD(creditSummary.totalRemainingMAD)} MAD
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                <div className="text-[10px] font-bold text-stone-600 dark:text-zinc-400">
                  {pickLang(lang, {
                    ar: 'ديون متعددة الحلاقين',
                    fr: 'Multi-barbiers',
                    amz: 'ⵎⵏⵏⴰⵡ ⵉⵎⴽⵕⴰⴹⵏ',
                    en: 'Multi-Barber',
                    es: 'Multi-barbero',
                    zh: '跨理发师欠款',
                    pt: 'Vários barbeiros',
                    de: 'Mehrere Friseure',
                    hi: 'बहु-नाई उधार',
                  })}
                </div>
                <div className="font-mono font-black text-sm text-slate-900 dark:text-white mt-0.5">
                  {creditSummary.multiBarberAccountsCount} / {creditSummary.activeClientsCount}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
              {pickLang(lang, {
                ar: 'ابحث بالاسم أو الهاتف، افتح سجل الزبون، أضف كريدي أو سجّل الأداء كاش (صندوق) أو بنكي (CIH).',
                fr: 'Recherche par nom/téléphone, fiche détaillée, ajout crédit ou règlement espèces/CIH.',
                amz: 'ⵔⵣⵓ ⵙ ⵉⵙⵎ ⵏⵖ ⵜⵉⵍⵉⴼⵓⵏ, ⵜⴼⵔⵓⵜ ⵙ ⵜⵓⵏⵏⵓⵏⵜ ⵏⵖ ⵍⴱⴰⵏⴽ.',
                en: 'Search by name/phone, open client detail logs, add credit, or log Cash/Caisse & CIH bank payments.',
                es: 'Busca por nombre/teléfono, abre ficha y registra pagos en efectivo o banco.',
                zh: '按姓名/手机号秒搜、查看客户完整账单明细、新增赊账或登记现金/银行回款。',
                pt: 'Pesquise por nome/telefone, veja o histórico completo e registe pagamentos.',
                de: 'Nach Name/Telefon suchen, Detailprotokoll öffnen und Bar-/Bankzahlungen buchen.',
                hi: 'नाम/फ़ोन से खोजें, पूरा लॉग देखें और नकद या बैंक भुगतान दर्ज करें।',
              })}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigateSection('credits')}
            className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            <span>
              {pickLang(lang, {
                ar: 'فتح سجل الكريدي الكامل',
                fr: 'Ouvrir le carnet crédits',
                amz: 'ⵕⵥⵎ ⴰⵍⵓⴳ ⵏ ⵓⴽⵔⵉⴷⵉ',
                en: 'Open Full Credit Ledger',
                es: 'Abrir registro de créditos',
                zh: '打开完整赊账管理',
                pt: 'Abrir caderno de fiados',
                de: 'Vollständiges Kreditbuch öffnen',
                hi: 'पूरी उधार बही खोलें',
              })}
            </span>
          </button>
        </div>

        {/* 4. Per-Barber QR Code Lifecycle & Direct Booking Links */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs flex flex-col justify-between space-y-3 min-w-0 max-w-full overflow-x-clip">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-zinc-800 pb-2.5 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white min-w-0 break-words">
                  {pickLang(lang, {
                    ar: 'روابط وبطاقات QR للحلاقين',
                    fr: 'Liens & Cartes QR Barbiers',
                    amz: 'ⵉⵙⵖⵡⴰⵏ & QR ⵏ ⵉⵎⴽⵕⴰⴹⵏ',
                    en: 'Per-Barber QR Lifecycle',
                    es: 'Enlaces y Tarjetas QR',
                    zh: '理发师专属二维码管理',
                    pt: 'Links e Cartões QR Barbeiros',
                    de: 'Friseur-QR-Codes & Links',
                    hi: 'प्रति नाई QR लिंक व कार्ड',
                  })}
                </h3>
              </div>
              <button
                type="button"
                onClick={onOpenQrGenerator}
                className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
              >
                {pickLang(lang, {
                  ar: 'QR الوصول',
                  fr: 'QR Check-in',
                  amz: 'QR ⵡⴰⴽⵛⵓⵎ',
                  en: 'Check-In QR',
                  es: 'QR Check-in',
                  zh: '签到 QR',
                  pt: 'QR Check-in',
                  de: 'Check-In QR',
                  hi: 'चेक-इन QR',
                })}
              </button>
            </div>

            <div className="space-y-1.5 max-h-52 overflow-y-auto pe-0.5">
              {activeBarbers.map((member) => {
                const tone = getBarberIdentityTokens(member.id, member.nameAr, member.colorKey);
                const isCopied = copiedBarberUrlId === member.id;
                const isDownloading = downloadingBarberId === member.id;
                return (
                  <div
                    key={member.id}
                    className={`px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${tone.cardSurfaceClass} ${tone.borderLeftClass}`}
                  >
                    <div className="min-w-0">
                      <div className="font-black text-slate-900 dark:text-white truncate">
                        {member.nameAr}
                      </div>
                      <div className="text-[10px] font-mono text-stone-500 dark:text-zinc-400 truncate" dir="ltr">
                        /b/{member.id}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyBarberLink(member)}
                        className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:border-amber-400 cursor-pointer"
                        title={pickLang(lang, {
                          ar: 'نسخ رابط الحجز المباشر',
                          fr: 'Copier le lien direct',
                          amz: 'ⵏⵖⵍ ⴰⵙⵖⵏ',
                          en: 'Copy direct booking link',
                          es: 'Copiar enlace directo',
                          zh: '复制直约链接',
                          pt: 'Copiar link direto',
                          de: 'Direktlink kopieren',
                          hi: 'सीधा लिंक कॉपी करें',
                        })}
                      >
                        {isCopied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrModalBarber(toBarberQrSubjectFromRoster(member))}
                        className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:border-amber-400 cursor-pointer"
                        title={pickLang(lang, {
                          ar: 'معاينة QR',
                          fr: 'Aperçu QR',
                          amz: 'ⴰⵙⴽⵏ QR',
                          en: 'Preview QR',
                          es: 'Ver QR',
                          zh: '预览二维码',
                          pt: 'Ver QR',
                          de: 'QR-Vorschau',
                          hi: 'QR प्रीव्यू',
                        })}
                      >
                        <QrCode className="w-3.5 h-3.5 text-amber-600" />
                      </button>
                      <button
                        type="button"
                        disabled={isDownloading}
                        onClick={() => void handleDownloadBarberCard(member)}
                        className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer disabled:opacity-60"
                        title={pickLang(lang, {
                          ar: 'تنزيل بطاقة PNG',
                          fr: 'Télécharger carte PNG',
                          amz: 'ⴰⴳⵯⵣ QR PNG',
                          en: 'Download QR Card PNG',
                          es: 'Descargar tarjeta PNG',
                          zh: '下载 PNG 台卡',
                          pt: 'Transferir cartão PNG',
                          de: 'QR-Karte PNG laden',
                          hi: 'QR कार्ड PNG डाउनलोड करें',
                        })}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateSection('staff')}
            className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-zinc-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span>
              {pickLang(lang, {
                ar: 'إضافة / إزالة الحلاقين والرموز',
                fr: 'Ajouter / Archiver barbiers & PINs',
                amz: 'ⵔⵏⵓ / ⴽⴽⵙ ⵉⵎⴽⵕⴰⴹⵏ & PIN',
                en: 'Add / Remove Barbers & PINs',
                es: 'Añadir / Retirar barberos y PIN',
                zh: '管理理发师增减与密码',
                pt: 'Gerir barbeiros e PINs',
                de: 'Friseure & PINs verwalten',
                hi: 'नाई जोड़ें/हटाएं और पिन बदलें',
              })}
            </span>
          </button>
        </div>

        {/* 5. Quick Analytics & Admin Shortcuts (Vercel Analytics + GA4 + GTM) */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs flex flex-col justify-between space-y-3 min-w-0 max-w-full overflow-x-clip">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-zinc-800 pb-2.5 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white min-w-0 break-words">
                  {pickLang(lang, {
                    ar: 'تحليلات الزوار وروابط المنصات',
                    fr: 'Analytics Vercel & Google (GA4)',
                    amz: 'ⵜⵉⵙⵍⴹⵉⵏ Vercel & Google',
                    en: 'Analytics & Telemetry Shortcuts',
                    es: 'Analíticas Vercel y Google',
                    zh: 'Vercel 与 Google 统计快捷入口',
                    pt: 'Atalhos Vercel & Google Analytics',
                    de: 'Vercel & Google Analytics',
                    hi: 'Vercel और Google एनालिटिक्स',
                  })}
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-[10px] font-black text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                <span>Live</span>
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <a
                href="https://vercel.com/analytics"
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 hover:border-slate-400 flex items-center justify-between gap-2 transition-colors"
              >
                <div className="min-w-0">
                  <div className="font-black text-slate-900 dark:text-white">Vercel Analytics</div>
                  <div className="text-[10px] text-stone-500 dark:text-zinc-400 truncate">
                    {pickLang(lang, {
                      ar: 'الزوار، الأجهزة وسرعة الموقع المباشرة',
                      fr: 'Visiteurs, appareils & vitesse du site',
                      amz: 'ⵉⵏⵔⵣⴰⴼⵏ & ⵜⴰⵣⵣⵍⴰ ⵏ ⵓⵙⵉⵜ',
                      en: 'Traffic, devices & live page views',
                      es: 'Visitas, dispositivos y velocidad',
                      zh: '实时访客流量、设备与访问速度',
                      pt: 'Tráfego, dispositivos e velocidade',
                      de: 'Besucher, Geräte & Seitenaufrufe',
                      hi: 'ट्रैफ़िक, डिवाइस और लाइव व्यूज़',
                    })}
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-stone-500 shrink-0" />
              </a>

              <a
                href="https://analytics.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 hover:border-amber-400 flex items-center justify-between gap-2 transition-colors"
              >
                <div className="min-w-0">
                  <div className="font-black text-slate-900 dark:text-white">Google Analytics (GA4)</div>
                  <div className="text-[10px] font-mono text-stone-600 dark:text-zinc-400 truncate" dir="ltr">
                    {gaMeasurementId} · {GTM_CONTAINER_ID}
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              </a>
            </div>

            <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800 text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
              {pickLang(lang, {
                ar: 'مسارات الإدارة (/admin) مستثناة تلقائياً لحماية الخصوصية. تأكيد الواتساب: ',
                fr: 'Les pages /admin sont exclues pour la confidentialité. Confirm. WhatsApp : ',
                amz: 'ⵜⵉⵙⵏⵉⵡⵉⵏ /admin ⵓⵔ ⵜⵜⵓⵃⵙⴰⴱⵏⵜ. WhatsApp : ',
                en: 'Private /admin routes are excluded automatically. WhatsApp confirm: ',
                es: 'Rutas /admin excluidas automáticamente. WhatsApp: ',
                zh: '后台 /admin 路径已自动排除统计以保护隐私。WhatsApp 确认：',
                pt: 'Rotas /admin excluídas automaticamente. WhatsApp: ',
                de: 'Private /admin-Seiten automatisch ausgeschlossen. WhatsApp: ',
                hi: 'गोपनीयता के लिए /admin मार्ग स्वचालित रूप से बाहर रखे गए हैं। WhatsApp: ',
              })}
              <strong className="text-slate-900 dark:text-white">
                {(salonSettings.whatsappBookingConfirmEnabled ?? true) ? 'ON' : 'OFF'}
              </strong>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onNavigateSection('analytics')}
              className="min-h-[38px] px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-300 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:bg-emerald-100"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, {
                  ar: 'تحليلات الصالون',
                  fr: 'Stats Salon',
                  amz: 'ⵜⵉⵙⵍⴹⵉⵏ',
                  en: 'Shop Analytics',
                  es: 'Estadísticas',
                  zh: '门店财务分析',
                  pt: 'Estatísticas',
                  de: 'Salon-Statistik',
                  hi: 'सैलून आंकड़े',
                })}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('pricing')}
              className="min-h-[38px] px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:bg-amber-100"
            >
              <Tag className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, {
                  ar: 'الأثمنة والخدمات',
                  fr: 'Tarifs & Offres',
                  amz: 'ⴰⵜⵉⴳⵏ',
                  en: 'Shop Prices',
                  es: 'Precios',
                  zh: '价目与套餐',
                  pt: 'Preços',
                  de: 'Preise',
                  hi: 'दाम व ऑफर',
                })}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Firestore Quota Meter & Paginated Monthly Archive */}
      <AdminQuotaArchiveCard />

      {/* Quick Jump Directory Strip for Secondary Admin Tools */}
      <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-2 text-xs max-w-full min-w-0 overflow-x-clip">
        <span className="font-black text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 min-w-0">
          <Building2 className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="min-w-0 break-words">
            {pickLang(lang, {
              ar: 'اختصارات سريعة للأقسام:',
              fr: 'Accès rapide aux outils :',
              amz: 'ⵉⵙⵖⵡⴰⵏ ⵉⵣⵔⴱⵏ :',
              en: 'Quick Tool Shortcuts:',
              es: 'Accesos rápidos:',
              zh: '管理模块快捷跳转：',
              pt: 'Atalhos rápidos:',
              de: 'Schnellzugriff:',
              hi: 'त्वरित शॉर्टकट:',
            })}
          </span>
        </span>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-1.5 w-full sm:w-auto min-w-0">
          <button
            type="button"
            onClick={() => onNavigateSection('crm')}
            className="min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 font-bold text-slate-700 dark:text-zinc-200 hover:border-amber-400 cursor-pointer inline-flex items-center gap-1.5"
          >
            <UserCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="min-w-0 line-clamp-2 break-words leading-tight">CRM</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('profile')}
            className="min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 font-bold text-slate-700 dark:text-zinc-200 hover:border-amber-400 cursor-pointer inline-flex items-center gap-1.5"
          >
            <Users className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span className="min-w-0 line-clamp-2 break-words leading-tight">
              {pickLang(lang, {
                ar: 'ملفات الحلاقين',
                fr: 'Profils barbiers',
                amz: 'ⵉⴼⴰⵢⵍⵓⵜⵏ',
                en: 'Barber Profiles',
                es: 'Perfiles',
                zh: '理发师资料',
                pt: 'Perfis',
                de: 'Profile',
                hi: 'प्रोफ़ाइल',
              })}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('waitlist')}
            className="min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 font-bold text-slate-700 dark:text-zinc-200 hover:border-amber-400 cursor-pointer inline-flex items-center gap-1.5"
          >
            <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span className="min-w-0 line-clamp-2 break-words leading-tight">
              {pickLang(lang, {
                ar: 'قائمة الانتظار',
                fr: "Liste d'attente",
                amz: 'ⵜⴰⵍⴳⴰⵎⵜ ⵏ ⵓⵔⴰⵊⵓ',
                en: 'Waitlist',
                es: 'Lista de espera',
                zh: '候补名单',
                pt: 'Lista de espera',
                de: 'Warteliste',
                hi: 'प्रतीक्षा सूची',
              })}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('booking_tracking_config')}
            className="min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 font-bold text-slate-700 dark:text-zinc-200 hover:border-amber-400 cursor-pointer inline-flex items-center gap-1.5"
          >
            <Sliders className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="min-w-0 line-clamp-2 break-words leading-tight">
              {pickLang(lang, {
                ar: 'الحجز والتتبع',
                fr: 'Config RDV',
                amz: 'ⵓⵙⵉⵀⴰⵔ',
                en: 'Booking & Tracking',
                es: 'Config Citas',
                zh: '预约与追踪',
                pt: 'Config. Marcações',
                de: 'Buchung & Tracking',
                hi: 'बुकिंग और ट्रैकिंग',
              })}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('site_brand_studio')}
            className="min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 font-bold text-slate-700 dark:text-zinc-200 hover:border-amber-400 cursor-pointer inline-flex items-center gap-1.5"
          >
            <Palette className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="min-w-0 line-clamp-2 break-words leading-tight">
              {pickLang(lang, {
                ar: 'تخصيص الموقع والهوية',
                fr: 'Studio Site & Marque',
                amz: 'ⴰⵙⵏⴼⵍ ⵏ ⵓⵙⵉⵜ',
                en: 'Site & Brand Studio',
                es: 'Estudio Marca',
                zh: '品牌与站点设置',
                pt: 'Estúdio da Marca',
                de: 'Marken-Studio',
                hi: 'ब्रांड स्टूडियो',
              })}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('summary')}
            className="min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 font-bold text-slate-700 dark:text-zinc-200 hover:border-amber-400 cursor-pointer inline-flex items-center gap-1.5"
          >
            <BarChart3 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="min-w-0 line-clamp-2 break-words leading-tight">
              {pickLang(lang, {
                ar: 'الموارد والأداء',
                fr: 'Ressources',
                amz: 'ⵉⵙⵓⴳⴰⵎ',
                en: 'Resources',
                es: 'Recursos',
                zh: '资源概览',
                pt: 'Recursos',
                de: 'Ressourcen',
                hi: 'संसाधन',
              })}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setPriceMenuOpen(true)}
            className="min-w-0 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-500/25 cursor-pointer inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="min-w-0 line-clamp-2 break-words leading-tight">
              {pickLang(lang, {
                ar: 'لائحة الأسعار (PDF/PNG)',
                fr: 'Menu Tarifs (PDF/PNG)',
                amz: 'ⵜⴰⵍⴳⴰⵎⵜ ⵏ ⵡⴰⵜⵉⴳⵏ',
                en: 'Price Menu (PDF/PNG)',
                es: 'Lista de Precios (PDF/PNG)',
                zh: '价目表打印 (PDF/PNG)',
                pt: 'Tabela de Preços (PDF/PNG)',
                de: 'Preisliste (PDF/PNG)',
                hi: 'मूल्य सूची (PDF/PNG)',
              })}
            </span>
          </button>
        </div>
      </div>

      <BarberQrCardModal
        barber={qrModalBarber}
        onClose={() => setQrModalBarber(null)}
      />
      <AdminExcelExportModal
        isOpen={excelModalOpen}
        onClose={() => setExcelModalOpen(false)}
        bookings={bookings}
        caisseEntries={caisseEntries}
        caisseSettings={caisseSettings}
        caisseCycles={caisseCycles}
        manualCredits={manualCredits}
        barberRoster={barberRoster}
      />
      <PrintablePriceMenuModal
        isOpen={priceMenuOpen}
        onClose={() => setPriceMenuOpen(false)}
      />
    </div>
  );
};
