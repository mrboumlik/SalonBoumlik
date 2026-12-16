import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  CreditCard,
  Edit3,
  FileUp,
  History,
  Landmark,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { AppointmentBooking, CaisseEntry, ClientCreditRecord, CreditSettlementRequest, PaymentMethod } from '../types';
import {
  addManualClientCredit,
  appendTransactionToManualCredit,
  buildUnifiedClientCreditAccounts,
  confirmCreditSettlementRequest,
  deleteCreditDispute,
  deleteCreditSettlementRequest,
  deleteManualClientCredit,
  getEffectiveManualCreditRemaining,
  getManualCreditBarberBalances,
  normalizeCreditPhoneKey,
  recordManualCreditPayment,
  rejectCreditSettlementRequest,
  UnifiedClientCreditAccount,
  updateCreditDisputeStatus,
  updateManualClientCredit,
  useCreditDisputes,
  useCreditSettlementRequests,
  useManualClientCredits,
} from '../utils/creditRegistryStore';
import { normalizeMoroccanPhoneDigits, subscribeToBookings } from '../utils/bookingStore';
import { buildCrmClientSummaries, useCrmClients } from '../utils/crmStore';
import {
  deleteCaisseEntry,
  getCaisseBarberMeta,
  getCaisseBarbersFromRoster,
  getEffectiveCaisseCreditRemaining,
  getSalonBusinessDate,
  matchesCaisseBarber,
  recordCaisseCreditRepayment,
  updateCaisseEntry,
  useCaisseEntries,
} from '../utils/caisseStore';
import { useBarberRoster } from '../utils/barberRosterStore';
import { buildCreditWhatsAppReminderUrl } from '../utils/whatsappAutomation';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { showToast } from '../utils/notifications';
import { ModalPortal } from './ModalPortal';
import { PaymentMethodToggle } from './PaymentMethodToggle';
import { ClearableSearchInput } from './SearchInputBar';
import { matchesClientSearch } from '../utils/searchMatch';
import { asDateString, asIsoString, asStr } from '../utils/safeCoerce';

function formatTxTimestamp(createdAt?: string, fallbackDate?: string): string {
  const datePart = asDateString(fallbackDate, '') || asIsoString(createdAt, '').slice(0, 10);
  const rawIso = asIsoString(createdAt, '');
  if (rawIso) {
    const parsed = new Date(rawIso);
    if (!Number.isNaN(parsed.getTime())) {
      try {
        const hhmm = parsed.toLocaleTimeString('fr-MA', {
          timeZone: 'Africa/Casablanca',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
        const ymd = parsed.toLocaleDateString('en-CA', { timeZone: 'Africa/Casablanca' });
        if (ymd && hhmm) return `${ymd} · ${hhmm}`;
      } catch {
        const hhmmLocal = `${String(parsed.getHours()).padStart(2, '0')}:${String(
          parsed.getMinutes()
        ).padStart(2, '0')}`;
        if (datePart) return `${datePart} · ${hhmmLocal}`;
      }
    }
  }
  return datePart || '—';
}

function parseImportedContactText(rawText: string): {
  name: string;
  primaryPhone: string;
  extraPhones: string[];
} {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let vcardName = '';
  const foundPhones: string[] = [];
  const seenDigits = new Set<string>();

  const pushPhone = (candidate: string) => {
    const cleaned = candidate.replace(/[^\d+\s()-]/g, '').trim();
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length >= 6 && !seenDigits.has(digits)) {
      seenDigits.add(digits);
      foundPhones.push(cleaned);
    }
  };

  const isVcard = lines.some((l) => /^BEGIN:VCARD/i.test(l) || /^TEL[;:]/i.test(l));
  if (isVcard) {
    lines.forEach((line) => {
      if (/^FN:/i.test(line)) {
        vcardName = line.replace(/^FN:/i, '').trim();
      } else if (!vcardName && /^N[;:]/i.test(line)) {
        const parts = line
          .replace(/^N[^:]*:/i, '')
          .split(';')
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.length > 0) vcardName = parts.reverse().join(' ').trim();
      } else if (/^TEL/i.test(line)) {
        const val = line.split(':').slice(1).join(':').trim();
        pushPhone(val);
      }
    });
  } else {
    const phoneMatches = rawText.match(/(?:\+|00)?[\d][\d\s().-]{5,18}\d/g) || [];
    phoneMatches.forEach((m) => pushPhone(m));
    const nonPhoneLines = lines
      .map((l) => l.replace(/(?:\+|00)?[\d][\d\s().-]{5,18}\d/g, '').replace(/[:\-–—|,]+$/g, '').trim())
      .filter((l) => l.length >= 2 && !/^(tel|phone|mobile|cell|هاتف|رقم)$/i.test(l));
    if (nonPhoneLines.length > 0) {
      vcardName = nonPhoneLines[0];
    }
  }

  return {
    name: vcardName.slice(0, 120),
    primaryPhone: foundPhones[0] || '',
    extraPhones: foundPhones.slice(1, 5),
  };
}

interface MasterClientCreditsPanelProps {
  staffName: string;
}

export const MasterClientCreditsPanel: React.FC<MasterClientCreditsPanelProps> = ({
  staffName,
}) => {
  const { lang } = useLanguage();
  const manualCredits = useManualClientCredits();
  const creditDisputes = useCreditDisputes();
  const settlementRequests = useCreditSettlementRequests();
  const caisseEntries = useCaisseEntries();
  const roster = useBarberRoster();
  const crmMap = useCrmClients();
  const [bookings, setBookings] = useState<AppointmentBooking[]>([]);

  const barberOptions = useMemo(
    () => getCaisseBarbersFromRoster(roster, caisseEntries),
    [roster, caisseEntries]
  );

  useEffect(() => subscribeToBookings(setBookings), []);

  // Dispute & settlement request drafts
  const [disputeNoteDrafts, setDisputeNoteDrafts] = useState<Record<string, string>>({});
  const [reqAmountDrafts, setReqAmountDrafts] = useState<Record<string, string>>({});
  const [reqNoteDrafts, setReqNoteDrafts] = useState<Record<string, string>>({});
  const [reqPayMethodDrafts, setReqPayMethodDrafts] = useState<Record<string, PaymentMethod>>({});

  // Add new debtor form
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAdditionalPhones, setNewAdditionalPhones] = useState<string[]>([]);
  const [newBarberId, setNewBarberId] = useState<string>('hassan');
  const [newAmount, setNewAmount] = useState('');
  const [newCreditDate, setNewCreditDate] = useState('');
  const [newNote, setNewNote] = useState('');
  const [adding, setAdding] = useState(false);

  // Contact Picker Modal state
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [contactPickerTab, setContactPickerTab] = useState<'directory' | 'import'>('directory');
  const [contactSearch, setContactSearch] = useState('');
  const [contactImportText, setContactImportText] = useState('');

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [quickClientSearch, setQuickClientSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'open_all' | 'all' | 'paid'>('open_all');
  const [barberFilter, setBarberFilter] = useState<string>('all');

  // Unified account inline payment & expandable details
  const [payingAccountKey, setPayingAccountKey] = useState<string | null>(null);
  const [payAmountInput, setPayAmountInput] = useState('');
  const [accountPayMethodByKey, setAccountPayMethodByKey] = useState<Record<string, PaymentMethod>>({});
  const [expandedAccountDetails, setExpandedAccountDetails] = useState<Record<string, boolean>>({});

  // Dedicated Client Credit Detail Modal state (live-bound via detailAccountKey)
  const [detailAccountKey, setDetailAccountKey] = useState<string | null>(null);
  const [detailActionTab, setDetailActionTab] = useState<'pay' | 'add'>('pay');
  const [detailPayBarberId, setDetailPayBarberId] = useState<string>('all');
  const [detailPayMethod, setDetailPayMethod] = useState<PaymentMethod>('cash');
  const [detailPayAmount, setDetailPayAmount] = useState<string>('');
  const [detailPayNote, setDetailPayNote] = useState<string>('');
  const [detailAddAmount, setDetailAddAmount] = useState<string>('');
  const [detailAddBarberId, setDetailAddBarberId] = useState<string>('hassan');
  const [detailAddDate, setDetailAddDate] = useState<string>('');
  const [detailAddNote, setDetailAddNote] = useState<string>('');
  const [detailAddBusy, setDetailAddBusy] = useState<boolean>(false);
  const [detailSubRecordsOpen, setDetailSubRecordsOpen] = useState<boolean>(false);
  const detailAddAmountInputRef = useRef<HTMLInputElement | null>(null);

  const [editingRecord, setEditingRecord] = useState<ClientCreditRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAdditionalPhones, setEditAdditionalPhones] = useState<string[]>([]);
  const [editBarberId, setEditBarberId] = useState<string>('hassan');
  const [editAmount, setEditAmount] = useState('');
  const [editCreditDate, setEditCreditDate] = useState('');
  const [editNote, setEditNote] = useState('');
  const [confirmDeleteCredit, setConfirmDeleteCredit] = useState<ClientCreditRecord | null>(null);

  // Caisse-linked credit edit/delete confirmation state
  const [editingCaisseCredit, setEditingCaisseCredit] = useState<CaisseEntry | null>(null);
  const [editCaisseName, setEditCaisseName] = useState('');
  const [editCaissePhone, setEditCaissePhone] = useState('');
  const [editCaisseRemaining, setEditCaisseRemaining] = useState('');
  const [editCaisseDate, setEditCaisseDate] = useState('');
  const [editCaisseNote, setEditCaisseNote] = useState('');
  const [confirmDeleteCaisseCredit, setConfirmDeleteCaisseCredit] = useState<CaisseEntry | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);

  // Deduplicated directory of existing salon clients & booking contacts
  const directoryContacts = useMemo(() => {
    const byPhone = new Map<
      string,
      { name: string; phone: string; extraPhones: string[]; visits: number }
    >();
    const crmSummaries = buildCrmClientSummaries(bookings, crmMap);
    crmSummaries.forEach((c) => {
      const norm = normalizeMoroccanPhoneDigits(c.phoneDisplay) || c.phoneDisplay.replace(/\D/g, '');
      if (norm.length >= 6 && !byPhone.has(norm)) {
        byPhone.set(norm, {
          name: c.clientName,
          phone: c.phoneDisplay,
          extraPhones: [],
          visits: c.verifiedVisits,
        });
      }
    });
    manualCredits.forEach((rec) => {
      const norm =
        normalizeMoroccanPhoneDigits(rec.clientPhone) || rec.normalizedPhone || '';
      if (norm.length >= 6 && !byPhone.has(norm)) {
        byPhone.set(norm, {
          name: rec.clientName,
          phone: rec.clientPhone,
          extraPhones: rec.additionalPhones || [],
          visits: 0,
        });
      }
    });
    const list = Array.from(byPhone.values());
    if (!contactSearch.trim()) return list.slice(0, 60);
    return list
      .filter((item) =>
        matchesClientSearch(contactSearch, {
          names: [item.name],
          phones: [item.phone, ...item.extraPhones],
        })
      )
      .slice(0, 60);
  }, [bookings, crmMap, manualCredits, contactSearch]);

  const supportsWebContactsApi =
    typeof navigator !== 'undefined' &&
    'contacts' in navigator &&
    typeof (navigator as unknown as { contacts?: { select?: unknown } }).contacts?.select === 'function';

  const handlePickFromPhoneContacts = async () => {
    if (!supportsWebContactsApi) {
      setContactPickerTab('import');
      setContactPickerOpen(true);
      return;
    }
    try {
      const navContacts = (
        navigator as unknown as {
          contacts?: {
            select?: (
              props: string[],
              opts?: { multiple?: boolean }
            ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
          };
        }
      ).contacts;
      if (!navContacts?.select) {
        setContactPickerTab('import');
        setContactPickerOpen(true);
        return;
      }
      const picked = await navContacts.select(['name', 'tel'], { multiple: false });
      const first = picked?.[0];
      if (first) {
        const pickedName = first.name?.[0]?.trim() || '';
        const tels = (first.tel || []).map((t) => String(t || '').trim()).filter(Boolean);
        if (pickedName) setNewName(pickedName);
        if (tels[0]) setNewPhone(tels[0]);
        if (tels.length > 1) setNewAdditionalPhones(tels.slice(1, 5));
        setContactPickerOpen(false);
        showToast('تم استيراد بيانات جهة الاتصال ✓', '', 'success');
      }
    } catch (err) {
      console.warn('Web Contacts API pick cancelled or unsupported:', err);
      setContactPickerTab('import');
      setContactPickerOpen(true);
      showToast(
        'التقاط جهات الاتصال المباشر غير مدعوم هنا — استعمل اللصق أو ملف vCard (.vcf).',
        '',
        'info'
      );
    }
  };

  const applyImportedTextToForm = (rawText: string) => {
    const parsed = parseImportedContactText(rawText);
    if (!parsed.name && !parsed.primaryPhone) {
      showToast('لم يتم العثور على اسم أو رقم هاتف واضح في النص.', '', 'warning');
      return;
    }
    if (parsed.name) setNewName(parsed.name);
    if (parsed.primaryPhone) setNewPhone(parsed.primaryPhone);
    if (parsed.extraPhones.length > 0) setNewAdditionalPhones(parsed.extraPhones);
    setContactImportText('');
    setContactPickerOpen(false);
    showToast('تمت تعبئة الاسم والأرقام بنجاح ✓', '', 'success');
  };

  const handleVcfFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      applyImportedTextToForm(text);
    } catch (err) {
      console.error('Failed to read vCard file:', err);
      showToast('تعذر قراءة ملف جهات الاتصال (.vcf).', '', 'warning');
    }
  };

  // Open Caisse-linked credits
  const openCaisseCredits = useMemo(
    () =>
      caisseEntries.filter(
        (e) => getEffectiveCaisseCreditRemaining(e) > 0
      ),
    [caisseEntries]
  );

  const openManualCredits = useMemo(
    () => manualCredits.filter((r) => getEffectiveManualCreditRemaining(r) > 0),
    [manualCredits]
  );

  const totalManualOwedMAD = useMemo(
    () =>
      Math.round(
        openManualCredits.reduce((sum, r) => sum + getEffectiveManualCreditRemaining(r), 0) * 100
      ) / 100,
    [openManualCredits]
  );

  const totalCaisseOwedMAD = useMemo(
    () =>
      Math.round(
        openCaisseCredits.reduce((sum, e) => sum + getEffectiveCaisseCreditRemaining(e), 0) * 100
      ) / 100,
    [openCaisseCredits]
  );

  const grandTotalOwedMAD = Math.round((totalManualOwedMAD + totalCaisseOwedMAD) * 100) / 100;

  // Unified client accounts consolidated by normalized phone number
  const unifiedAccounts = useMemo(
    () => buildUnifiedClientCreditAccounts(manualCredits, caisseEntries, roster),
    [manualCredits, caisseEntries, roster]
  );

  const openUnifiedAccountsCount = useMemo(
    () => unifiedAccounts.filter((acc) => acc.totalOwedMAD > 0).length,
    [unifiedAccounts]
  );

  const filteredUnifiedAccounts = useMemo(() => {
    return unifiedAccounts.filter((acc) => {
      if (statusFilter === 'open_all' && acc.totalOwedMAD <= 0) return false;
      if (statusFilter === 'paid' && acc.totalOwedMAD > 0) return false;

      if (barberFilter !== 'all') {
        const barberMatches =
          statusFilter === 'open_all'
            ? acc.openBarberIds.some((id) => matchesCaisseBarber(id, undefined, barberFilter, roster))
            : acc.involvedBarberIds.some((id) => matchesCaisseBarber(id, undefined, barberFilter, roster));
        if (!barberMatches) return false;
      }

      if (!searchQuery.trim()) return true;
      return matchesClientSearch(searchQuery, {
        names: [
          acc.clientName,
          ...acc.barberBreakdowns.map((b) => b.arName),
          ...acc.barberBreakdowns.map((b) => b.barberName),
        ],
        phones: [...acc.allPhones, acc.normalizedPhone],
        extraTexts: [
          ...acc.manualRecords.map((r) => r.note),
          ...acc.caisseEntries.map((c) => c.note),
          ...acc.transactions.map((t) => t.note),
          acc.latestDate,
        ],
      });
    });
  }, [unifiedAccounts, statusFilter, barberFilter, searchQuery, roster]);

  // Live phone match indicator & inline quick suggestions for Add Debtor form
  const newPhoneMatchedAccount = useMemo(() => {
    const norm = normalizeCreditPhoneKey(newPhone);
    if (norm.length < 6) return undefined;
    return unifiedAccounts.find(
      (acc) =>
        acc.normalizedPhone === norm ||
        acc.allPhones.some((p) => normalizeCreditPhoneKey(p) === norm)
    );
  }, [newPhone, unifiedAccounts]);

  const quickSearchSuggestions = useMemo(() => {
    const q = quickClientSearch.trim();
    if (!q) return [];
    const byNorm = new Map<
      string,
      {
        name: string;
        phone: string;
        extraPhones: string[];
        owedMAD: number;
        accountKey?: string;
      }
    >();
    unifiedAccounts.forEach((acc) => {
      const k = acc.normalizedPhone || acc.accountKey;
      byNorm.set(k, {
        name: acc.clientName,
        phone: acc.primaryPhone,
        extraPhones: acc.allPhones.slice(1),
        owedMAD: acc.totalOwedMAD,
        accountKey: acc.accountKey,
      });
    });
    directoryContacts.forEach((dc) => {
      const norm = normalizeCreditPhoneKey(dc.phone);
      const k = norm || `dir:${dc.name}`;
      if (!byNorm.has(k)) {
        byNorm.set(k, {
          name: dc.name,
          phone: dc.phone,
          extraPhones: dc.extraPhones,
          owedMAD: 0,
        });
      }
    });
    return Array.from(byNorm.values())
      .filter((item) =>
        matchesClientSearch(q, {
          names: [item.name],
          phones: [item.phone, ...item.extraPhones],
        })
      )
      .slice(0, 12);
  }, [quickClientSearch, unifiedAccounts, directoryContacts]);

  const inlineClientSuggestions = useMemo(() => {
    const q = newPhone.trim() || newName.trim();
    if (!q || q.length < 2) return [];
    const byNorm = new Map<string, { name: string; phone: string; extraPhones: string[]; owedMAD: number }>();
    unifiedAccounts.forEach((acc) => {
      const k = acc.normalizedPhone || acc.accountKey;
      byNorm.set(k, {
        name: acc.clientName,
        phone: acc.primaryPhone,
        extraPhones: acc.allPhones.slice(1),
        owedMAD: acc.totalOwedMAD,
      });
    });
    directoryContacts.forEach((dc) => {
      const norm = normalizeCreditPhoneKey(dc.phone);
      const k = norm || `dir:${dc.name}`;
      if (!byNorm.has(k)) {
        byNorm.set(k, {
          name: dc.name,
          phone: dc.phone,
          extraPhones: dc.extraPhones,
          owedMAD: 0,
        });
      }
    });
    const list = Array.from(byNorm.values()).filter((item) =>
      matchesClientSearch(q, {
        names: [item.name],
        phones: [item.phone, ...item.extraPhones],
      })
    );
    if (
      list.length === 1 &&
      list[0].name === newName.trim() &&
      normalizeCreditPhoneKey(list[0].phone) === normalizeCreditPhoneKey(newPhone)
    ) {
      return [];
    }
    return list.slice(0, 6);
  }, [newName, newPhone, unifiedAccounts, directoryContacts]);

  const handleAddDebtor = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const cleanPhone = newPhone.trim();
    const extraPhonesClean = newAdditionalPhones.map((p) => p.trim()).filter(Boolean);
    const cleanAmt = Math.max(0, Number(newAmount) || 0);

    if (!cleanName || cleanAmt <= 0) {
      showToast(
        pickLang(lang, {
          ar: 'أدخل اسم الزبون ومبلغ الكريدي أولاً (رقم الهاتف اختياري).',
          fr: 'Veuillez saisir le nom et le montant dû (téléphone optionnel).',
          amz: 'ⵙⴽⵛⵎ ⵉⵙⵎ ⴷ ⵓⵜⵉⴳ ⵏ ⵓⴽⵔⵉⴷⵉ.',
          en: 'Please enter client name and credit amount (phone is optional).',
          es: 'Ingresa nombre y monto adeudado (teléfono opcional).',
          zh: '请先输入客户姓名和赊账金额（电话号码可选）。',
          pt: 'Insira primeiro o nome do cliente e o valor do crédito (telefone opcional).',
          de: 'Bitte zuerst Kundenname und Kreditbetrag eingeben (Telefon optional).',
          hi: 'कृपया पहले ग्राहक का नाम और उधार राशि दर्ज करें (फ़ोन वैकल्पिक है)।',
        }),
        '',
        'warning'
      );
      return;
    }

    setAdding(true);
    try {
      const targetBarberId = newBarberId || 'hassan';
      const targetMeta = getCaisseBarberMeta(targetBarberId, roster);
      await addManualClientCredit({
        clientName: cleanName,
        clientPhone: cleanPhone,
        additionalPhones: extraPhonesClean,
        barberId: targetBarberId,
        barberName: targetMeta.arName,
        amountOwedMAD: cleanAmt,
        creditDate: newCreditDate.trim() || undefined,
        note: newNote.trim(),
        createdBy: staffName,
        rosterMembers: roster,
      });
      setNewName('');
      setNewPhone('');
      setNewAdditionalPhones([]);
      setNewAmount('');
      setNewCreditDate('');
      setNewNote('');
      showToast(
        newPhoneMatchedAccount
          ? `تمت إضافة +${cleanAmt} MAD إلى ملف ${newPhoneMatchedAccount.clientName} الموحد (${targetMeta.arName}) ✓`
          : pickLang(lang, {
              ar: `تمت إضافة ${cleanName} (${cleanAmt} MAD — ${targetMeta.arName}) إلى سجل الكريدي ✓`,
              fr: `${cleanName} (${cleanAmt} MAD) ajouté au registre des crédits ✓`,
              amz: `ⵉⵜⵜⵓⵔⵏⴰ ${cleanName} (${cleanAmt} MAD) ✓`,
              en: `Added ${cleanName} (${cleanAmt} MAD) to Credit Registry ✓`,
              es: `${cleanName} (${cleanAmt} MAD) añadido al registro ✓`,
              zh: `已将 ${cleanName} (${cleanAmt} MAD) 添加至赊账记录 ✓`,
              pt: `Adicionado ${cleanName} (${cleanAmt} MAD) ao registo de créditos ✓`,
              de: `${cleanName} (${cleanAmt} MAD) zum Kreditregister hinzugefügt ✓`,
              hi: `${cleanName} (${cleanAmt} MAD) उधार रजिस्टर में जोड़ा गया ✓`,
            }),
        '',
        'success'
      );
    } catch (err) {
      console.error('Failed to add client credit record:', err);
    } finally {
      setAdding(false);
    }
  };

  const detailAccount = useMemo(
    () =>
      detailAccountKey
        ? unifiedAccounts.find((a) => a.accountKey === detailAccountKey) || null
        : null,
    [detailAccountKey, unifiedAccounts]
  );

  const openDetailModal = (acc: UnifiedClientCreditAccount, initialTab?: 'pay' | 'add') => {
    setDetailAccountKey(acc.accountKey);
    const nextTab = initialTab || (acc.totalOwedMAD > 0 ? 'pay' : 'add');
    setDetailActionTab(nextTab);
    setDetailPayBarberId(barberFilter !== 'all' ? barberFilter : 'all');
    setDetailPayMethod(accountPayMethodByKey[acc.accountKey] || 'cash');
    setDetailPayAmount('');
    setDetailPayNote('');
    setDetailAddAmount('');
    setDetailAddBarberId(
      barberFilter !== 'all' ? barberFilter : acc.openBarberIds[0] || acc.involvedBarberIds[0] || 'hassan'
    );
    setDetailAddDate(getSalonBusinessDate());
    setDetailAddNote('');
    setDetailSubRecordsOpen(false);
    if (nextTab === 'add') {
      window.setTimeout(() => {
        try {
          detailAddAmountInputRef.current?.focus();
        } catch {
          // Ignore focus error on legacy browsers
        }
      }, 60);
    }
  };

  const handleDetailAddCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailAccount) return;
    const amt = Math.max(0, Number(detailAddAmount) || 0);
    if (amt <= 0) {
      showToast('أدخل مبلغاً أكبر من 0 درهم.', '', 'warning');
      return;
    }
    setDetailAddBusy(true);
    try {
      const targetBarberId = detailAddBarberId || 'hassan';
      const targetMeta = getCaisseBarberMeta(targetBarberId, roster);
      const primaryManual = detailAccount.manualRecords[0];
      if (primaryManual) {
        await appendTransactionToManualCredit(primaryManual, {
          amountMAD: amt,
          barberId: targetBarberId,
          barberName: targetMeta.arName,
          creditDate: detailAddDate.trim() || undefined,
          note: detailAddNote.trim() || undefined,
          clientNameOverride: detailAccount.clientName,
          clientPhoneOverride: detailAccount.primaryPhone || undefined,
          additionalPhones: detailAccount.allPhones.slice(1),
          actorName: staffName,
          rosterMembers: roster,
        });
      } else {
        const createdRec = await addManualClientCredit({
          clientName: detailAccount.clientName,
          clientPhone: detailAccount.primaryPhone,
          additionalPhones: detailAccount.allPhones.slice(1),
          barberId: targetBarberId,
          barberName: targetMeta.arName,
          amountOwedMAD: amt,
          creditDate: detailAddDate.trim() || undefined,
          note: detailAddNote.trim() || undefined,
          createdBy: staffName,
          rosterMembers: roster,
        });
        if (!detailAccount.normalizedPhone && createdRec?.id) {
          setDetailAccountKey(`manual:${createdRec.id}`);
        }
      }
      setDetailAddAmount('');
      setDetailAddNote('');
      showToast(
        `تمت إضافة +${amt} MAD إلى حساب ${detailAccount.clientName} (${targetMeta.arName}) ✓`,
        '',
        'success'
      );
    } catch (err) {
      console.error('Failed to add credit inside detail modal:', err);
    } finally {
      setDetailAddBusy(false);
    }
  };

  const handlePayUnifiedAccount = async (
    acc: UnifiedClientCreditAccount,
    requestedPayOrOpts?:
      | number
      | {
          requestedPay?: number;
          targetBarberId?: string;
          paymentMethod?: PaymentMethod;
          note?: string;
        }
  ): Promise<boolean> => {
    const opts =
      typeof requestedPayOrOpts === 'number'
        ? { requestedPay: requestedPayOrOpts }
        : requestedPayOrOpts || {};
    const payVal =
      typeof opts.requestedPay === 'number'
        ? opts.requestedPay
        : Math.max(0, Number(payAmountInput) || 0);
    if (payVal <= 0) return false;

    const chosenMethod: PaymentMethod =
      opts.paymentMethod || accountPayMethodByKey[acc.accountKey] || 'cash';
    const targetBarberFilter =
      opts.targetBarberId && opts.targetBarberId !== 'all'
        ? opts.targetBarberId
        : opts.targetBarberId === 'all'
        ? undefined
        : barberFilter !== 'all'
        ? barberFilter
        : undefined;
    const cleanPayNote = opts.note?.trim() || undefined;
    let remaining = payVal;
    let totalApplied = 0;

    setBusyId(acc.accountKey);
    try {
      // 1) Pay matching manual records first (respecting barberFilter if active)
      for (const rec of acc.manualRecords) {
        if (remaining <= 0) break;
        const recRem = targetBarberFilter
          ? getManualCreditBarberBalances(rec, roster)[targetBarberFilter] || 0
          : getEffectiveManualCreditRemaining(rec);
        if (recRem <= 0) continue;
        const applyAmt = Math.min(recRem, remaining);
        await recordManualCreditPayment(rec, applyAmt, {
          paymentMethod: chosenMethod,
          actorName: staffName,
          barberId: targetBarberFilter,
          note: cleanPayNote,
          rosterMembers: roster,
        });
        totalApplied += applyAmt;
        remaining = Math.max(0, Math.round((remaining - applyAmt) * 100) / 100);
      }

      // 2) Pay matching Caisse entries if remaining > 0
      for (const ce of acc.openCaisseEntries) {
        if (remaining <= 0) break;
        if (
          targetBarberFilter &&
          !matchesCaisseBarber(ce.barberId, ce.barberName, targetBarberFilter, roster)
        ) {
          continue;
        }
        const ceRem = getEffectiveCaisseCreditRemaining(ce);
        if (ceRem <= 0) continue;
        const applyAmt = Math.min(ceRem, remaining);
        await recordCaisseCreditRepayment({
          creditEntry: ce,
          amountRepaidMAD: applyAmt,
          repaidDate: getSalonBusinessDate(),
          paymentMethod: chosenMethod,
          note: cleanPayNote,
          actorRole: 'master',
          actorName: staffName,
        });
        totalApplied += applyAmt;
        remaining = Math.max(0, Math.round((remaining - applyAmt) * 100) / 100);
      }

      setPayingAccountKey(null);
      setPayAmountInput('');
      setAccountPayMethodByKey((prev) => ({ ...prev, [acc.accountKey]: 'cash' }));
      showToast(
        chosenMethod === 'online_bank'
          ? `تم تسجيل خلاص أونلاين (${totalApplied} MAD) لـ ${acc.clientName} ✓`
          : totalApplied >= acc.totalOwedMAD
          ? `تمت تسوية كريدي ${acc.clientName} بالكامل ✓`
          : `تم تسجيل دفعة ${totalApplied} MAD من كريدي ${acc.clientName} ✓`,
        '',
        'success'
      );
      return true;
    } catch (err) {
      console.error('Failed to settle unified credit account:', err);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleStartEdit = (rec: ClientCreditRecord) => {
    setEditingRecord(rec);
    setEditName(rec.clientName);
    setEditPhone(rec.clientPhone);
    setEditAdditionalPhones(rec.additionalPhones || []);
    setEditBarberId(rec.barberId || 'hassan');
    setEditAmount(String(rec.amountOwedMAD ?? 0));
    setEditCreditDate(asDateString(rec.creditDate, '') || asIsoString(rec.createdAt, '').slice(0, 10));
    setEditNote(rec.note || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    setBusyId(editingRecord.id);
    try {
      const targetBarberId = editBarberId || 'hassan';
      const targetMeta = getCaisseBarberMeta(targetBarberId, roster);
      await updateManualClientCredit(editingRecord.id, editingRecord, {
        clientName: editName.trim(),
        clientPhone: editPhone.trim(),
        additionalPhones: editAdditionalPhones.map((p) => p.trim()).filter(Boolean),
        barberId: targetBarberId,
        barberName: targetMeta.arName,
        amountOwedMAD: Math.max(0, Number(editAmount) || 0),
        creditDate: editCreditDate.trim(),
        note: editNote,
      });
      setEditingRecord(null);
      showToast('تم تحديث بيانات الكريدي ✓', '', 'success');
    } catch (err) {
      console.error('Failed to update manual credit:', err);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteRecord = async () => {
    if (!confirmDeleteCredit) return;
    const target = confirmDeleteCredit;
    setBusyId(target.id);
    try {
      await deleteManualClientCredit(target.id);
      setConfirmDeleteCredit(null);
      showToast(`تم حذف سجل ${target.clientName} ✓`, '', 'info');
    } catch (err) {
      console.error('Failed to delete manual credit:', err);
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenEditCaisseCredit = (entry: CaisseEntry) => {
    setEditingCaisseCredit(entry);
    setEditCaisseName(entry.clientName || '');
    setEditCaissePhone(entry.clientPhone || '');
    setEditCaisseRemaining(String(entry.creditRemainingMAD || 0));
    setEditCaisseDate(entry.date);
    setEditCaisseNote(entry.note || '');
  };

  const handleSaveEditCaisseCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCaisseCredit) return;
    const rem = Math.max(0, Number(editCaisseRemaining) || 0);
    setBusyId(editingCaisseCredit.id);
    try {
      await updateCaisseEntry(editingCaisseCredit.id, {
        clientName: editCaisseName.trim(),
        clientPhone: editCaissePhone.trim(),
        creditRemainingMAD: rem,
        creditStatus: rem <= 0 ? 'paid' : rem < editingCaisseCredit.creditAmountMAD ? 'partial' : 'open',
        date: editCaisseDate.trim() || editingCaisseCredit.date,
        note: editCaisseNote.trim(),
      });
      setEditingCaisseCredit(null);
      showToast('تم تعديل كريدي لاكيس ✓', '', 'success');
    } catch (err) {
      console.error('Failed to edit caisse credit:', err);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteCaisseCredit = async () => {
    if (!confirmDeleteCaisseCredit) return;
    const target = confirmDeleteCaisseCredit;
    setBusyId(target.id);
    try {
      await deleteCaisseEntry(target.id);
      setConfirmDeleteCaisseCredit(null);
      showToast(`تم حذف العملية من لاكيس (${target.clientName || 'زبون'}) ✓`, '', 'info');
    } catch (err) {
      console.error('Failed to delete caisse credit:', err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 pb-28">
      {/* Header + Summary KPIs */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900/90 border border-orange-300/80 dark:border-orange-500/35 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-zinc-900 dark:text-white flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <span>
                {pickLang(lang, {
                  ar: 'الناس لي كانتسالهم (سجل الكريدي الشامل)',
                  fr: 'Registre des Crédits Clients (الناس لي كانتسالهم)',
                  amz: 'ⵜⴰⵍⴳⴰⵎⵜ ⵏ ⵓⴽⵔⵉⴷⵉ ⵏ ⵉⵎⵙⵙⴰⵖⵏ',
                  en: 'Client Credits Registry (الناس لي كانتسالهم)',
                  es: 'Registro de Créditos de Clientes',
                  zh: '客户赊账总账本 (الكريدي)',
                  pt: 'Registo de Créditos de Clientes',
                  de: 'Kunden-Kreditregister',
                  hi: 'ग्राहक उधार रजिस्टर',
                })}
              </span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              سجّل هنا كل زبون عليه باقي أو كريدي (الاسم، الهاتف، المبلغ). أي زبون يدخل رقم هاتفه أثناء الحجز سيظهر تنبيه تلقائي بالكريدي المستحق عليه.
            </p>
          </div>
          <span className="px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 text-[11px] font-black flex items-center gap-1.5 self-start">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>خاص بـ Hassan ait boumlik</span>
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/30">
            <span className="text-[10px] font-bold text-orange-700 dark:text-orange-300 block">
              إجمالي الكريدي المستحق
            </span>
            <span className="text-xl font-black font-mono tabular-nums text-orange-800 dark:text-orange-200">
              {grandTotalOwedMAD.toLocaleString('en-US')} MAD
            </span>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800">
            <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 block">
              سجل الناس لي كانتسالهم
            </span>
            <span className="text-xl font-black font-mono tabular-nums text-zinc-900 dark:text-white">
              {totalManualOwedMAD.toLocaleString('en-US')} MAD
            </span>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800">
            <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 block">
              كريدي مواعيد لاكيس
            </span>
            <span className="text-xl font-black font-mono tabular-nums text-zinc-900 dark:text-white">
              {totalCaisseOwedMAD.toLocaleString('en-US')} MAD
            </span>
          </div>
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800">
            <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 block">
              عدد الزبناء (الملفات الموحدة)
            </span>
            <span className="text-xl font-black font-mono tabular-nums text-zinc-900 dark:text-white">
              {openUnifiedAccountsCount}
            </span>
          </div>
        </div>
      </div>

      {/* Supervisor Incoming Credit Settlement Requests ("يخلص ولا يفك من الكريدي") */}
      {settlementRequests.length > 0 && (() => {
        const matchesReqSearch = (r: CreditSettlementRequest) => {
          if (!searchQuery.trim()) return true;
          const bLabel =
            r.barberName ||
            (r.barberId ? getCaisseBarberMeta(r.barberId, roster).arName : '');
          return matchesClientSearch(searchQuery, {
            names: [r.clientName, bLabel, r.submittedBy],
            phones: [r.clientPhone],
            extraTexts: [r.note, r.reviewerNote],
          });
        };
        const pendingReqs = settlementRequests.filter((r) => r.status === 'pending' && matchesReqSearch(r));
        const processedReqs = settlementRequests.filter((r) => r.status !== 'pending' && matchesReqSearch(r));
        const totalPendingAll = settlementRequests.filter((r) => r.status === 'pending').length;
        const handleConfirmRequest = async (req: CreditSettlementRequest) => {
          const draftStr =
            reqAmountDrafts[req.id] !== undefined
              ? reqAmountDrafts[req.id]
              : String(req.requestedAmountMAD);
          const approvedAmt = Math.max(0, Number(draftStr) || 0);
          if (approvedAmt <= 0) {
            showToast('أدخل مبلغاً أكبر من 0 درهم للتأكيد.', '', 'warning');
            return;
          }
          const resolvedMethod: PaymentMethod =
            req.actionType === 'pay'
              ? reqPayMethodDrafts[req.id] || req.paymentMethod || 'cash'
              : 'cash';
          setBusyId(req.id);
          try {
            const applied = await confirmCreditSettlementRequest({
              request: req,
              approvedAmountMAD: approvedAmt,
              paymentMethod: req.actionType === 'pay' ? resolvedMethod : undefined,
              reviewedBy: staffName,
              reviewerNote: reqNoteDrafts[req.id],
              caisseEntries,
              manualCredits,
            });
            showToast(
              req.actionType === 'pay'
                ? resolvedMethod === 'online_bank'
                  ? `تم تأكيد خلاص أونلاين (${applied} MAD) للكونط البنكي — ${req.clientName} ✓`
                  : `تم تأكيد خلاص ${applied} MAD للزبون ${req.clientName} ✓`
                : `تم تأكيد فك ${applied} MAD من كريدي ${req.clientName} ✓`,
              '',
              'success'
            );
          } catch (err) {
            console.error('Failed to confirm settlement request:', err);
          } finally {
            setBusyId(null);
          }
        };

        const handleRejectRequest = async (req: CreditSettlementRequest) => {
          setBusyId(req.id);
          try {
            await rejectCreditSettlementRequest({
              requestId: req.id,
              reviewedBy: staffName,
              reviewerNote: reqNoteDrafts[req.id],
            });
            showToast(`تم نفي طلب ${req.clientName} ✓`, '', 'info');
          } catch (err) {
            console.error('Failed to reject settlement request:', err);
          } finally {
            setBusyId(null);
          }
        };

        return (
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900/90 border border-emerald-300 dark:border-emerald-500/40 shadow-sm space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 dark:border-zinc-800 pb-2.5">
              <div className="font-black text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>طلبات خلاص أو فك الكريدي (موافقة المشرف العام)</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-bold text-[11px]">
                {totalPendingAll} بانتظار القرار
              </span>
            </div>

            <div className="space-y-2.5">
              {pendingReqs.length === 0 && processedReqs.length === 0 ? (
                <div className="py-4 text-center text-zinc-500 dark:text-zinc-400">
                  لا توجد طلبات تسوية مطابقة للبحث "{searchQuery.trim()}".
                </div>
              ) : (
                [...pendingReqs, ...processedReqs.slice(0, 10)].map((req) => {
                const isPending = req.status === 'pending';
                const isPay = req.actionType === 'pay';
                const barberLabel =
                  req.barberName ||
                  (req.barberId
                    ? getCaisseBarberMeta(req.barberId, roster).arName
                    : 'كل الحلاقين / الصالون');
                const amountVal =
                  reqAmountDrafts[req.id] !== undefined
                    ? reqAmountDrafts[req.id]
                    : String(req.requestedAmountMAD);
                const noteVal =
                  reqNoteDrafts[req.id] !== undefined
                    ? reqNoteDrafts[req.id]
                    : req.reviewerNote || '';
                const roleLabel =
                  req.submittedRole === 'client'
                    ? 'طلب من الزبون'
                    : req.submittedRole === 'caisse'
                    ? 'من لاكيس'
                    : req.submittedRole === 'barber'
                    ? 'من الحلاق'
                    : 'من الإدارة';

                return (
                  <div
                    key={req.id}
                    className={`p-3 rounded-xl border space-y-2 ${
                      isPending
                        ? 'bg-emerald-50/50 dark:bg-zinc-950/80 border-emerald-200 dark:border-emerald-500/35'
                        : req.status === 'confirmed'
                        ? 'bg-emerald-50/25 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-500/25 opacity-85'
                        : 'bg-rose-50/35 dark:bg-rose-950/15 border-rose-200 dark:border-rose-500/25 opacity-85'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-black text-zinc-900 dark:text-white text-sm">
                          {req.clientName}
                        </span>
                        {req.clientPhone && (
                          <span dir="ltr" className="font-mono text-zinc-600 dark:text-zinc-300 font-bold">
                            {req.clientPhone}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                            isPay
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                              : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {isPay ? 'يخلص الكريدي (أداء)' : 'يفك من الكريدي (إسقاط/تسوية)'}
                        </span>
                        {isPay && (reqPayMethodDrafts[req.id] || req.paymentMethod) === 'online_bank' && (
                          <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-500/20 border border-sky-300 dark:border-sky-500/40 text-sky-900 dark:text-sky-200 text-[10px] font-black inline-flex items-center gap-1">
                            <Landmark className="w-3 h-3 shrink-0" />
                            <span>أونلاين / الكونط</span>
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-zinc-200/80 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-[10px] font-bold">
                          الحلاق: {barberLabel}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[10px] font-bold">
                          {roleLabel} ({req.submittedBy})
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-black text-orange-700 dark:text-orange-300">
                          المطلوب: {req.requestedAmountMAD} MAD
                        </span>
                        {isPay && req.paymentMethod === 'online_bank' && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-sky-100 text-sky-900 border border-sky-300 inline-flex items-center gap-1">
                            <Landmark className="w-3 h-3" />
                            <span>أونلاين / الكونط</span>
                          </span>
                        )}
                        {!isPending && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                              req.status === 'confirmed'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-rose-600 text-white'
                            }`}
                          >
                            {req.status === 'confirmed'
                              ? `تم التأكيد ✓ (${req.approvedAmountMAD ?? req.requestedAmountMAD} MAD)`
                              : 'تم النفي ✕'}
                          </span>
                        )}
                      </div>
                    </div>

                    {req.note && (
                      <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                        {req.note}
                      </div>
                    )}

                    {isPending ? (
                      <div className="space-y-2 pt-1">
                        {isPay && (
                          <PaymentMethodToggle
                            compact
                            value={reqPayMethodDrafts[req.id] || req.paymentMethod || 'cash'}
                            onChange={(next) =>
                              setReqPayMethodDrafts((prev) => ({
                                ...prev,
                                [req.id]: next,
                              }))
                            }
                          />
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-zinc-700 dark:text-zinc-300">
                              تعديل المبلغ (MAD):
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={Math.max(req.originalRemainingMAD || 10000, req.requestedAmountMAD || 10000)}
                              value={amountVal}
                              onChange={(e) =>
                                setReqAmountDrafts((prev) => ({
                                  ...prev,
                                  [req.id]: e.target.value,
                                }))
                              }
                              className="w-24 bg-white dark:bg-zinc-950 border border-emerald-300 dark:border-emerald-500/40 rounded-lg px-2 py-1.5 font-mono font-black text-zinc-900 dark:text-white"
                            />
                          </div>

                          <input
                            type="text"
                            value={noteVal}
                            onChange={(e) =>
                              setReqNoteDrafts((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            placeholder="ملاحظة المشرف (اختياري)..."
                            className="flex-1 min-w-[160px] bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-zinc-900 dark:text-white"
                          />

                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleConfirmRequest(req)}
                            className={`px-3 py-1.5 rounded-lg text-white font-black flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                              isPay && (reqPayMethodDrafts[req.id] || req.paymentMethod) === 'online_bank'
                                ? 'bg-sky-600 hover:bg-sky-500'
                                : 'bg-emerald-600 hover:bg-emerald-500'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>تأكيد ({amountVal || 0} MAD)</span>
                          </button>

                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleRejectRequest(req)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>نفي</span>
                        </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[10px] text-zinc-500 dark:text-zinc-400">
                        <span>
                          بواسطة: {req.reviewedBy || staffName} · {(asIsoString(req.reviewedAt, '') || asIsoString(req.updatedAt, '')).slice(0, 10)}
                          {req.reviewerNote ? ` · ${req.reviewerNote}` : ''}
                        </span>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => void deleteCreditSettlementRequest(req.id)}
                          className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
              )}
            </div>
          </div>
        );
      })()}

      {/* Incoming Client Credit Disputes / Inquiries */}
      {creditDisputes.length > 0 && (() => {
        const filteredDisputes = !searchQuery.trim()
          ? creditDisputes
          : creditDisputes.filter((disp) =>
              matchesClientSearch(searchQuery, {
                names: [disp.clientName, disp.creditorSummary],
                phones: [disp.clientPhone, disp.normalizedPhone],
                extraTexts: [disp.message, disp.staffNote],
              })
            );
        return (
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900/90 border border-amber-300 dark:border-amber-500/40 shadow-sm space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 dark:border-zinc-800 pb-2.5">
            <div className="font-black text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>اعتراضات واستفسارات الزبناء على الكريدي ({filteredDisputes.length})</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold text-[11px]">
              {creditDisputes.filter((d) => d.status !== 'resolved').length} قيد الانتظار
            </span>
          </div>

          <div className="space-y-2.5">
            {filteredDisputes.length === 0 ? (
              <div className="py-4 text-center text-zinc-500 dark:text-zinc-400">
                لا توجد اعتراضات مطابقة للبحث "{searchQuery.trim()}".
              </div>
            ) : (
            filteredDisputes.map((disp) => {
              const isResolved = disp.status === 'resolved';
              const noteVal =
                disputeNoteDrafts[disp.id] !== undefined
                  ? disputeNoteDrafts[disp.id]
                  : disp.staffNote || '';
              return (
                <div
                  key={disp.id}
                  className={`p-3 rounded-xl border space-y-2 ${
                    isResolved
                      ? 'bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-500/30 opacity-85'
                      : 'bg-amber-50/50 dark:bg-zinc-950/80 border-amber-200 dark:border-amber-500/35'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-zinc-900 dark:text-white text-sm">
                        {disp.clientName}
                      </span>
                      <span dir="ltr" className="font-mono text-zinc-600 dark:text-zinc-300 font-bold">
                        {disp.clientPhone}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200 font-mono font-bold text-[10px]">
                        {disp.totalOwedSnapshotMAD} MAD · {disp.creditorSummary}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          isResolved
                            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                            : disp.status === 'reviewed'
                            ? 'bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-300'
                            : 'bg-amber-200 dark:bg-amber-500/25 text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        {isResolved ? 'تمت المعالجة ✓' : disp.status === 'reviewed' ? 'قيد المراجعة' : 'جديد'}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-zinc-400">
                      {asIsoString(disp.createdAt, '').slice(0, 10)}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200">
                    “{disp.message}”
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={noteVal}
                      onChange={(e) =>
                        setDisputeNoteDrafts((prev) => ({
                          ...prev,
                          [disp.id]: e.target.value,
                        }))
                      }
                      placeholder="ملاحظة الإدارة أو نتيجة المراجعة (اختياري)..."
                      className="flex-1 min-w-[200px] bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-zinc-900 dark:text-white"
                    />
                    {!isResolved && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void updateCreditDisputeStatus(disp.id, {
                              status: 'reviewed',
                              staffNote: noteVal,
                              resolvedBy: staffName,
                            }).then(() => showToast('تم تحديث الحالة إلى قيد المراجعة', '', 'info'))
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/35 text-blue-700 dark:text-blue-300 font-bold cursor-pointer"
                        >
                          قيد المراجعة
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updateCreditDisputeStatus(disp.id, {
                              status: 'resolved',
                              staffNote: noteVal,
                              resolvedBy: staffName,
                            }).then(() => showToast('تمت معالجة الاعتراض ✓', '', 'success'))
                          }
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black cursor-pointer"
                        >
                          تمت المعالجة ✓
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void deleteCreditDispute(disp.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
            )}
          </div>
        </div>
        );
      })()}

      {/* Add Debtor Form */}
      <form
        onSubmit={handleAddDebtor}
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-3 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
          <div className="text-sm font-black text-zinc-900 dark:text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-orange-600 dark:text-orange-400" />
            <span>إضافة زبون جديد عليه كريدي</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setContactPickerTab('directory');
                setContactPickerOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-500/25"
            >
              <Users className="w-3.5 h-3.5" />
              <span>اختيار من الزبناء / المواعيد</span>
            </button>
            <button
              type="button"
              onClick={handlePickFromPhoneContacts}
              className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/35 text-blue-700 dark:text-blue-300 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-500/25"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>{supportsWebContactsApi ? 'من جهات اتصال الهاتف' : 'استيراد جهة اتصال / vCard'}</span>
            </button>
          </div>
        </div>

        {/* Instant Search Input for Existing Client Selector or Opening Profile Directly */}
        <div className="space-y-2">
          <ClearableSearchInput
            value={quickClientSearch}
            onChange={setQuickClientSearch}
            placeholder="بحث فوري عن زبون مسجل بالاسم أو الهاتف (أو أدخل زبوناً جديداً أسفله)..."
            inputClassName="w-full bg-zinc-50 dark:bg-zinc-950 border border-orange-200 dark:border-zinc-800 rounded-xl ps-9 pe-9 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-orange-500"
          />
          {quickClientSearch.trim() && (
            <div className="p-2 rounded-xl bg-orange-50/60 dark:bg-zinc-950/80 border border-orange-200/80 dark:border-zinc-800 space-y-1.5">
              {quickSearchSuggestions.length === 0 ? (
                <div className="text-[11px] text-zinc-600 dark:text-zinc-400 px-1">
                  لا يوجد زبون مسجل مطابق لـ "{quickClientSearch.trim()}" — يمكنك تسجيله كزبون جديد مباشرة بالأسفل.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {quickSearchSuggestions.map((item, idx) => {
                    const matchedAcc = item.accountKey
                      ? unifiedAccounts.find((a) => a.accountKey === item.accountKey)
                      : undefined;
                    return (
                      <div
                        key={`${item.phone}-${item.name}-${idx}`}
                        className="inline-flex items-center rounded-lg bg-white dark:bg-zinc-900 border border-orange-200 dark:border-zinc-700 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setNewName(item.name);
                            setNewPhone(item.phone);
                            setNewAdditionalPhones(item.extraPhones || []);
                            setQuickClientSearch('');
                          }}
                          className="px-2.5 py-1.5 hover:bg-orange-50 dark:hover:bg-zinc-800 font-bold text-[11px] text-zinc-900 dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
                          title="تعبئة بيانات الزبون لإضافة كريدي"
                        >
                          <span>{item.name}</span>
                          {item.phone && (
                            <span dir="ltr" className="font-mono text-[10px] text-zinc-500">
                              {item.phone}
                            </span>
                          )}
                          {item.owedMAD > 0 && (
                            <span className="font-mono text-[10px] font-black text-orange-700 dark:text-orange-300 tabular-nums">
                              ({item.owedMAD} MAD)
                            </span>
                          )}
                        </button>
                        {matchedAcc && (
                          <button
                            type="button"
                            onClick={() => {
                              setQuickClientSearch('');
                              openDetailModal(matchedAcc);
                            }}
                            className="px-2 py-1.5 border-s border-orange-200 dark:border-zinc-700 bg-orange-50/70 dark:bg-orange-950/30 hover:bg-orange-100 dark:hover:bg-orange-950/50 text-orange-800 dark:text-orange-200 font-black text-[10.5px] cursor-pointer"
                            title="فتح ملف الزبون والسجل الكامل"
                          >
                            الملف
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-3">
            <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
              اسم الزبون الكامل *
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="مثال: كريم بنعلي"
              required
              className="w-full min-h-[40px] bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
              رقم الهاتف (اختياري)
            </label>
            <input
              type="tel"
              dir="ltr"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="بدون هاتف أو 06..."
              className="w-full min-h-[40px] bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 font-mono text-zinc-900 dark:text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
              تابع لـ (الحلاق / الإدارة)
            </label>
            <select
              value={newBarberId}
              onChange={(e) => setNewBarberId(e.target.value)}
              className="w-full min-h-[40px] bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 py-2 font-bold text-zinc-900 dark:text-white"
            >
              {barberOptions.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.isOwner ? `${b.arName} (الإدارة)` : b.arName}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-1">
            <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
              المبلغ (MAD) *
            </label>
            <input
              type="number"
              min={1}
              step="1"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              placeholder="35"
              required
              className="w-full min-h-[40px] bg-zinc-50 dark:bg-zinc-950 border border-orange-300 dark:border-orange-500/40 rounded-xl px-2.5 py-2 font-mono font-black text-zinc-900 dark:text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-zinc-400" />
              <span>تاريخ الكريدي (اختياري)</span>
            </label>
            <input
              type="date"
              value={newCreditDate}
              onChange={(e) => setNewCreditDate(e.target.value)}
              className="w-full min-h-[40px] bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 py-2 font-mono text-zinc-900 dark:text-white"
            />
          </div>

          <div className="sm:col-span-1">
            <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
              ملاحظة
            </label>
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="حسانة..."
              className="w-full min-h-[40px] bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 py-2 text-zinc-900 dark:text-white"
            />
          </div>

          <div className="sm:col-span-1">
            <button
              type="submit"
              disabled={adding}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black flex items-center justify-center gap-1 shadow-sm cursor-pointer disabled:opacity-60"
            >
              {adding ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span className="sm:hidden lg:inline">تسجيل</span>
            </button>
          </div>
        </div>

        {/* Inline Quick-Select Existing Client & Unified Phone Indicator */}
        {inlineClientSuggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-500/30">
            <span className="text-[10.5px] font-black text-amber-900 dark:text-amber-200">
              زبناء مسجلون:
            </span>
            {inlineClientSuggestions.map((item, idx) => (
              <button
                key={`${item.phone}-${item.name}-${idx}`}
                type="button"
                onClick={() => {
                  setNewName(item.name);
                  if (item.phone) setNewPhone(item.phone);
                  if (item.extraPhones.length > 0) setNewAdditionalPhones(item.extraPhones);
                }}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 hover:bg-amber-100 dark:hover:bg-zinc-800 border border-amber-200 dark:border-zinc-700 font-bold text-[11px] text-zinc-900 dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{item.name}</span>
                {item.phone && (
                  <span dir="ltr" className="font-mono text-[10px] text-zinc-500">
                    {item.phone}
                  </span>
                )}
                {item.owedMAD > 0 && (
                  <span className="font-mono text-[10px] font-black text-orange-700 dark:text-orange-300">
                    ({item.owedMAD} MAD)
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {newPhoneMatchedAccount && (
          <div className="p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-300/80 dark:border-emerald-500/35 text-[11px] text-emerald-900 dark:text-emerald-200 font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              هذا الرقم مرتبط بملف <strong>{newPhoneMatchedAccount.clientName}</strong> الموحد (الرصيد الحالي:{' '}
              <span dir="ltr" className="font-mono font-black">{newPhoneMatchedAccount.totalOwedMAD} MAD</span>) — ستُضاف العملية مباشرة إلى حسابه بدون تكرار.
            </span>
          </div>
        )}

        {/* Multi-phone quick add row */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {newAdditionalPhones.map((extraVal, idx) => (
            <div
              key={idx}
              className="flex items-center gap-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2 py-1"
            >
              <Phone className="w-3 h-3 text-zinc-400 shrink-0" />
              <input
                type="tel"
                dir="ltr"
                value={extraVal}
                onChange={(e) =>
                  setNewAdditionalPhones((prev) =>
                    prev.map((item, i) => (i === idx ? e.target.value : item))
                  )
                }
                placeholder={`رقم إضافي ${idx + 2}`}
                className="w-32 bg-transparent font-mono text-zinc-900 dark:text-white outline-none text-[11px]"
              />
              <button
                type="button"
                onClick={() =>
                  setNewAdditionalPhones((prev) => prev.filter((_, i) => i !== idx))
                }
                className="p-0.5 text-zinc-400 hover:text-rose-500 cursor-pointer"
                title="إزالة الرقم"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {newAdditionalPhones.length < 4 && (
            <button
              type="button"
              onClick={() => setNewAdditionalPhones((prev) => [...prev, ''])}
              className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>إضافة رقم هاتف آخر للزبون</span>
            </button>
          )}
        </div>
      </form>

      {/* Contact Picker & Import Fallback Modal */}
      {contactPickerOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => setContactPickerOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 max-w-xl w-full max-h-[86vh] flex flex-col gap-3.5 shadow-2xl text-xs"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
                <div className="font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-500" />
                  <span>اختيار أو استيراد بيانات الزبون</span>
                </div>
                <button
                  type="button"
                  onClick={() => setContactPickerOpen(false)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Tabs: CRM Directory vs Contact Import Fallback */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setContactPickerTab('directory')}
                  className={`py-2 px-3 rounded-xl font-black border flex items-center justify-center gap-1.5 cursor-pointer ${
                    contactPickerTab === 'directory'
                      ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 border-zinc-900 dark:border-amber-500'
                      : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>سجل الصالون ({directoryContacts.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setContactPickerTab('import')}
                  className={`py-2 px-3 rounded-xl font-black border flex items-center justify-center gap-1.5 cursor-pointer ${
                    contactPickerTab === 'import'
                      ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 border-zinc-900 dark:border-amber-500'
                      : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>لصق نص / ملف vCard</span>
                </button>
              </div>

              {contactPickerTab === 'directory' ? (
                <>
                  <ClearableSearchInput
                    value={contactSearch}
                    onChange={setContactSearch}
                    autoFocus
                    placeholder="ابحث بالاسم أو رقم الهاتف (عربي / فرنسي / 06 / +212)..."
                    inputClassName="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl ps-9 pe-9 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />

                  <div className="overflow-y-auto space-y-1.5 flex-1">
                    {directoryContacts.length === 0 ? (
                      <div className="py-8 text-center text-zinc-500 dark:text-zinc-400">
                        لا توجد نتائج مطابقة.
                      </div>
                    ) : (
                      directoryContacts.map((c) => (
                        <button
                          key={`${c.phone}-${c.name}`}
                          type="button"
                          onClick={() => {
                            setNewName(c.name);
                            setNewPhone(c.phone);
                            setNewAdditionalPhones(c.extraPhones || []);
                            setContactPickerOpen(false);
                          }}
                          className="w-full p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/80 hover:bg-amber-50 dark:hover:bg-amber-500/15 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-start cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-black text-zinc-900 dark:text-white truncate">
                              {c.name}
                            </div>
                            <div dir="ltr" className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                              {c.phone}
                              {c.extraPhones.length > 0 ? ` · +${c.extraPhones.length}` : ''}
                            </div>
                          </div>
                          {c.visits > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-[10px] font-bold text-zinc-600 dark:text-zinc-300 shrink-0">
                              {c.visits} زيارات
                            </span>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-3 overflow-y-auto">
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    يمكنك مشاركة أو نسخ جهة الاتصال من هاتفك (الاسم مع رقم أو عدة أرقام) ولصقها هنا، أو رفع ملف <span dir="ltr" className="font-mono font-bold">.vcf</span> ليتم استخراج الاسم والأرقام تلقائياً.
                  </p>

                  {supportsWebContactsApi && (
                    <button
                      type="button"
                      onClick={handlePickFromPhoneContacts}
                      className="w-full py-2.5 px-3 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/35 text-blue-700 dark:text-blue-300 font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>فتح جهات اتصال الهاتف مباشرة</span>
                    </button>
                  )}

                  <div>
                    <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                      لصق نص جهة الاتصال (اسم + أرقام الهاتف):
                    </label>
                    <textarea
                      rows={4}
                      value={contactImportText}
                      onChange={(e) => setContactImportText(e.target.value)}
                      placeholder={'مثال:\nكريم التارودانتي\n0612345678\n0699887766'}
                      className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold inline-flex items-center gap-1.5 cursor-pointer">
                      <FileUp className="w-3.5 h-3.5 text-amber-500" />
                      <span>استيراد ملف vCard (.vcf)</span>
                      <input
                        type="file"
                        accept=".vcf,text/vcard,text/x-vcard"
                        onChange={handleVcfFileUpload}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="button"
                      disabled={!contactImportText.trim()}
                      onClick={() => applyImportedTextToForm(contactImportText)}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black cursor-pointer disabled:opacity-50"
                    >
                      استخراج وتعبئة الحقول ✓
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Search & Filter Toolbar (includes per-barber filter for Supervisor Hassan) */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 space-y-2.5 text-xs">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <ClearableSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="بحث بالاسم أو الهاتف (06 / +212) أو الحلاق..."
            className="w-full sm:w-80"
          />

          <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
            {(
              [
                { id: 'open_all', label: `مفتوح (${openUnifiedAccountsCount})` },
                { id: 'paid', label: 'خالص ✓' },
                { id: 'all', label: `الكل (${unifiedAccounts.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 border-zinc-900 dark:border-amber-500'
                    : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
          <span className="font-bold text-zinc-500 dark:text-zinc-400 text-[11px] me-1">
            تصفية حسب الحلاق:
          </span>
          <button
            type="button"
            onClick={() => setBarberFilter('all')}
            className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer text-[11px] ${
              barberFilter === 'all'
                ? 'bg-orange-600 text-white border-orange-600'
                : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
            }`}
          >
            جميع الحلاقين ({openUnifiedAccountsCount})
          </button>
          {barberOptions.map((b) => {
            const countForB = unifiedAccounts.filter(
              (acc) =>
                acc.totalOwedMAD > 0 &&
                acc.openBarberIds.some((id) => matchesCaisseBarber(id, undefined, b.id, roster))
            ).length;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setBarberFilter(b.id)}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer text-[11px] ${
                  barberFilter === b.id
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                }`}
              >
                {b.arName} ({countForB})
              </button>
            );
          })}
        </div>
      </div>

      {/* Edit Modal */}
      {editingRecord && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sb-modal-backdrop">
            <form
              onSubmit={handleSaveEdit}
              className="bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 max-w-lg w-full space-y-3.5 text-xs shadow-2xl"
            >
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
              <span className="font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-500" />
                <span>تعديل سجل الكريدي</span>
              </span>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">الاسم</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                رقم الهاتف الأساسي (اختياري)
              </label>
              <input
                type="tel"
                dir="ltr"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="اختياري..."
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono text-zinc-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-bold text-zinc-700 dark:text-zinc-300">
                  أرقام هاتف إضافية (اختياري)
                </label>
                {editAdditionalPhones.length < 4 && (
                  <button
                    type="button"
                    onClick={() => setEditAdditionalPhones((prev) => [...prev, ''])}
                    className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>إضافة رقم</span>
                  </button>
                )}
              </div>
              {editAdditionalPhones.map((extraVal, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="tel"
                    dir="ltr"
                    value={extraVal}
                    onChange={(e) =>
                      setEditAdditionalPhones((prev) =>
                        prev.map((item, i) => (i === idx ? e.target.value : item))
                      )
                    }
                    placeholder={`رقم إضافي ${idx + 2}`}
                    className="flex-1 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-1.5 font-mono text-zinc-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEditAdditionalPhones((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  المبلغ المتبقي (MAD)
                </label>
                <input
                  type="number"
                  min={0}
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  required
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-orange-300 dark:border-orange-500/40 rounded-xl px-3 py-2 font-mono font-black text-zinc-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  تاريخ الكريدي (اختياري)
                </label>
                <input
                  type="date"
                  value={editCreditDate}
                  onChange={(e) => setEditCreditDate(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono text-zinc-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                تابع لـ (الحلاق / الإدارة)
              </label>
              <select
                value={editBarberId}
                onChange={(e) => setEditBarberId(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-bold text-zinc-900 dark:text-white"
              >
                {barberOptions.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.isOwner ? `${b.arName} (الإدارة)` : b.arName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">ملاحظة (إدارية)</label>
              <input
                type="text"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busyId === editingRecord.id}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black cursor-pointer"
              >
                حفظ التعديل ✓
              </button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}

      {/* Delete Manual Credit Confirmation Modal */}
      {confirmDeleteCredit && (
        <ModalPortal>
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 sb-modal-backdrop">
            <div className="bg-white dark:bg-[#141720] border border-rose-300 dark:border-rose-500/40 rounded-2xl p-5 max-w-sm w-full space-y-3.5 text-xs shadow-2xl">
              <div className="font-black text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <span>تأكيد حذف سجل الكريدي</span>
              </div>
              <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                هل أنت متأكد من حذف سجل الكريدي الخاص بالزبون{' '}
                <strong>{confirmDeleteCredit.clientName}</strong> بمبلغ{' '}
                <strong dir="ltr">{confirmDeleteCredit.amountOwedMAD} MAD</strong>؟
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteCredit(null)}
                  className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={busyId === confirmDeleteCredit.id}
                  onClick={handleConfirmDeleteRecord}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black cursor-pointer"
                >
                  تأكيد الحذف
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Edit Caisse Credit Modal */}
      {editingCaisseCredit && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sb-modal-backdrop">
            <form
              onSubmit={handleSaveEditCaisseCredit}
              className="bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 max-w-md w-full space-y-3.5 text-xs shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
                <span className="font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-amber-500" />
                  <span>تعديل كريدي لاكيس</span>
                </span>
                <button
                  type="button"
                  onClick={() => setEditingCaisseCredit(null)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">اسم الزبون</label>
                <input
                  type="text"
                  value={editCaisseName}
                  onChange={(e) => setEditCaisseName(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">رقم الهاتف</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={editCaissePhone}
                  onChange={(e) => setEditCaissePhone(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono text-zinc-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    الكريدي المتبقي (MAD)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editCaisseRemaining}
                    onChange={(e) => setEditCaisseRemaining(e.target.value)}
                    required
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-orange-300 dark:border-orange-500/40 rounded-xl px-3 py-2 font-mono font-black text-zinc-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">التاريخ</label>
                  <input
                    type="date"
                    value={editCaisseDate}
                    onChange={(e) => setEditCaisseDate(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono text-zinc-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">ملاحظة</label>
                <input
                  type="text"
                  value={editCaisseNote}
                  onChange={(e) => setEditCaisseNote(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCaisseCredit(null)}
                  className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={busyId === editingCaisseCredit.id}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black cursor-pointer"
                >
                  حفظ التعديل ✓
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* Delete Caisse Credit Confirmation Modal */}
      {confirmDeleteCaisseCredit && (
        <ModalPortal>
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 sb-modal-backdrop">
            <div className="bg-white dark:bg-[#141720] border border-rose-300 dark:border-rose-500/40 rounded-2xl p-5 max-w-sm w-full space-y-3.5 text-xs shadow-2xl">
              <div className="font-black text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <span>تأكيد حذف عملية الكريدي من لاكيس</span>
              </div>
              <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                سيتم حذف هذه العملية نهائياً للزبون{' '}
                <strong>{confirmDeleteCaisseCredit.clientName || 'زبون'}</strong> ({confirmDeleteCaisseCredit.creditRemainingMAD} MAD). هل تود المتابعة؟
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteCaisseCredit(null)}
                  className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={busyId === confirmDeleteCaisseCredit.id}
                  onClick={handleConfirmDeleteCaisseCredit}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black cursor-pointer"
                >
                  تأكيد الحذف
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Dedicated Client Credit Detail Modal (Full History + Add Credit + Cash/Bank Partial or Full Payoff) */}
      {detailAccount && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[104] flex items-center justify-center p-3 sm:p-4 sb-modal-backdrop"
            onClick={() => setDetailAccountKey(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl text-xs"
            >
              {/* Modal Header */}
              <div className="px-4 sm:px-6 py-4 border-b border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-900/70 flex flex-wrap items-start justify-between gap-3 shrink-0">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-base font-black text-zinc-900 dark:text-white truncate">
                      {detailAccount.clientName}
                    </h4>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">·</span>
                    <span
                      className={`text-[11px] font-black ${
                        detailAccount.totalOwedMAD <= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : detailAccount.status === 'partial'
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-orange-700 dark:text-orange-300'
                      }`}
                    >
                      {detailAccount.totalOwedMAD <= 0
                        ? 'خالص ✓'
                        : detailAccount.status === 'partial'
                        ? 'دفعة جزئية'
                        : 'كريدي مفتوح'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                    {detailAccount.allPhones.length > 0 ? (
                      <span dir="ltr" className="font-mono font-bold text-zinc-700 dark:text-zinc-300">
                        {detailAccount.allPhones.join(' · ')}
                      </span>
                    ) : (
                      <span>بدون رقم هاتف</span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{detailAccount.latestDate}</span>
                    <span aria-hidden="true">·</span>
                    <span>{detailAccount.transactions.length} عملية</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <div className="px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/35 font-mono font-black text-sm text-orange-800 dark:text-orange-200 tabular-nums">
                    {detailAccount.totalOwedMAD} MAD
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailActionTab('add');
                      window.setTimeout(() => {
                        try {
                          detailAddAmountInputRef.current?.focus();
                        } catch {
                          // Ignore focus error on legacy browsers
                        }
                      }, 40);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة كريدي</span>
                  </button>
                  {(() => {
                    const credStr =
                      detailAccount.barberBreakdowns.length > 0
                        ? detailAccount.barberBreakdowns
                            .map((b) => `${b.arName} (${b.totalMAD} MAD)`)
                            .join(' + ')
                        : 'صالون بومليك';
                    const modalWaUrl = buildCreditWhatsAppReminderUrl({
                      clientPhone: detailAccount.primaryPhone,
                      clientName: detailAccount.clientName,
                      amountOwedMAD: detailAccount.totalOwedMAD,
                      creditorName: credStr,
                      creditDate: detailAccount.latestDate,
                      lang,
                    });
                    return modalWaUrl ? (
                      <a
                        href={modalWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                        title="تذكير واتساب"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">واتساب</span>
                      </a>
                    ) : null;
                  })()}
                  <button
                    type="button"
                    onClick={() => setDetailAccountKey(null)}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                    aria-label="إغلاق"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                {/* Per-Barber Remaining Summary */}
                {detailAccount.barberBreakdowns.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {detailAccount.barberBreakdowns.map((b) => (
                      <div
                        key={b.barberId}
                        className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-black text-zinc-900 dark:text-white truncate">
                            {b.arName}
                          </div>
                          {(b.manualMAD > 0 || b.caisseMAD > 0) && (
                            <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                              {[
                                b.manualMAD > 0 ? `السجل: ${b.manualMAD} MAD` : '',
                                b.caisseMAD > 0 ? `لاكيس: ${b.caisseMAD} MAD` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                        </div>
                        <span
                          dir="ltr"
                          className="font-mono font-black text-sm text-orange-700 dark:text-orange-300 tabular-nums shrink-0"
                        >
                          {b.totalMAD} MAD
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Segmented Action Switcher: Pay (Cash / Bank) vs Add Credit */}
                <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-900/50 p-3.5 sm:p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-200/70 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setDetailActionTab('pay')}
                      className={`py-2 px-3 rounded-lg font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        detailActionTab === 'pay'
                          ? 'bg-white dark:bg-zinc-800 text-emerald-700 dark:text-emerald-300 shadow-xs'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>تسجيل أداء / خلاص</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailActionTab('add')}
                      className={`py-2 px-3 rounded-lg font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        detailActionTab === 'add'
                          ? 'bg-white dark:bg-zinc-800 text-orange-700 dark:text-orange-300 shadow-xs'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>إضافة كريدي جديد (+)</span>
                    </button>
                  </div>

                  {detailActionTab === 'pay' ? (
                    (() => {
                      const targetRow =
                        detailPayBarberId !== 'all'
                          ? detailAccount.barberBreakdowns.find((b) =>
                              matchesCaisseBarber(b.barberId, undefined, detailPayBarberId, roster)
                            )
                          : undefined;
                      const maxPayableMAD = targetRow
                        ? targetRow.totalMAD
                        : detailAccount.totalOwedMAD;

                      if (detailAccount.totalOwedMAD <= 0) {
                        return (
                          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold">
                              حساب هذا الزبون خالص حالياً (0 MAD).
                            </span>
                            <button
                              type="button"
                              onClick={() => setDetailActionTab('add')}
                              className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-black text-[11px] cursor-pointer"
                            >
                              إضافة كريدي جديد +
                            </button>
                          </div>
                        );
                      }

                      const numericPayAmt = Math.max(0, Number(detailPayAmount) || 0);

                      return (
                        <div className="space-y-3">
                          {detailAccount.barberBreakdowns.length > 1 && (
                            <div>
                              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                                الأداء مخصص لـ:
                              </label>
                              <select
                                value={detailPayBarberId}
                                onChange={(e) => {
                                  setDetailPayBarberId(e.target.value);
                                  setDetailPayAmount('');
                                }}
                                className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-bold text-zinc-900 dark:text-white"
                              >
                                <option value="all">
                                  جميع الحلاقين ({detailAccount.totalOwedMAD} MAD)
                                </option>
                                {detailAccount.barberBreakdowns.map((b) => (
                                  <option key={b.barberId} value={b.barberId}>
                                    {b.arName} ({b.totalMAD} MAD)
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          <PaymentMethodToggle
                            compact
                            value={detailPayMethod}
                            onChange={setDetailPayMethod}
                          />

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                                مبلغ الدفعة (MAD) — الأقصى: {maxPayableMAD}
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={maxPayableMAD}
                                step="1"
                                value={detailPayAmount}
                                onChange={(e) => setDetailPayAmount(e.target.value)}
                                placeholder={`مثال: ${Math.min(50, maxPayableMAD)}`}
                                className="w-full bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono font-black text-zinc-900 dark:text-white tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                                ملاحظة الأداء (اختياري)
                              </label>
                              <input
                                type="text"
                                value={detailPayNote}
                                onChange={(e) => setDetailPayNote(e.target.value)}
                                placeholder="مثال: تسبيق / أداء جزء من الدين..."
                                className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <button
                              type="button"
                              disabled={
                                busyId === detailAccount.accountKey ||
                                numericPayAmt <= 0 ||
                                maxPayableMAD <= 0
                              }
                              onClick={async () => {
                                const applied = Math.min(maxPayableMAD, numericPayAmt);
                                const ok = await handlePayUnifiedAccount(detailAccount, {
                                  requestedPay: applied,
                                  targetBarberId: detailPayBarberId,
                                  paymentMethod: detailPayMethod,
                                  note: detailPayNote,
                                });
                                if (ok) {
                                  setDetailPayAmount('');
                                  setDetailPayNote('');
                                }
                              }}
                              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>
                                {numericPayAmt > 0
                                  ? `تسجيل دفعة جزئية (${Math.min(maxPayableMAD, numericPayAmt)} MAD)`
                                  : 'تسجيل دفعة جزئية'}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={busyId === detailAccount.accountKey || maxPayableMAD <= 0}
                              onClick={async () => {
                                const ok = await handlePayUnifiedAccount(detailAccount, {
                                  requestedPay: maxPayableMAD,
                                  targetBarberId: detailPayBarberId,
                                  paymentMethod: detailPayMethod,
                                  note: detailPayNote,
                                });
                                if (ok) {
                                  setDetailPayAmount('');
                                  setDetailPayNote('');
                                }
                              }}
                              className={`px-4 py-2 rounded-xl text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                                detailPayMethod === 'online_bank'
                                  ? 'bg-sky-600 hover:bg-sky-500'
                                  : 'bg-emerald-600 hover:bg-emerald-500'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {detailPayMethod === 'online_bank'
                                  ? `خلص الكل أونلاين (${maxPayableMAD} MAD)`
                                  : `خلص الكل نقداً (${maxPayableMAD} MAD)`}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <form onSubmit={handleDetailAddCredit} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                            المبلغ المضاف (MAD) *
                          </label>
                          <input
                            ref={detailAddAmountInputRef}
                            type="number"
                            min={1}
                            step="1"
                            required
                            value={detailAddAmount}
                            onChange={(e) => setDetailAddAmount(e.target.value)}
                            placeholder="50"
                            className="w-full bg-white dark:bg-zinc-950 border border-orange-300 dark:border-orange-500/40 rounded-xl px-3 py-2 font-mono font-black text-zinc-900 dark:text-white tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                            الحلاق المستحق *
                          </label>
                          <select
                            value={detailAddBarberId}
                            onChange={(e) => setDetailAddBarberId(e.target.value)}
                            className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-bold text-zinc-900 dark:text-white"
                          >
                            {barberOptions.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.isOwner ? `${b.arName} (الإدارة)` : b.arName}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                            التاريخ
                          </label>
                          <input
                            type="date"
                            value={detailAddDate}
                            onChange={(e) => setDetailAddDate(e.target.value)}
                            className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono text-zinc-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                            تفاصيل / ملاحظة (الخدمة...)
                          </label>
                          <input
                            type="text"
                            value={detailAddNote}
                            onChange={(e) => setDetailAddNote(e.target.value)}
                            placeholder="مثال: حسانة + لحية..."
                            className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={detailAddBusy}
                          className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          {detailAddBusy ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                          <span>إضافة للحساب دون مس السجل القديم ✓</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Full Chronological Transaction Log */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h5 className="font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2">
                      <History className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                      <span>السجل الكامل للعمليات ({detailAccount.transactions.length})</span>
                    </h5>
                  </div>

                  {detailAccount.transactions.length === 0 ? (
                    <div className="p-6 text-center rounded-xl bg-stone-50 dark:bg-zinc-900/50 border border-stone-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                      لا توجد عمليات مسجلة بعد لهذا الحساب.
                    </div>
                  ) : (
                    <div className="divide-y divide-stone-200/80 dark:divide-zinc-800 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60 overflow-hidden">
                      {detailAccount.transactions.map((tx) => (
                        <div
                          key={tx.id}
                          className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md font-black text-[11px] font-mono tabular-nums ${
                                  tx.type === 'add'
                                    ? 'bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200'
                                    : tx.type === 'payment'
                                    ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                                    : tx.type === 'clear'
                                    ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                                }`}
                              >
                                {tx.type === 'add'
                                  ? `إضافة +${tx.amountMAD} MAD`
                                  : tx.type === 'payment'
                                  ? `أداء -${tx.amountMAD} MAD`
                                  : tx.type === 'clear'
                                  ? `تسوية -${tx.amountMAD} MAD`
                                  : `تعديل ${tx.amountMAD} MAD`}
                              </span>
                              <span className="font-bold text-zinc-900 dark:text-white">
                                {tx.barberName}
                              </span>
                              {tx.type === 'payment' && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    tx.paymentMethod === 'online_bank'
                                      ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200'
                                      : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                                  }`}
                                >
                                  {tx.paymentMethod === 'online_bank'
                                    ? 'أونلاين / الكونط'
                                    : 'نقداً / لاكيس'}
                                </span>
                              )}
                              {tx.source === 'caisse' && (
                                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                                  · لاكيس
                                </span>
                              )}
                            </div>

                            {tx.note && (
                              <div className="text-[11px] text-zinc-700 dark:text-zinc-300">
                                {tx.note}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-zinc-500 dark:text-zinc-400">
                              <span dir="ltr" className="font-mono tabular-nums">
                                {formatTxTimestamp(tx.createdAt, tx.date)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>بواسطة: {tx.createdBy}</span>
                            </div>
                          </div>

                          {tx.balanceAfterMAD !== undefined && (
                            <div className="text-start sm:text-end shrink-0">
                              <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                الباقي بعد العملية
                              </div>
                              <div
                                dir="ltr"
                                className="font-mono font-black text-xs text-zinc-900 dark:text-white tabular-nums"
                              >
                                {tx.balanceAfterMAD} MAD
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Collapsed-by-Default Underlying Records (Edit / Delete) */}
                {(detailAccount.manualRecords.length > 0 ||
                  detailAccount.openCaisseEntries.length > 0) && (
                  <div className="pt-2 border-t border-stone-200 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setDetailSubRecordsOpen((p) => !p)}
                      className="w-full flex items-center justify-between gap-2 text-[11px] font-bold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer py-1"
                    >
                      <span>تعديل أو حذف السجلات الأصلية</span>
                      {detailSubRecordsOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {detailSubRecordsOpen && (
                      <div className="mt-2 space-y-1.5">
                        {detailAccount.manualRecords.map((rec) => (
                          <div
                            key={rec.id}
                            className="p-2.5 rounded-xl bg-amber-50/50 dark:bg-zinc-900 border border-amber-200/70 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-zinc-800 dark:text-zinc-200">
                                سجل الكريدي ·{' '}
                                {rec.barberName ||
                                  getCaisseBarberMeta(rec.barberId || 'hassan', roster).arName}
                              </span>
                              <span className="font-mono font-black text-orange-700 dark:text-orange-300 tabular-nums">
                                {getEffectiveManualCreditRemaining(rec)} MAD
                              </span>
                              {rec.note && (
                                <span className="text-zinc-500 dark:text-zinc-400">· {rec.note}</span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(rec)}
                                className="p-1.5 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                                title="تعديل"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={busyId === rec.id}
                                onClick={() => setConfirmDeleteCredit(rec)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                title="حذف"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                        {detailAccount.openCaisseEntries.map((ce) => (
                          <div
                            key={ce.id}
                            className="p-2.5 rounded-xl bg-emerald-50/40 dark:bg-zinc-900 border border-emerald-200/70 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-zinc-800 dark:text-zinc-200">
                                لاكيس · {getCaisseBarberMeta(ce.barberId, roster).arName}
                              </span>
                              <span className="font-mono font-black text-orange-700 dark:text-orange-300 tabular-nums">
                                {getEffectiveCaisseCreditRemaining(ce)} MAD
                              </span>
                              <span className="font-mono text-zinc-400">· {ce.date}</span>
                              {ce.note && (
                                <span className="text-zinc-500 dark:text-zinc-400">· {ce.note}</span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditCaisseCredit(ce)}
                                className="p-1.5 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                                title="تعديل"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={busyId === ce.id}
                                onClick={() => setConfirmDeleteCaisseCredit(ce)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                title="حذف"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Unified Client Credit Cards (Tap Any Client for Full Detail Modal) */}
      <div className="space-y-2.5">
        {filteredUnifiedAccounts.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-white dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400 space-y-2">
            <p>
              {searchQuery.trim()
                ? `لا توجد سجلات كريدي مطابقة للبحث "${searchQuery.trim()}".`
                : 'لا توجد سجلات كريدي مطابقة في هذه القائمة حالياً.'}
            </p>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-3 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
              >
                عرض الكل
              </button>
            )}
          </div>
        ) : (
          filteredUnifiedAccounts.map((acc) => {
            const isPaid = acc.totalOwedMAD <= 0;
            const activeBarberRow =
              barberFilter !== 'all'
                ? acc.barberBreakdowns.find((b) =>
                    matchesCaisseBarber(b.barberId, undefined, barberFilter, roster)
                  )
                : undefined;
            const payableTargetMAD = activeBarberRow ? activeBarberRow.totalMAD : acc.totalOwedMAD;
            const chosenPayMethod = accountPayMethodByKey[acc.accountKey] || 'cash';
            const isPayingThis = payingAccountKey === acc.accountKey;
            const isDetailsExpanded = Boolean(expandedAccountDetails[acc.accountKey]);

            const creditorDesc =
              acc.barberBreakdowns.length > 0
                ? acc.barberBreakdowns.map((b) => `${b.arName} (${b.totalMAD} MAD)`).join(' + ')
                : 'صالون بومليك';
            const waUrl = buildCreditWhatsAppReminderUrl({
              clientPhone: acc.primaryPhone,
              clientName: acc.clientName,
              amountOwedMAD: acc.totalOwedMAD,
              creditorName: creditorDesc,
              creditDate: acc.latestDate,
              note: acc.manualRecords[0]?.note || acc.openCaisseEntries[0]?.note,
              lang,
            });

            const primaryManual = acc.manualRecords[0];
            const primaryCaisse = acc.openCaisseEntries[0] || acc.caisseEntries[0];

            return (
              <div
                key={acc.accountKey}
                role="button"
                tabIndex={0}
                onClick={() => openDetailModal(acc)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openDetailModal(acc);
                  }
                }}
                className={`p-3.5 sm:p-4 rounded-2xl border transition-all text-xs space-y-2.5 cursor-pointer ${
                  isPaid
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-500/30 opacity-90 hover:border-emerald-400'
                    : 'bg-white dark:bg-[#141720] border-stone-200 dark:border-zinc-800 hover:border-orange-300 dark:hover:border-orange-500/50 shadow-2xs'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        isPaid
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-orange-100 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300'
                      }`}
                    >
                      <User className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-sm text-zinc-900 dark:text-white truncate">
                          {acc.clientName}
                        </span>
                        <span
                          className={`text-[10.5px] font-bold ${
                            isPaid
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : acc.status === 'partial'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-orange-700 dark:text-orange-300'
                          }`}
                        >
                          {isPaid ? 'خالص ✓' : acc.status === 'partial' ? 'دفعة جزئية' : 'كريدي مفتوح'}
                        </span>
                        {acc.barberBreakdowns.length > 1 && (
                          <span className="text-[10.5px] font-black text-amber-800 dark:text-amber-200">
                            · عند {acc.barberBreakdowns.length} حلاقين
                          </span>
                        )}
                      </div>

                      {/* Per-Barber Breakdown */}
                      {acc.barberBreakdowns.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]">
                          {acc.barberBreakdowns.map((b) => (
                            <span
                              key={b.barberId}
                              className="font-bold text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1"
                            >
                              <span>{b.arName}:</span>
                              <span dir="ltr" className="font-mono font-black text-orange-700 dark:text-orange-300 tabular-nums">
                                {b.totalMAD} MAD
                              </span>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {acc.allPhones.length > 0 ? (
                          <span dir="ltr" className="font-mono font-bold text-zinc-700 dark:text-zinc-300">
                            {acc.allPhones.join(' · ')}
                          </span>
                        ) : (
                          <span>بدون رقم هاتف</span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{acc.latestDate}</span>
                        {primaryManual?.lastPaymentMethod === 'online_bank' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-sky-700 dark:text-sky-300 font-bold inline-flex items-center gap-1">
                              <Landmark className="w-3 h-3 shrink-0" />
                              <span>أونلاين / الكونط</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Actions & Per-Client "+" Credit Entry */}
                  <div
                    className="flex flex-wrap items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/30 font-mono font-black text-sm text-orange-800 dark:text-orange-200 tabular-nums">
                      {isPaid ? '0 MAD' : `${acc.totalOwedMAD} MAD`}
                    </div>

                    <button
                      type="button"
                      onClick={() => openDetailModal(acc)}
                      className="min-h-[34px] px-2.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                      <span>الملف والسجل</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openDetailModal(acc, 'add')}
                      title="إضافة كريدي جديد لهذا الزبون"
                      aria-label={`إضافة كريدي جديد لـ ${acc.clientName}`}
                      className="min-h-[34px] px-2.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-[11px] inline-flex items-center gap-1 shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة</span>
                    </button>

                    {!isPaid && payableTargetMAD > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setAccountPayMethodByKey((prev) => ({
                              ...prev,
                              [acc.accountKey]:
                                prev[acc.accountKey] === 'online_bank' ? 'cash' : 'online_bank',
                            }))
                          }
                          title="اختيار طريقة الأداء: نقداً أو أونلاين لكونط حسن"
                          className={`min-h-[34px] px-2.5 py-1.5 rounded-xl border font-black text-[11px] flex items-center gap-1 cursor-pointer transition-colors ${
                            chosenPayMethod === 'online_bank'
                              ? 'bg-sky-100 dark:bg-sky-500/20 border-sky-500 text-sky-950 dark:text-sky-100'
                              : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-sky-300'
                          }`}
                        >
                          <Landmark className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {chosenPayMethod === 'online_bank' ? 'أونلاين / الكونط ✓' : 'نقداً | أونلاين'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === acc.accountKey}
                          onClick={() => void handlePayUnifiedAccount(acc, payableTargetMAD)}
                          className={`min-h-[34px] px-3 py-1.5 rounded-xl text-white font-black flex items-center gap-1 cursor-pointer ${
                            chosenPayMethod === 'online_bank'
                              ? 'bg-sky-600 hover:bg-sky-500'
                              : 'bg-emerald-600 hover:bg-emerald-500'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {activeBarberRow
                              ? `خلص (${activeBarberRow.arName})`
                              : chosenPayMethod === 'online_bank'
                              ? 'خلص الكل أونلاين'
                              : 'خلص الكل'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPayingAccountKey(isPayingThis ? null : acc.accountKey);
                            setPayAmountInput('');
                          }}
                          className="min-h-[34px] px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 font-bold cursor-pointer"
                        >
                          دفعة جزئية
                        </button>
                      </>
                    )}

                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[34px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1 shadow-xs transition-colors"
                        title="تذكير مباشر عبر واتساب"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">واتساب</span>
                      </a>
                    )}

                    {(primaryManual || primaryCaisse) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (primaryManual) {
                            handleStartEdit(primaryManual);
                          } else if (primaryCaisse) {
                            handleOpenEditCaisseCredit(primaryCaisse);
                          }
                        }}
                        className="min-h-[34px] p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                        title="تعديل"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {isPayingThis && !isPaid && payableTargetMAD > 0 && (
                  <div
                    className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <PaymentMethodToggle
                      compact
                      value={chosenPayMethod}
                      onChange={(next) =>
                        setAccountPayMethodByKey((prev) => ({
                          ...prev,
                          [acc.accountKey]: next,
                        }))
                      }
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-zinc-600 dark:text-zinc-300">
                        شحال عطا دابا (MAD):
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={payableTargetMAD}
                        value={payAmountInput}
                        onChange={(e) => setPayAmountInput(e.target.value)}
                        placeholder={`أقصى مبلغ: ${payableTargetMAD}`}
                        className="w-32 bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-zinc-900 dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={busyId === acc.accountKey}
                        onClick={() => void handlePayUnifiedAccount(acc)}
                        className={`px-3 py-1.5 rounded-lg text-white font-black cursor-pointer ${
                          chosenPayMethod === 'online_bank'
                            ? 'bg-sky-600 hover:bg-sky-500'
                            : 'bg-emerald-600 hover:bg-emerald-500'
                        }`}
                      >
                        تأكيد الدفعة ✓
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayingAccountKey(null)}
                        className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                )}

                {/* Progressive "Hide Until Tapped" Transaction Log & Underlying Sub-Records */}
                <div
                  className="pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedAccountDetails((prev) => ({
                        ...prev,
                        [acc.accountKey]: !prev[acc.accountKey],
                      }))
                    }
                    className="w-full flex items-center justify-between gap-2 text-[11px] font-bold text-zinc-600 dark:text-zinc-300 hover:text-orange-700 dark:hover:text-orange-300 cursor-pointer py-0.5"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                      <span>
                        سجل المعاملات والتفاصيل ({acc.transactions.length})
                      </span>
                    </span>
                    {isDetailsExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {isDetailsExpanded && (
                    <div className="mt-2.5 space-y-2.5">
                      {acc.transactions.length > 0 && (
                        <div className="space-y-1">
                          {acc.transactions.map((tx) => (
                            <div
                              key={tx.id}
                              className="p-2 rounded-xl bg-zinc-50 dark:bg-zinc-950/75 border border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-md font-black font-mono tabular-nums ${
                                    tx.type === 'add'
                                      ? 'bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200'
                                      : tx.type === 'payment'
                                      ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                                      : tx.type === 'clear'
                                      ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                      : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                                  }`}
                                >
                                  {tx.type === 'add'
                                    ? `+${tx.amountMAD} MAD`
                                    : tx.type === 'payment'
                                    ? `أداء -${tx.amountMAD} MAD`
                                    : tx.type === 'clear'
                                    ? `فك -${tx.amountMAD} MAD`
                                    : `تعديل ${tx.amountMAD} MAD`}
                                </span>
                                <span className="font-bold text-zinc-800 dark:text-zinc-200">
                                  {tx.barberName}
                                </span>
                                {tx.type === 'payment' && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                      tx.paymentMethod === 'online_bank'
                                        ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200'
                                        : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                                    }`}
                                  >
                                    {tx.paymentMethod === 'online_bank'
                                      ? 'أونلاين / الكونط'
                                      : 'نقداً / لاكيس'}
                                  </span>
                                )}
                                {tx.source === 'caisse' && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                    لاكيس
                                  </span>
                                )}
                                {tx.note && (
                                  <span className="text-zinc-600 dark:text-zinc-400">
                                    · {tx.note}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[10px] text-zinc-500 dark:text-zinc-400 font-mono">
                                {tx.balanceAfterMAD !== undefined && (
                                  <span className="font-bold text-zinc-700 dark:text-zinc-300 tabular-nums">
                                    الباقي: {tx.balanceAfterMAD} MAD
                                  </span>
                                )}
                                <span dir="ltr">{formatTxTimestamp(tx.createdAt, tx.date)}</span>
                                <span className="font-sans">({tx.createdBy})</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Underlying Manual & Caisse Records Management (Edit / Delete) */}
                      {(acc.manualRecords.length > 0 || acc.openCaisseEntries.length > 0) && (
                        <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800 space-y-1.5">
                          <div className="text-[10px] font-black text-zinc-500 dark:text-zinc-400">
                            الملفات المرتبطة بالحساب (تعديل أو حذف):
                          </div>
                          {acc.manualRecords.map((rec) => (
                            <div
                              key={rec.id}
                              className="p-2 rounded-lg bg-amber-50/50 dark:bg-zinc-900/70 border border-amber-200/70 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-zinc-800 dark:text-zinc-200">
                                  سجل الكريدي · {rec.barberName || getCaisseBarberMeta(rec.barberId || 'hassan', roster).arName}
                                </span>
                                <span className="font-mono font-black text-orange-700 dark:text-orange-300 tabular-nums">
                                  {getEffectiveManualCreditRemaining(rec)} MAD
                                </span>
                                {rec.note && (
                                  <span className="text-zinc-500 dark:text-zinc-400">· {rec.note}</span>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(rec)}
                                  className="p-1.5 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                                  title="تعديل"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === rec.id}
                                  onClick={() => setConfirmDeleteCredit(rec)}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                  title="حذف"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                          {acc.openCaisseEntries.map((ce) => (
                            <div
                              key={ce.id}
                              className="p-2 rounded-lg bg-emerald-50/40 dark:bg-zinc-900/70 border border-emerald-200/70 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-zinc-800 dark:text-zinc-200">
                                  لاكيس · {getCaisseBarberMeta(ce.barberId, roster).arName}
                                </span>
                                <span className="font-mono font-black text-orange-700 dark:text-orange-300 tabular-nums">
                                  {getEffectiveCaisseCreditRemaining(ce)} MAD
                                </span>
                                <span className="font-mono text-zinc-400">· {ce.date}</span>
                                {ce.note && (
                                  <span className="text-zinc-500 dark:text-zinc-400">· {ce.note}</span>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditCaisseCredit(ce)}
                                  className="p-1.5 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                                  title="تعديل"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === ce.id}
                                  onClick={() => setConfirmDeleteCaisseCredit(ce)}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                  title="حذف"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
