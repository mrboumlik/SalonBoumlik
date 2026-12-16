import { useEffect, useState } from 'react';
import { safeStorageGet, safeStorageSet } from './safeBrowser';

export type BiometricMethod = 'fingerprint' | 'face';

export interface BarberBiometricRecord {
  barberId: string;
  preferredMethod: BiometricMethod;
  credentialIdB64?: string;
  enrolledMethod?: BiometricMethod;
  enrolledAt?: string;
  setupPromptDismissed?: boolean;
  quickUnlockEnabled?: boolean;
  updatedAt: string;
}

export interface BarberUpdateNoticeConfig {
  id: string;
  dateLabel: string;
  titleAr: string;
  titleFr: string;
  titleEn: string;
  titleAmz: string;
  titleEs: string;
  titleZh: string;
  titlePt: string;
  titleDe: string;
  titleHi: string;
  highlightsAr: string[];
  highlightsFr: string[];
  highlightsEn: string[];
  highlightsAmz: string[];
  highlightsEs: string[];
  highlightsZh: string[];
  highlightsPt: string[];
  highlightsDe: string[];
  highlightsHi: string[];
}

export const BARBER_LATEST_UPDATE_NOTICE: BarberUpdateNoticeConfig = {
  id: '2026-12-biometric-online-bank-v2',
  dateLabel: '2026-12-07',
  titleAr: 'تحديث جديد للصالون (ميزاجور)',
  titleFr: 'Nouvelle mise à jour du salon',
  titleEn: 'New Salon Update',
  titleAmz: 'ⴰⵙⵎⴰⵢⵏⵓ ⴰⵎⴰⵢⵏⵓ ⵏ ⵓⵙⴰⵍⵓⵏ',
  titleEs: 'Nueva actualización del salón',
  titleZh: '沙龙新功能更新',
  titlePt: 'Nova atualização do salão',
  titleDe: 'Neues Salon-Update',
  titleHi: 'नया सैलून अपडेट',
  highlightsAr: [
    'تفعيل الدخول بالبصمة والتعرف على الوجه مع إعدادات الأمان لحساب المشرف العام حسن أيت بومليك والحلاقين (تظهر مرة واحدة فقط).',
    'زر جديد «أونلاين / الكونط» في كل خانات إدخال الفلوس: الوضع الافتراضي يبقى نقداً في المجر، والتحويل البنكي يُحسب للحلاق ولا يدخل للمجر.',
    'بطاقة خاصة في فضاء حسن تعرض مجموع التحويلات البنكية وتفاصيل كل عملية مسجلة بالوقت الفعلي.',
  ],
  highlightsFr: [
    'Déverrouillage Empreinte / Reconnaissance faciale activé pour Hassan Ait Boumlik et les barbiers (invites uniques).',
    'Nouveau sélecteur « En ligne / Compte » sur chaque encaissement : espèces en caisse par défaut, virement crédité au barbier sans entrer dans le tiroir physique.',
    'Carte récapitulative dédiée pour Hassan affichant en direct les montants reçus sur son compte bancaire.',
  ],
  highlightsAmz: [
    'ⴰⵕⵥⵥⵓⵎ ⵙ ⵜⴱⴰⵚⵎⵜ ⴷ ⵡⵓⴷⵎ ⵉ ⵃⴰⵙⴰⵏ ⴰⵢⵜ ⴱⵓⵎⵍⵉⴽ ⴷ ⵉⵎⴽⵕⴰⴹⵏ.',
    'ⵜⴰⵙⵖⵍⵜ « ⴰⵏⵜⵉⵔⵏⵉⵜ / ⵍⴽⵓⵏⵟ » ⴳ ⴽⵓⵍⵍⵓ ⵉⵎⵓⵔⴰ ⵏ ⵉⴷⵔⵉⵎⵏ ⴱⵍⴰ ⴰⴷ ⴽⵛⵎⵏ ⵖⵔ ⵍⴰⴽⵉⵙ.',
    'ⵜⴰⴽⴰⵕⴹⴰ ⵜⴰⵎⵥⵍⴰⵢⵜ ⵉ ⵃⴰⵙⴰⵏ ⵉ ⵓⴹⴼⵓⵕ ⵏ ⵉⴷⵔⵉⵎⵏ ⵏ ⵍⴽⵓⵏⵟ ⴰⴱⴰⵏⴽⵉ.',
  ],
  highlightsEn: [
    'Fingerprint & Face ID quick unlock and Lock & Security controls enabled for Hassan Ait Boumlik and all barbers (once-only prompts).',
    'New "Online / Hassan Bank" toggle on every money-entry flow: cash to physical drawer stays default; online payments credit the barber while bypassing drawer cash.',
    'Dedicated real-time summary card for Hassan tracking every payment sent to his bank account.',
  ],
  highlightsEs: [
    'Huella y Reconocimiento facial activados para Hassan Ait Boumlik y los barberos (avisos una sola vez).',
    'Nuevo botón «En línea / Cuenta» en cada ingreso: efectivo en caja por defecto; transferencias acreditan al barbero sin entrar en la caja física.',
    'Tarjeta resumen en tiempo real para Hassan con todos los pagos recibidos en su cuenta bancaria.',
  ],
  highlightsZh: [
    '已为 Hassan Ait Boumlik 和所有理发师启用指纹和面容 ID 快速解锁及安全设置（仅提示一次）。',
    '每笔收款流程新增“在线 / 银行账户”切换：默认现金入抽屉；在线付款计入理发师账目而不进入实体现金抽屉。',
    '为 Hassan 提供专属实时汇总卡片，追踪转入其银行账户的每笔付款。',
  ],
  highlightsPt: [
    'Desbloqueio rápido por Impressão Digital e Face ID ativado para Hassan Ait Boumlik e barbeiros (aviso único).',
    'Novo seletor «Online / Conta» em cada lançamento: dinheiro no caixa físico por padrão; pagamentos online creditam o barbeiro sem entrar no caixa.',
    'Cartão de resumo em tempo real dedicado a Hassan acompanhando cada pagamento enviado à sua conta bancária.',
  ],
  highlightsDe: [
    'Schnellentsperrung per Fingerabdruck & Face ID sowie Sicherheitseinstellungen für Hassan Ait Boumlik und alle Barbiere aktiviert (einmaliger Hinweis).',
    'Neuer Schalter „Online / Konto“ bei jeder Zahlungserfassung: Bargeld in der Kasse bleibt Standard; Online-Zahlungen werden dem Barbier gutgeschrieben, ohne die Kasse zu verändern.',
    'Eigene Echtzeit-Übersichtskarte für Hassan zur Verfolgung aller Eingänge auf seinem Bankkonto.',
  ],
  highlightsHi: [
    'हसन ऐत बुमलिक और सभी नाइयों के लिए फ़िंगरप्रिंट और फेस आईडी त्वरित अनलॉक व सुरक्षा सेटिंग्स सक्षम (केवल एक बार सूचना)।',
    'प्रत्येक भुगतान प्रविष्टि में नया "ऑनलाइन / बैंक खाता" टॉगल: डिफ़ॉल्ट रूप से नकद दराज में रहता है; ऑनलाइन भुगतान नाई के खाते में जुड़ता है और नकद दराज को बायपास करता है।',
    'हसन के बैंक खाते में आने वाले प्रत्येक भुगतान को लाइव ट्रैक करने वाला समर्पित सारांश कार्ड।',
  ],
} as BarberUpdateNoticeConfig;

const BARBER_BIOMETRIC_STORAGE_KEY = 'salon_boumlik_barber_biometrics_v1';
const BARBER_UPDATE_SEEN_STORAGE_KEY = 'salon_boumlik_barber_update_seen_v1';

type BiometricMap = Record<string, BarberBiometricRecord>;
type UpdateSeenMap = Record<string, string>;

const biometricListeners = new Set<(map: BiometricMap) => void>();

function readBiometricMap(): BiometricMap {
  try {
    const raw = safeStorageGet(BARBER_BIOMETRIC_STORAGE_KEY, 'local');
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as BiometricMap;
  } catch {
    return {};
  }
}

function writeBiometricMap(next: BiometricMap): void {
  try {
    safeStorageSet(BARBER_BIOMETRIC_STORAGE_KEY, JSON.stringify(next), 'local');
  } catch {
    // Ignore storage errors
  }
  biometricListeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // Ignore listener errors
    }
  });
}

function readUpdateSeenMap(): UpdateSeenMap {
  try {
    const raw = safeStorageGet(BARBER_UPDATE_SEEN_STORAGE_KEY, 'local');
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as UpdateSeenMap;
  } catch {
    return {};
  }
}

export function useBarberBiometrics(): BiometricMap {
  const [map, setMap] = useState<BiometricMap>(() => readBiometricMap());

  useEffect(() => {
    setMap(readBiometricMap());
    const listener = (next: BiometricMap) => setMap({ ...next });
    biometricListeners.add(listener);
    return () => {
      biometricListeners.delete(listener);
    };
  }, []);

  return map;
}

export function getBarberBiometricRecord(barberId?: string): BarberBiometricRecord | null {
  if (!barberId) return null;
  const map = readBiometricMap();
  return map[barberId] || null;
}

export function upsertBarberBiometricRecord(
  barberId: string,
  patch: Partial<BarberBiometricRecord>
): BarberBiometricRecord {
  const map = readBiometricMap();
  const prev = map[barberId];
  const nowIso = new Date().toISOString();
  const nextRecord: BarberBiometricRecord = {
    ...(prev || {}),
    ...patch,
    barberId,
    preferredMethod: patch.preferredMethod ?? prev?.preferredMethod ?? 'fingerprint',
    quickUnlockEnabled:
      patch.quickUnlockEnabled ?? prev?.quickUnlockEnabled ?? Boolean(patch.credentialIdB64 ?? prev?.credentialIdB64),
    setupPromptDismissed: patch.setupPromptDismissed ?? prev?.setupPromptDismissed ?? false,
    updatedAt: nowIso,
  };
  writeBiometricMap({ ...map, [barberId]: nextRecord });
  return nextRecord;
}

export function setBarberBiometricMethod(
  barberId: string,
  method: BiometricMethod
): BarberBiometricRecord {
  return upsertBarberBiometricRecord(barberId, {
    preferredMethod: method,
  });
}

export function setBarberQuickUnlockEnabled(
  barberId: string,
  enabled: boolean
): BarberBiometricRecord {
  return upsertBarberBiometricRecord(barberId, {
    quickUnlockEnabled: enabled,
  });
}

export function dismissBarberBiometricSetup(barberId: string): BarberBiometricRecord {
  return upsertBarberBiometricRecord(barberId, {
    setupPromptDismissed: true,
  });
}

export function clearBarberBiometricCredential(barberId: string): BarberBiometricRecord {
  const map = readBiometricMap();
  const prev = map[barberId];
  const nowIso = new Date().toISOString();
  const nextRecord: BarberBiometricRecord = {
    barberId,
    preferredMethod: prev?.preferredMethod || 'fingerprint',
    setupPromptDismissed: true,
    quickUnlockEnabled: false,
    updatedAt: nowIso,
  };
  writeBiometricMap({ ...map, [barberId]: nextRecord });
  return nextRecord;
}

export function shouldShowBarberFirstTimeBiometricSetup(barberId?: string): boolean {
  if (!barberId) return false;
  const rec = getBarberBiometricRecord(barberId);
  if (!rec) return true;
  if (rec.setupPromptDismissed) return false;
  if (rec.credentialIdB64) return false;
  return true;
}

export function hasSeenBarberUpdate(
  barberId?: string,
  updateId: string = BARBER_LATEST_UPDATE_NOTICE.id
): boolean {
  if (!barberId || !updateId) return true;
  const map = readUpdateSeenMap();
  return map[barberId] === updateId;
}

export function markBarberUpdateSeen(
  barberId: string,
  updateId: string = BARBER_LATEST_UPDATE_NOTICE.id
): void {
  if (!barberId || !updateId) return;
  const map = readUpdateSeenMap();
  if (map[barberId] === updateId) return;
  try {
    safeStorageSet(
      BARBER_UPDATE_SEEN_STORAGE_KEY,
      JSON.stringify({ ...map, [barberId]: updateId }),
      'local'
    );
  } catch {
    // Ignore storage errors
  }
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export interface WebAuthnSupportInfo {
  apiSupported: boolean;
  platformAvailable: boolean;
  isLikelyMobileFaceDevice: boolean;
}

export async function detectWebAuthnSupport(): Promise<WebAuthnSupportInfo> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    typeof window.PublicKeyCredential === 'undefined' ||
    !navigator.credentials ||
    typeof navigator.credentials.create !== 'function' ||
    typeof navigator.credentials.get !== 'function' ||
    typeof crypto === 'undefined' ||
    typeof crypto.getRandomValues !== 'function'
  ) {
    return {
      apiSupported: false,
      platformAvailable: false,
      isLikelyMobileFaceDevice: false,
    };
  }

  const ua = typeof navigator.userAgent === 'string' ? navigator.userAgent : '';
  const isLikelyMobileFaceDevice = /iPhone|iPad|iPod/i.test(ua);

  let platformAvailable = false;
  try {
    if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
      platformAvailable = await Promise.race<boolean>([
        window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1500)),
      ]);
    }
  } catch {
    platformAvailable = false;
  }

  return {
    apiSupported: true,
    platformAvailable,
    isLikelyMobileFaceDevice,
  };
}

export interface BiometricActionResult {
  ok: boolean;
  errorCode?: 'unsupported' | 'cancelled' | 'blocked_iframe' | 'failed' | 'no_credential';
  record?: BarberBiometricRecord;
}

export async function registerBarberBiometricCredential(params: {
  barberId: string;
  barberName: string;
  method: BiometricMethod;
}): Promise<BiometricActionResult> {
  const { barberId, barberName, method } = params;
  const support = await detectWebAuthnSupport();
  if (!support.apiSupported || !support.platformAvailable) {
    return { ok: false, errorCode: 'unsupported' };
  }

  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const userIdBytes = new TextEncoder().encode(`sb-barber:${barberId}`.slice(0, 64));

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'Salon Boumlik',
        },
        user: {
          id: userIdBytes,
          name: `${barberId}@salonboumlik.local`,
          displayName: barberName || barberId,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential || !credential.rawId) {
      return { ok: false, errorCode: 'cancelled' };
    }

    const credentialIdB64 = bytesToBase64Url(new Uint8Array(credential.rawId));
    const record = upsertBarberBiometricRecord(barberId, {
      preferredMethod: method,
      enrolledMethod: method,
      credentialIdB64,
      enrolledAt: new Date().toISOString(),
      setupPromptDismissed: true,
      quickUnlockEnabled: true,
    });

    return { ok: true, record };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('permissions policy') || msg.includes('not allowed in this document')) {
        return { ok: false, errorCode: 'blocked_iframe' };
      }
      return { ok: false, errorCode: 'cancelled' };
    }
    if (name === 'SecurityError') {
      return { ok: false, errorCode: 'blocked_iframe' };
    }
    if (name === 'NotSupportedError') {
      return { ok: false, errorCode: 'unsupported' };
    }
    return { ok: false, errorCode: 'failed' };
  }
}

export async function verifyBarberBiometricCredential(
  record: BarberBiometricRecord
): Promise<BiometricActionResult> {
  if (!record.credentialIdB64) {
    return { ok: false, errorCode: 'no_credential' };
  }

  const support = await detectWebAuthnSupport();
  if (!support.apiSupported || !support.platformAvailable) {
    return { ok: false, errorCode: 'unsupported' };
  }

  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const expectedChallengeB64 = bytesToBase64Url(challenge);
    const allowIdBytes = base64UrlToBytes(record.credentialIdB64);

    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            id: allowIdBytes.buffer.slice(
              allowIdBytes.byteOffset,
              allowIdBytes.byteOffset + allowIdBytes.byteLength
            ) as ArrayBuffer,
            type: 'public-key',
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion || !assertion.rawId) {
      return { ok: false, errorCode: 'cancelled' };
    }

    const gotIdB64 = bytesToBase64Url(new Uint8Array(assertion.rawId));
    if (gotIdB64 !== record.credentialIdB64) {
      return { ok: false, errorCode: 'failed' };
    }

    const response = assertion.response as AuthenticatorAssertionResponse | undefined;
    if (!response || !response.clientDataJSON || !response.authenticatorData) {
      return { ok: false, errorCode: 'failed' };
    }

    const clientDataRaw = new TextDecoder().decode(new Uint8Array(response.clientDataJSON));
    const clientData = JSON.parse(clientDataRaw) as {
      type?: string;
      challenge?: string;
      origin?: string;
    };

    if (
      clientData.type !== 'webauthn.get' ||
      clientData.challenge !== expectedChallengeB64 ||
      (typeof window !== 'undefined' && clientData.origin !== window.location.origin)
    ) {
      return { ok: false, errorCode: 'failed' };
    }

    const authData = new Uint8Array(response.authenticatorData);
    // Authenticator data: 32-byte rpIdHash + 1-byte flags (bit 0 = User Present, bit 2 = User Verified)
    if (authData.length < 37 || (authData[32] & 0x05) !== 0x05) {
      return { ok: false, errorCode: 'failed' };
    }

    return { ok: true, record };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('permissions policy') || msg.includes('not allowed in this document')) {
        return { ok: false, errorCode: 'blocked_iframe' };
      }
      return { ok: false, errorCode: 'cancelled' };
    }
    if (name === 'SecurityError') {
      return { ok: false, errorCode: 'blocked_iframe' };
    }
    if (name === 'NotSupportedError') {
      return { ok: false, errorCode: 'unsupported' };
    }
    return { ok: false, errorCode: 'failed' };
  }
}
