import { useCallback, useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { recordFirestoreRead, recordFirestoreWrite } from './firestoreQuotaStore';
import { safeStorageGet, safeStorageSet } from './safeBrowser';
import { formatDateTimeDMY } from './dateFormat';

export const SALON_RULES_VISIBLE_KEY = 'salon_boumlik_show_salon_rules';
export const SALON_RULES_CONFIG_KEY = 'salon_boumlik_salon_rules_config_v2';
export const SALON_RULES_SYNC_META_KEY = 'salon_boumlik_salon_rules_sync_meta_v1';
export const SALON_RULES_COLLECTION = 'settings';
export const SALON_RULES_DOC_ID = 'salonRulesConfig';
const SALON_RULES_EVENT = 'sb-salon-rules-config-change';
const SALON_RULES_SYNC_EVENT = 'sb-salon-rules-sync-meta-change';

export type SalonRulesExportTheme = 'dark_gold' | 'light_print';
export type SalonRulesExportPageSize = 'a4' | 'a3';
export type SalonRulesSyncStatus = 'published' | 'local_only' | 'dirty';

export interface SalonRulesSyncMeta {
  status: SalonRulesSyncStatus;
  lastPublishedAt?: string;
  lastPublishedBy?: string;
  lastErrorCode?: string;
  lastErrorMessage?: string;
}

export const SALON_RULES_SECURITY_RULE_SNIPPET = `// Add inside match /settings/{settingId} (create/update) in firestore.rules:
(settingId == 'salonRulesConfig'
  && incoming().id == 'salonRulesConfig'
  && incoming().rules is list
  && incoming().rules.size() <= 40
  && incoming().updatedAt is string
  && incoming().updatedBy is string)`;

export type SalonRuleIconKey =
  | 'bike'
  | 'smoking'
  | 'scissors'
  | 'trash'
  | 'noise'
  | 'respect'
  | 'chair'
  | 'wait'
  | 'food'
  | 'zone'
  | 'phone'
  | 'kids';

export const SALON_RULE_ICON_OPTIONS: Array<{ key: SalonRuleIconKey; labelAr: string }> = [
  { key: 'bike', labelAr: 'دراجة / تروتينيت' },
  { key: 'smoking', labelAr: 'منع التدخين' },
  { key: 'scissors', labelAr: 'أدوات الحلاقة' },
  { key: 'trash', labelAr: 'النظافة / الأزبال' },
  { key: 'noise', labelAr: 'الهدوء / الصوت' },
  { key: 'respect', labelAr: 'الاحترام' },
  { key: 'chair', labelAr: 'كرسي الحلاقة' },
  { key: 'wait', labelAr: 'الموعد / الانتظار' },
  { key: 'food', labelAr: 'الأكل والشرب' },
  { key: 'zone', labelAr: 'منطقة العمل' },
  { key: 'phone', labelAr: 'الهاتف' },
  { key: 'kids', labelAr: 'الأطفال والنظام' },
];

export interface SalonRuleItem {
  id: string;
  number: string;
  icon: SalonRuleIconKey;
  isProhibition: boolean;
  visible: boolean;
  titleAr: string;
  descAr: string;
  titleFr: string;
  titleEn: string;
  isCustom?: boolean;
}

export interface SalonRulesConfig {
  version: 2;
  showHomeButton: boolean;
  showSocialLinks: boolean;
  showWebsiteAndMaps: boolean;
  showQrCodes: boolean;
  exportTheme?: SalonRulesExportTheme;
  exportPageSize?: SalonRulesExportPageSize;
  posterTitleAr: string;
  posterSubtitleAr: string;
  footerNoteAr: string;
  updatedAt: string;
  updatedBy?: string;
  rules: SalonRuleItem[];
}

export const DEFAULT_SALON_RULES_ITEMS: SalonRuleItem[] = [
  {
    id: 'no-scooters',
    number: '01',
    icon: 'bike',
    isProhibition: true,
    visible: true,
    titleAr: 'يُمنع إدخال الدراجات والتروتينيت',
    descAr: 'يُرجى ترك الدراجات الهوائية والنارية والتروتينيت خارج المحل.',
    titleFr: 'Vélos & trottinettes interdits à l’intérieur',
    titleEn: 'No bikes or scooters inside',
  },
  {
    id: 'no-smoking',
    number: '02',
    icon: 'smoking',
    isProhibition: true,
    visible: true,
    titleAr: 'يُمنع التدخين تماماً',
    descAr: 'المحل فضاء صحي خالٍ من السجائر والسجائر الإلكترونية.',
    titleFr: 'Interdiction de fumer',
    titleEn: 'No smoking allowed',
  },
  {
    id: 'no-touch-tools',
    number: '03',
    icon: 'scissors',
    isProhibition: true,
    visible: true,
    titleAr: 'يُمنع لمس أدوات الحلاقة',
    descAr: 'جميع المقصات والماكينات معقّمة ومخصّصة للاستعمال المهني فقط.',
    titleFr: 'Ne pas toucher aux outils du barbier',
    titleEn: 'Do not touch barber tools',
  },
  {
    id: 'no-trash',
    number: '04',
    icon: 'trash',
    isProhibition: true,
    visible: true,
    titleAr: 'يُمنع رمي الأزبال',
    descAr: 'يُرجى وضع المناديل والنفايات داخل السلة المخصّصة لها.',
    titleFr: 'Ne pas jeter de déchets au sol',
    titleEn: 'No littering or trash',
  },
  {
    id: 'no-noise',
    number: '05',
    icon: 'noise',
    isProhibition: true,
    visible: true,
    titleAr: 'يُمنع الضجيج والصوت المرتفع',
    descAr: 'نحرص على أجواء هادئة ومريحة لجميع الزبناء داخل الصالون.',
    titleFr: 'Pas de bruit fort ni de dérangement',
    titleEn: 'No loud noise',
  },
  {
    id: 'respectful-speech',
    number: '06',
    icon: 'respect',
    isProhibition: false,
    visible: true,
    titleAr: 'الاحترام والكلام الطيب',
    descAr: 'الالتزام بالأدب واللباقة والاحترام المتبادل مع الجميع.',
    titleFr: 'Respect et langage courtois',
    titleEn: 'Respectful speech at all times',
  },
  {
    id: 'no-chair-armrests',
    number: '07',
    icon: 'chair',
    isProhibition: true,
    visible: true,
    titleAr: 'عدم الجلوس على كرسي الحلاقة',
    descAr: 'يُمنع الجلوس على كرسي العمل أو مسانده أو الاتكاء عليه دون إذن.',
    titleFr: 'Ne pas s’asseoir sur le fauteuil ou les accoudoirs',
    titleEn: 'Do not sit on barber chair or armrests',
  },
  {
    id: 'no-unnecessary-wait',
    number: '08',
    icon: 'wait',
    isProhibition: false,
    visible: true,
    titleAr: 'الالتزام بالموعد واحترام الدور',
    descAr: 'يُرجى الحضور في الوقت المحدد وعدم الانتظار داخل المحل دون حاجة.',
    titleFr: 'Ponctualité & respect du tour',
    titleEn: 'Respect appointment time & queue',
  },
  {
    id: 'no-food-leftovers',
    number: '09',
    icon: 'food',
    isProhibition: true,
    visible: true,
    titleAr: 'يُمنع ترك بقايا الأكل',
    descAr: 'يُرجى الحفاظ على نظافة الطاولات والمقاعد من بقايا الطعام والمشروبات.',
    titleFr: 'Interdit de laisser des restes de nourriture',
    titleEn: 'No food leftovers or spills',
  },
  {
    id: 'no-work-zone',
    number: '10',
    icon: 'zone',
    isProhibition: true,
    visible: true,
    titleAr: 'يُمنع دخول منطقة العمل',
    descAr: 'حفاظاً على سلامتكم وجودة الحلاقة، يُمنع التواجد خلف كرسي الحلاق.',
    titleFr: 'Accès interdit à la zone de travail',
    titleEn: 'Do not enter the work zone',
  },
  {
    id: 'silent-phone',
    number: '11',
    icon: 'phone',
    isProhibition: false,
    visible: true,
    titleAr: 'الهاتف على الوضع الصامت',
    descAr: 'يُرجى خفض صوت الهاتف أو المكالمات لراحتكم وراحة باقي الزبناء.',
    titleFr: 'Téléphone en mode silencieux',
    titleEn: 'Keep phone volume low',
  },
  {
    id: 'kids-supervision',
    number: '12',
    icon: 'kids',
    isProhibition: false,
    visible: true,
    titleAr: 'سلامة الأطفال والنظام',
    descAr: 'حرصاً على سلامة الصغار قرب الأدوات الحادة، يُرجى مرافقتهم والانتباه لهم.',
    titleFr: 'Enfants sous la surveillance d’un adulte',
    titleEn: 'Supervise children near tools',
  },
];

// Backward-compatible named export
export const SALON_RULES_ITEMS = DEFAULT_SALON_RULES_ITEMS;

export function createDefaultSalonRulesConfig(): SalonRulesConfig {
  return {
    version: 2,
    showHomeButton: true,
    showSocialLinks: true,
    showWebsiteAndMaps: true,
    showQrCodes: true,
    exportTheme: 'dark_gold',
    exportPageSize: 'a4',
    posterTitleAr: 'قوانين المحل',
    posterSubtitleAr: 'حفاظاً على راحتكم ونظافة الصالون وجودة الخدمة، يُرجى الالتزام بالتعليمات التالية داخل صالون بومليك.',
    footerNoteAr: 'شكراً لتفهمكم وتعاونكم • راحتكم وأناقتكم أولويتنا',
    updatedAt: '',
    updatedBy: '',
    rules: DEFAULT_SALON_RULES_ITEMS.map((r) => ({ ...r })),
  };
}

const VALID_ICON_KEYS = new Set<SalonRuleIconKey>(SALON_RULE_ICON_OPTIONS.map((o) => o.key));

function renumberRules(rules: SalonRuleItem[]): SalonRuleItem[] {
  return rules.map((r, idx) => ({
    ...r,
    number: String(idx + 1).padStart(2, '0'),
  }));
}

function sanitizeRuleItem(raw: unknown, idx: number): SalonRuleItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const titleAr = String(obj.titleAr || '').trim().slice(0, 120);
  if (!titleAr) return null;
  const iconRaw = String(obj.icon || 'respect') as SalonRuleIconKey;
  const icon: SalonRuleIconKey = VALID_ICON_KEYS.has(iconRaw) ? iconRaw : 'respect';
  const id = String(obj.id || `rule-${idx + 1}`).trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `rule-${idx + 1}`;
  return {
    id,
    number: String(idx + 1).padStart(2, '0'),
    icon,
    isProhibition: Boolean(obj.isProhibition),
    visible: obj.visible !== false,
    titleAr,
    descAr: String(obj.descAr || '').trim().slice(0, 260),
    titleFr: String(obj.titleFr || titleAr).trim().slice(0, 140),
    titleEn: String(obj.titleEn || titleAr).trim().slice(0, 140),
    isCustom: Boolean(obj.isCustom),
  };
}

function sanitizeSalonRulesConfig(raw: unknown): SalonRulesConfig {
  const defaults = createDefaultSalonRulesConfig();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;
  const rawRules = Array.isArray(obj.rules) ? obj.rules : null;
  const rules = rawRules
    ? renumberRules(
        rawRules
          .map((item, idx) => sanitizeRuleItem(item, idx))
          .filter((r): r is SalonRuleItem => Boolean(r))
      )
    : defaults.rules;

  const exportTheme: SalonRulesExportTheme =
    obj.exportTheme === 'light_print' ? 'light_print' : 'dark_gold';
  const exportPageSize: SalonRulesExportPageSize =
    obj.exportPageSize === 'a3' ? 'a3' : 'a4';

  return {
    version: 2,
    showHomeButton: obj.showHomeButton !== false,
    showSocialLinks: obj.showSocialLinks !== false,
    showWebsiteAndMaps: obj.showWebsiteAndMaps !== false,
    showQrCodes: obj.showQrCodes !== false,
    exportTheme,
    exportPageSize,
    posterTitleAr: String(obj.posterTitleAr || defaults.posterTitleAr).trim().slice(0, 80) || defaults.posterTitleAr,
    posterSubtitleAr: String(obj.posterSubtitleAr || defaults.posterSubtitleAr).trim().slice(0, 260) || defaults.posterSubtitleAr,
    footerNoteAr: String(obj.footerNoteAr || defaults.footerNoteAr).trim().slice(0, 160) || defaults.footerNoteAr,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
    updatedBy: typeof obj.updatedBy === 'string' ? obj.updatedBy.trim().slice(0, 100) : '',
    rules: rules.length > 0 ? rules : defaults.rules,
  };
}

function dispatchConfigChange(next: SalonRulesConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent<SalonRulesConfig>(SALON_RULES_EVENT, { detail: next }));
  } catch {
    // ignore dispatch failure
  }
}

export function getSalonRulesConfig(): SalonRulesConfig {
  try {
    const raw = safeStorageGet(SALON_RULES_CONFIG_KEY);
    if (raw) {
      return sanitizeSalonRulesConfig(JSON.parse(raw));
    }
    // Migrate legacy single visibility flag cleanly without touching Firestore
    const legacy = safeStorageGet(SALON_RULES_VISIBLE_KEY);
    const defaults = createDefaultSalonRulesConfig();
    if (legacy === 'false' || legacy === '0') {
      defaults.showHomeButton = false;
    }
    return defaults;
  } catch {
    return createDefaultSalonRulesConfig();
  }
}

export function getSalonRulesSyncMeta(): SalonRulesSyncMeta {
  try {
    const raw = safeStorageGet(SALON_RULES_SYNC_META_KEY);
    if (!raw) return { status: 'local_only' };
    const parsed = JSON.parse(raw) as Partial<SalonRulesSyncMeta>;
    const status: SalonRulesSyncStatus =
      parsed.status === 'published' || parsed.status === 'dirty'
        ? parsed.status
        : 'local_only';
    return {
      status,
      lastPublishedAt: typeof parsed.lastPublishedAt === 'string' ? parsed.lastPublishedAt : undefined,
      lastPublishedBy: typeof parsed.lastPublishedBy === 'string' ? parsed.lastPublishedBy : undefined,
      lastErrorCode: typeof parsed.lastErrorCode === 'string' ? parsed.lastErrorCode : undefined,
      lastErrorMessage: typeof parsed.lastErrorMessage === 'string' ? parsed.lastErrorMessage : undefined,
    };
  } catch {
    return { status: 'local_only' };
  }
}

function saveSalonRulesSyncMeta(meta: SalonRulesSyncMeta): SalonRulesSyncMeta {
  safeStorageSet(SALON_RULES_SYNC_META_KEY, JSON.stringify(meta));
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent<SalonRulesSyncMeta>(SALON_RULES_SYNC_EVENT, { detail: meta }));
    } catch {
      // ignore dispatch failure
    }
  }
  return meta;
}

export function useSalonRulesSyncMeta(): SalonRulesSyncMeta {
  const [meta, setMeta] = useState<SalonRulesSyncMeta>(() => getSalonRulesSyncMeta());

  useEffect(() => {
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<SalonRulesSyncMeta>).detail;
      setMeta(detail || getSalonRulesSyncMeta());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === SALON_RULES_SYNC_META_KEY) {
        setMeta(getSalonRulesSyncMeta());
      }
    };
    window.addEventListener(SALON_RULES_SYNC_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(SALON_RULES_SYNC_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return meta;
}

export function saveSalonRulesConfig(
  next: SalonRulesConfig,
  options?: { markDirty?: boolean }
): SalonRulesConfig {
  const stamped: SalonRulesConfig = sanitizeSalonRulesConfig({
    ...next,
    updatedAt: new Date().toISOString(),
  });
  safeStorageSet(SALON_RULES_CONFIG_KEY, JSON.stringify(stamped));
  safeStorageSet(SALON_RULES_VISIBLE_KEY, stamped.showHomeButton ? 'true' : 'false');
  dispatchConfigChange(stamped);

  if (options?.markDirty !== false) {
    const prevMeta = getSalonRulesSyncMeta();
    saveSalonRulesSyncMeta({
      ...prevMeta,
      status: prevMeta.lastPublishedAt ? 'dirty' : 'local_only',
    });
  }
  return stamped;
}

export interface PublishSalonRulesResult {
  ok: boolean;
  config: SalonRulesConfig;
  code?: string;
  message?: string;
}

export async function publishSalonRulesConfigToFirestore(
  config: SalonRulesConfig,
  updatedBy: string
): Promise<PublishSalonRulesResult> {
  const actor = String(updatedBy || 'Hassan').trim().slice(0, 100) || 'Hassan';
  const nowIso = new Date().toISOString();
  const payload = {
    ...sanitizeSalonRulesConfig({
      ...config,
      updatedAt: nowIso,
      updatedBy: actor,
    }),
    id: SALON_RULES_DOC_ID,
    updatedAt: nowIso,
    updatedBy: actor,
  };

  // Always save locally first so edits are never lost
  saveSalonRulesConfig(payload, { markDirty: false });

  try {
    await setDoc(doc(db, SALON_RULES_COLLECTION, SALON_RULES_DOC_ID), payload);
    recordFirestoreWrite(1, 'salon_rules_publish');
    saveSalonRulesSyncMeta({
      status: 'published',
      lastPublishedAt: nowIso,
      lastPublishedBy: actor,
    });
    return { ok: true, config: payload };
  } catch (error) {
    const rawCode =
      typeof (error as { code?: unknown })?.code === 'string'
        ? (error as { code: string }).code
        : 'unknown';
    const rawMessage =
      error instanceof Error ? error.message : String(error || 'Firestore write failed');
    saveSalonRulesSyncMeta({
      status: 'local_only',
      lastPublishedAt: getSalonRulesSyncMeta().lastPublishedAt,
      lastPublishedBy: getSalonRulesSyncMeta().lastPublishedBy,
      lastErrorCode: rawCode,
      lastErrorMessage: rawMessage.slice(0, 240),
    });
    return {
      ok: false,
      config: payload,
      code: rawCode,
      message: rawMessage,
    };
  }
}

let activeRulesUnsub: (() => void) | null = null;
const rulesRemoteSubscribers = new Set<(cfg: SalonRulesConfig) => void>();

function ensureSalonRulesListener(): void {
  if (activeRulesUnsub) return;
  try {
    const ref = doc(db, SALON_RULES_COLLECTION, SALON_RULES_DOC_ID);
    activeRulesUnsub = onSnapshot(
      ref,
      (snap) => {
        if (!snap.metadata?.fromCache) {
          recordFirestoreRead(1, 'salon_rules_stream', true);
        }
        if (snap.exists()) {
          const remote = sanitizeSalonRulesConfig(snap.data());
          const localMeta = getSalonRulesSyncMeta();
          const localConfig = getSalonRulesConfig();
          const localHasNewerDraft =
            Boolean(localConfig.updatedAt) &&
            (!remote.updatedAt || localConfig.updatedAt > remote.updatedAt);
          if (localMeta.status === 'dirty' || (localMeta.status === 'local_only' && localHasNewerDraft)) {
            return;
          }
          safeStorageSet(SALON_RULES_CONFIG_KEY, JSON.stringify(remote));
          safeStorageSet(SALON_RULES_VISIBLE_KEY, remote.showHomeButton ? 'true' : 'false');
          saveSalonRulesSyncMeta({
            status: 'published',
            lastPublishedAt: remote.updatedAt || new Date().toISOString(),
            lastPublishedBy: remote.updatedBy || 'Firestore',
          });
          dispatchConfigChange(remote);
          rulesRemoteSubscribers.forEach((cb) => cb(remote));
        }
      },
      () => {
        // Silently keep localStorage fallback if rules read is denied or offline
        if (activeRulesUnsub) {
          try {
            activeRulesUnsub();
          } catch {
            // ignore
          }
          activeRulesUnsub = null;
        }
      }
    );
  } catch {
    activeRulesUnsub = null;
  }
}

export function subscribeToSalonRulesConfig(
  onData: (config: SalonRulesConfig) => void
): () => void {
  rulesRemoteSubscribers.add(onData);
  onData(getSalonRulesConfig());
  ensureSalonRulesListener();
  return () => {
    rulesRemoteSubscribers.delete(onData);
    if (rulesRemoteSubscribers.size === 0 && activeRulesUnsub) {
      try {
        activeRulesUnsub();
      } catch {
        // ignore
      }
      activeRulesUnsub = null;
    }
  };
}

export function resetSalonRulesConfigToDefaults(): SalonRulesConfig {
  return saveSalonRulesConfig(createDefaultSalonRulesConfig());
}

export function exportSalonRulesJson(config?: SalonRulesConfig): string {
  const target = config || getSalonRulesConfig();
  return JSON.stringify(target, null, 2);
}

export function importSalonRulesJson(rawJson: string): { ok: true; config: SalonRulesConfig } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as Record<string, unknown>).rules)) {
      return { ok: false, error: 'Invalid rules JSON format (missing rules array).' };
    }
    const saved = saveSalonRulesConfig(sanitizeSalonRulesConfig(parsed));
    return { ok: true, config: saved };
  } catch {
    return { ok: false, error: 'Could not parse JSON file.' };
  }
}

export function addSalonRuleItem(
  item: Omit<SalonRuleItem, 'id' | 'number'>
): SalonRulesConfig {
  const current = getSalonRulesConfig();
  const id = `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const nextRules = renumberRules([
    ...current.rules,
    {
      ...item,
      id,
      number: String(current.rules.length + 1).padStart(2, '0'),
      isCustom: true,
    },
  ]);
  return saveSalonRulesConfig({ ...current, rules: nextRules });
}

export function updateSalonRuleItem(
  id: string,
  patch: Partial<Omit<SalonRuleItem, 'id' | 'number'>>
): SalonRulesConfig {
  const current = getSalonRulesConfig();
  const nextRules = renumberRules(
    current.rules.map((r) => (r.id === id ? { ...r, ...patch } : r))
  );
  return saveSalonRulesConfig({ ...current, rules: nextRules });
}

export function deleteSalonRuleItem(id: string): SalonRulesConfig {
  const current = getSalonRulesConfig();
  const filtered = current.rules.filter((r) => r.id !== id);
  return saveSalonRulesConfig({
    ...current,
    rules: filtered.length > 0 ? renumberRules(filtered) : current.rules,
  });
}

export function moveSalonRuleItem(id: string, direction: 'up' | 'down'): SalonRulesConfig {
  const current = getSalonRulesConfig();
  const idx = current.rules.findIndex((r) => r.id === id);
  if (idx < 0) return current;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= current.rules.length) return current;
  const nextRules = [...current.rules];
  const temp = nextRules[idx];
  nextRules[idx] = nextRules[swapIdx];
  nextRules[swapIdx] = temp;
  return saveSalonRulesConfig({ ...current, rules: renumberRules(nextRules) });
}

export function useSalonRulesConfig(): [SalonRulesConfig, (next: SalonRulesConfig) => void] {
  const [config, setConfig] = useState<SalonRulesConfig>(() => getSalonRulesConfig());

  useEffect(() => {
    const unsubRemote = subscribeToSalonRulesConfig((next) => setConfig(next));
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<SalonRulesConfig>).detail;
      if (detail && Array.isArray(detail.rules)) {
        setConfig(detail);
      } else {
        setConfig(getSalonRulesConfig());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === SALON_RULES_CONFIG_KEY || e.key === SALON_RULES_VISIBLE_KEY) {
        setConfig(getSalonRulesConfig());
      }
    };
    window.addEventListener(SALON_RULES_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      unsubRemote();
      window.removeEventListener(SALON_RULES_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = useCallback((next: SalonRulesConfig) => {
    const saved = saveSalonRulesConfig(next);
    setConfig(saved);
  }, []);

  return [config, update];
}

export function formatRulesUpdatedLabel(iso?: string): string {
  if (!iso) return '—';
  return formatDateTimeDMY(iso);
}

// Legacy compatibility helpers synced with config.showHomeButton
export function getShowSalonRules(): boolean {
  return getSalonRulesConfig().showHomeButton;
}

export function setShowSalonRules(visible: boolean): void {
  const current = getSalonRulesConfig();
  saveSalonRulesConfig({ ...current, showHomeButton: visible });
}

export function useShowSalonRules(): [boolean, (visible: boolean) => void] {
  const [config, setConfig] = useSalonRulesConfig();
  const update = useCallback(
    (visible: boolean) => {
      setConfig({ ...config, showHomeButton: visible });
    },
    [config, setConfig]
  );
  return [config.showHomeButton, update];
}
