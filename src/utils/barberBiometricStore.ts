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
  highlightsAr: string[];
  highlightsFr: string[];
  highlightsEn: string[];
  highlightsAmz: string[];
  highlightsEs: string[];
}

export const BARBER_LATEST_UPDATE_NOTICE: BarberUpdateNoticeConfig = {
  id: '2026-12-biometric-quick-unlock-v1',
  dateLabel: '2026-12-07',
  titleAr: 'تحديث جديد لحسابات الحلاقين (ميزاجور)',
  titleFr: 'Nouvelle mise à jour pour les barbiers',
  titleEn: 'New Update for Barbers',
  titleAmz: 'ⴰⵙⵎⴰⵢⵏⵓ ⴰⵎⴰⵢⵏⵓ ⵉ ⵉⵎⴽⵕⴰⴹⵏ',
  titleEs: 'Nueva actualización para barberos',
  highlightsAr: [
    'فتح الحساب فوراً بمجرد كتابة رمز PIN الصحيح دون حاجة للضغط على زر إضافي.',
    'إمكانية اختيار وتبديل طريقة القفل السريع بين البصمة والتعرف على الوجه من إعدادات الأمان.',
    'إشعارات التحديثات وإعداد البصمة الأولي تظهر لك مرة واحدة فقط ولا تتكرر في كل دخول.',
  ],
  highlightsFr: [
    'Ouverture immédiate du compte dès la saisie du code PIN correct, sans clic supplémentaire.',
    'Possibilité de basculer à tout moment entre Empreinte digitale et Reconnaissance faciale dans les paramètres de sécurité.',
    'La configuration initiale et les notes de mise à jour ne s’affichent qu’une seule fois.',
  ],
  highlightsAmz: [
    'ⴰⵕⵥⵥⵓⵎ ⵓⵙⵔⵉⴷ ⵏ ⵓⵎⵉⴹⴰⵏ ⵙ ⵓⵙⴽⵛⵎ ⵏ PIN ⴱⵍⴰ ⴰⵜⵜⵓⵢ ⵢⴰⴹⵏ.',
    'ⴰⵙⵏⴼⵍ ⵏ ⵓⵇⴼⵍ ⴳⵔ ⵓⴱⵔⵉⴷ ⵏ ⵜⴱⴰⵚⵎⵜ ⴷ ⵡⵓⴷⵎ ⵙⴳ ⵉⵙⵖⴰⵍⵏ ⵏ ⵜⵏⴼⵔⵓⵜ.',
    'ⵉⵙⵖⴰⵍⵏ ⵉⵎⴰⵢⵏⵓⵜⵏ ⵜⵜⵓⵙⴽⴰⵏⵏ ⵢⴰⵜ ⵜⵉⴽⵍⵜ ⴽⴰ.',
  ],
  highlightsEn: [
    'Instant unlock as soon as your correct PIN is entered—no extra confirmation tap needed.',
    'Switch on demand between Fingerprint and Face ID inside Lock & Security settings.',
    'Initial biometric setup and update notices appear only once instead of every login.',
  ],
  highlightsEs: [
    'Desbloqueo inmediato al ingresar tu PIN correcto, sin clics adicionales.',
    'Cambia en cualquier momento entre Huella y Reconocimiento facial desde Ajustes de seguridad.',
    'La configuración inicial y los avisos de actualización se muestran solo una vez.',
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
