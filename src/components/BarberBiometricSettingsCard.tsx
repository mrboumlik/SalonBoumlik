import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Fingerprint,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { showToast } from '../utils/notifications';
import {
  BiometricActionResult,
  BiometricMethod,
  clearBarberBiometricCredential,
  detectWebAuthnSupport,
  registerBarberBiometricCredential,
  setBarberBiometricMethod,
  setBarberQuickUnlockEnabled,
  useBarberBiometrics,
  verifyBarberBiometricCredential,
  WebAuthnSupportInfo,
} from '../utils/barberBiometricStore';

interface BarberBiometricSettingsCardProps {
  barberId: string;
  barberName: string;
  onSuccess?: () => void;
}

export const BarberBiometricSettingsCard: React.FC<BarberBiometricSettingsCardProps> = ({
  barberId,
  barberName,
  onSuccess,
}) => {
  const { lang } = useLanguage();
  const biometricMap = useBarberBiometrics();
  const record = biometricMap[barberId];
  const activeMethod: BiometricMethod = record?.preferredMethod || 'fingerprint';
  const hasCredential = Boolean(record?.credentialIdB64);
  const quickEnabled = Boolean(hasCredential && record?.quickUnlockEnabled !== false);

  const [supportInfo, setSupportInfo] = useState<WebAuthnSupportInfo | null>(null);
  const [busyAction, setBusyAction] = useState<'enroll' | 'test' | null>(null);
  const [statusError, setStatusError] = useState<string>('');

  useEffect(() => {
    let active = true;
    detectWebAuthnSupport().then((info) => {
      if (active) setSupportInfo(info);
    });
    return () => {
      active = false;
    };
  }, []);

  const methodLabel = (method: BiometricMethod) =>
    method === 'face'
      ? pickLang(lang, {
          ar: 'التعرف على الوجه',
          fr: 'Reconnaissance faciale',
          amz: 'ⴰⴽⴰⵣ ⵏ ⵡⵓⴷⵎ',
          en: 'Face ID',
          es: 'Reconocimiento facial',
          zh: '人脸识别',
          pt: 'Reconhecimento facial',
          de: 'Gesichtserkennung',
          hi: 'चेहरा पहचान',
        })
      : pickLang(lang, {
          ar: 'البصمة',
          fr: 'Empreinte digitale',
          amz: 'ⵜⴰⴱⴰⵚⵎⵜ',
          en: 'Fingerprint',
          es: 'Huella digital',
          zh: '指纹识别',
          pt: 'Impressão digital',
          de: 'Fingerabdruck',
          hi: 'फ़िंगरप्रिंट',
        });

  const handleSelectMethod = (method: BiometricMethod) => {
    setStatusError('');
    setBarberBiometricMethod(barberId, method);
    showToast(
      pickLang(lang, {
        ar: `تم التبديل إلى ${methodLabel(method)} ✓`,
        fr: `Mode basculé vers ${methodLabel(method)} ✓`,
        amz: `ⵉⵜⵜⵓⵙⵏⴼⵍ ⵖⵔ ${methodLabel(method)} ✓`,
        en: `Switched to ${methodLabel(method)} ✓`,
        es: `Cambiado a ${methodLabel(method)} ✓`,
        zh: `已切换至 ${methodLabel(method)} ✓`,
        pt: `Alterado para ${methodLabel(method)} ✓`,
        de: `Gewechselt zu ${methodLabel(method)} ✓`,
        hi: `${methodLabel(method)} पर स्विच किया गया ✓`,
      }),
      '',
      'success'
    );
  };

  const describeBiometricError = (res: BiometricActionResult): string => {
    if (res.errorCode === 'blocked_iframe') {
      return pickLang(lang, {
        ar: 'المتصفح داخل إطار محجوب يمنع تشغيل البصمة/الوجه هنا. يمكنك الدخول فوراً برمز PIN أو فتح الرابط مباشرة.',
        fr: "L'iframe restreint bloque la biométrie ici. Utilisez votre code PIN instantané.",
        amz: 'ⵉⵜⵜⵓⴳⴷⵍ ⵓⵙⵎⵔⵙ ⵏ ⵜⴱⴰⵚⵎⵜ ⴳ ⵓⵙⴰⵜⴰⵍ ⴰⴷ. ⵙⵎⵔⵙ PIN ⵏⵏⴽ.',
        en: 'Embedded frame policy blocks biometrics here. Instant PIN sign-in works normally.',
        es: 'El marco restringido bloquea la biometría aquí. Tu PIN instantáneo sigue activo.',
        zh: '当前嵌入框架限制了生物识别功能。您仍可使用 PIN 码即时登录。',
        pt: 'O frame incorporado bloqueia a biometria aqui. O acesso por PIN funciona normalmente.',
        de: 'Der eingebettete Rahmen blockiert hier die Biometrie. Die PIN-Anmeldung funktioniert weiterhin.',
        hi: 'एम्बेडेड फ़्रेम नीति यहाँ बायोमेट्रिक्स को रोकती है। आपका PIN लॉगिन सामान्य रूप से काम करता है।',
      });
    }
    if (res.errorCode === 'unsupported') {
      return pickLang(lang, {
        ar: 'هذا الجهاز أو المتصفح لا يدعم البصمة أو التعرف على الوجه. الدخول الفوري برمز PIN يشتغل تلقائياً.',
        fr: "Cet appareil/navigateur ne supporte pas la biométrie. L'accès instantané par PIN reste actif.",
        amz: 'ⴰⵍⵍⴰⵍ ⴰⴷ ⵓⵔ ⵉⵜⵜⴰⵡⵙ ⵜⴰⴱⴰⵚⵎⵜ. ⴰⴽⵛⵓⵎ ⵙ PIN ⵉⵙⵡⵓⵔⵉ.',
        en: 'This device or browser does not support platform biometrics. Instant PIN unlock remains active.',
        es: 'Este dispositivo o navegador no soporta biometría. El PIN instantáneo sigue activo.',
        zh: '此设备或浏览器不支持系统生物识别，PIN 码快速解锁仍可正常使用。',
        pt: 'Este dispositivo ou navegador não suporta biometria. O desbloqueio por PIN continua ativo.',
        de: 'Dieses Gerät bzw. dieser Browser unterstützt keine Biometrie. PIN-Entsperrung bleibt aktiv.',
        hi: 'यह डिवाइस या ब्राउज़र बायोमेट्रिक्स का समर्थन नहीं करता। त्वरित PIN अनलॉक सक्रिय रहेगा।',
      });
    }
    if (res.errorCode === 'cancelled') {
      return pickLang(lang, {
        ar: 'تم إلغاء التحقق من طرفك قبل الإتمام.',
        fr: 'Vérification annulée avant confirmation.',
        amz: 'ⵉⵜⵜⵓⵙⵔⵓⵙ ⵓⵙⵏⵜⵎ.',
        en: 'Biometric prompt was cancelled before completion.',
        es: 'La verificación se canceló antes de completarse.',
        zh: '生物识别验证在完成前已取消。',
        pt: 'A verificação biométrica foi cancelada.',
        de: 'Biometrieprüfung wurde vor Abschluss abgebrochen.',
        hi: 'पूर्ण होने से पहले बायोमेट्रिक सत्यापन रद्द किया गया।',
      });
    }
    return pickLang(lang, {
      ar: 'تعذر إتمام التحقق على هذا الجهاز. حاول مجدداً أو استعمل رمز PIN.',
      fr: 'Impossible de vérifier sur cet appareil. Réessayez ou utilisez le PIN.',
      amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵙⵏⵜⵎ. ⴰⵔⵎ ⴷⴰⵖ ⵏⵖ ⵙⵎⵔⵙ PIN.',
      en: 'Could not complete biometric check on this device. Try again or use PIN.',
      es: 'No se pudo completar la verificación biométrica. Reintenta o usa tu PIN.',
      zh: '无法在此设备上完成验证。请重试或使用 PIN 码。',
      pt: 'Não foi possível concluir a verificação biométrica. Tente novamente ou use o PIN.',
      de: 'Biometrieprüfung auf diesem Gerät fehlgeschlagen. Erneut versuchen oder PIN nutzen.',
      hi: 'इस डिवाइस पर बायोमेट्रिक जांच पूरी नहीं हो सकी। पुनः प्रयास करें या PIN का उपयोग करें।',
    });
  };

  const handleEnrollDevice = async () => {
    setStatusError('');
    setBusyAction('enroll');
    try {
      const res = await registerBarberBiometricCredential({
        barberId,
        barberName,
        method: activeMethod,
      });
      if (!res.ok) {
        setStatusError(describeBiometricError(res));
        return;
      }
      showToast(
        pickLang(lang, {
          ar: `تم ربط ${methodLabel(activeMethod)} بهذا الجهاز بنجاح ✓`,
          fr: `${methodLabel(activeMethod)} activé sur cet appareil ✓`,
          amz: `ⵉⵜⵜⵓⵔⵥⵎ ${methodLabel(activeMethod)} ⴳ ⵡⴰⵍⵍⴰⵍ ⴰⴷ ✓`,
          en: `${methodLabel(activeMethod)} enabled on this device ✓`,
          es: `${methodLabel(activeMethod)} activado en este dispositivo ✓`,
          zh: `已在此设备上成功绑定 ${methodLabel(activeMethod)} ✓`,
          pt: `${methodLabel(activeMethod)} ativado neste dispositivo ✓`,
          de: `${methodLabel(activeMethod)} auf diesem Gerät aktiviert ✓`,
          hi: `इस डिवाइस पर ${methodLabel(activeMethod)} सक्षम हो गया ✓`,
        }),
        '',
        'success'
      );
      if (onSuccess) onSuccess();
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestVerify = async () => {
    if (!record?.credentialIdB64) return;
    setStatusError('');
    setBusyAction('test');
    try {
      const res = await verifyBarberBiometricCredential(record);
      if (!res.ok) {
        setStatusError(describeBiometricError(res));
        return;
      }
      showToast(
        pickLang(lang, {
          ar: `تم التحقق بنجاح عبر ${methodLabel(activeMethod)} ✓`,
          fr: `Vérification réussie via ${methodLabel(activeMethod)} ✓`,
          amz: `ⴰⵙⵏⵜⵎ ⵉⵎⵓⵔⵙ ⵙ ${methodLabel(activeMethod)} ✓`,
          en: `Verified successfully with ${methodLabel(activeMethod)} ✓`,
          es: `Verificado con éxito mediante ${methodLabel(activeMethod)} ✓`,
          zh: `已通过 ${methodLabel(activeMethod)} 成功验证 ✓`,
          pt: `Verificado com sucesso via ${methodLabel(activeMethod)} ✓`,
          de: `Erfolgreich per ${methodLabel(activeMethod)} verifiziert ✓`,
          hi: `${methodLabel(activeMethod)} के माध्यम से सफलतापूर्वक सत्यापित ✓`,
        }),
        '',
        'success'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleQuickUnlock = () => {
    if (!hasCredential) return;
    const next = !quickEnabled;
    setBarberQuickUnlockEnabled(barberId, next);
    showToast(
      next
        ? pickLang(lang, {
            ar: 'تم تفعيل الفتح السريع من شاشة الدخول ✓',
            fr: 'Déverrouillage rapide activé ✓',
            amz: 'ⴰⵕⵥⵥⵓⵎ ⴰⵔⵓⵔⴰⴷ ⵉⵜⵜⵓⵙⵎⵔ ✓',
            en: 'Quick biometric unlock enabled ✓',
            es: 'Desbloqueo rápido activado ✓',
            zh: '已启用锁屏快捷解锁 ✓',
            pt: 'Desbloqueio rápido ativado ✓',
            de: 'Schnellentsperrung aktiviert ✓',
            hi: 'त्वरित बायोमेट्रिक अनलॉक सक्षम ✓',
          })
        : pickLang(lang, {
            ar: 'تم إيقاف زر الفتح السريع (رمز PIN يبقى شغالاً)',
            fr: 'Déverrouillage rapide désactivé (PIN actif)',
            amz: 'ⴰⵕⵥⵥⵓⵎ ⴰⵔⵓⵔⴰⴷ ⵉⵜⵜⵓⵙⴱⴷⴷ',
            en: 'Quick unlock paused (PIN remains active)',
            es: 'Desbloqueo rápido pausado (PIN activo)',
            zh: '已暂停快捷解锁（PIN 码依然有效）',
            pt: 'Desbloqueio rápido pausado (PIN ativo)',
            de: 'Schnellentsperrung pausiert (PIN bleibt aktiv)',
            hi: 'त्वरित अनलॉक रोका गया (PIN सक्रिय रहेगा)',
          }),
      '',
      'success'
    );
  };

  const handleUnlinkDevice = () => {
    setStatusError('');
    clearBarberBiometricCredential(barberId);
    showToast(
      pickLang(lang, {
        ar: 'تم إلغاء ربط البصمة/الوجه من هذا الجهاز',
        fr: 'Biométrie dissociée de cet appareil',
        amz: 'ⵜⵜⵓⴽⴽⵙ ⵜⴱⴰⵚⵎⵜ ⵙⴳ ⵡⴰⵍⵍⴰⵍ ⴰⴷ',
        en: 'Biometric passkey removed from this device',
        es: 'Biometría desvinculada de este dispositivo',
        zh: '已从此设备移除生物识别密钥',
        pt: 'Biometria removida deste dispositivo',
        de: 'Biometrie von diesem Gerät entfernt',
        hi: 'इस डिवाइस से बायोमेट्रिक हटा दिया गया',
      }),
      '',
      'success'
    );
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-zinc-700 dark:text-zinc-300">
          {pickLang(lang, {
            ar: 'اختر طريقة الفتح المفضلة (اضغط للتبديل):',
            fr: 'Choisissez la méthode préférée (cliquez pour basculer) :',
            amz: 'ⵙⵜⵉ ⵜⴰⵖⴰⵔⴰⵙⵜ ⵏ ⵓⵕⵥⵥⵓⵎ (ⴰⴷⵔ ⵉ ⵓⵙⵏⴼⵍ):',
            en: 'Choose preferred unlock method (click to switch):',
            es: 'Elige tu método preferido (clic para cambiar):',
            zh: '选择首选解锁方式（点击切换）：',
            pt: 'Escolha o método preferido (clique para alternar):',
            de: 'Bevorzugte Entsperrmethode wählen (zum Wechseln klicken):',
            hi: 'पसंदीदा अनलॉक तरीका चुनें (बदलने के लिए क्लिक करें):',
          })}
        </span>
        {hasCredential && (
          <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] inline-flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            <span>
              {pickLang(lang, {
                ar: 'مربوط بهذا الجهاز',
                fr: 'Lié à cet appareil',
                amz: 'ⵉⵇⵇⵏ ⵙ ⵡⴰⵍⵍⴰⵍ',
                en: 'Linked to this device',
                es: 'Vinculado a este dispositivo',
                zh: '已绑定到此设备',
                pt: 'Associado a este dispositivo',
                de: 'Mit diesem Gerät verknüpft',
                hi: 'इस डिवाइस से लिंक किया गया',
              })}
            </span>
          </span>
        )}
      </div>

      {/* Explicit Clickable Switcher Between Fingerprint & Face ID */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => handleSelectMethod('fingerprint')}
          className={`p-3 rounded-xl border-2 text-start flex items-center gap-2.5 transition-all cursor-pointer ${
            activeMethod === 'fingerprint'
              ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500 text-amber-950 dark:text-amber-200 shadow-xs'
              : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-amber-300 dark:hover:border-amber-500/40'
          }`}
        >
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              activeMethod === 'fingerprint'
                ? 'bg-amber-600 text-white'
                : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <Fingerprint className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="font-black text-xs flex items-center gap-1">
              <span>
                {pickLang(lang, {
                  ar: 'البصمة',
                  fr: 'Empreinte',
                  amz: 'ⵜⴰⴱⴰⵚⵎⵜ',
                  en: 'Fingerprint',
                  es: 'Huella',
                  zh: '指纹',
                  pt: 'Impressão digital',
                  de: 'Fingerabdruck',
                  hi: 'फ़िंगरप्रिंट',
                })}
              </span>
              {activeMethod === 'fingerprint' && (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              )}
            </div>
            <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
              Touch ID / Finger
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSelectMethod('face')}
          className={`p-3 rounded-xl border-2 text-start flex items-center gap-2.5 transition-all cursor-pointer ${
            activeMethod === 'face'
              ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500 text-amber-950 dark:text-amber-200 shadow-xs'
              : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-amber-300 dark:hover:border-amber-500/40'
          }`}
        >
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              activeMethod === 'face'
                ? 'bg-amber-600 text-white'
                : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <ScanFace className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="font-black text-xs flex items-center gap-1">
              <span>
                {pickLang(lang, {
                  ar: 'التعرف على الوجه',
                  fr: 'Visage (Face ID)',
                  amz: 'ⴰⴽⴰⵣ ⵏ ⵡⵓⴷⵎ',
                  en: 'Face ID',
                  es: 'Reconocimiento facial',
                  zh: '面容识别',
                  pt: 'Face ID',
                  de: 'Face ID',
                  hi: 'फेस आईडी',
                })}
              </span>
              {activeMethod === 'face' && (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              )}
            </div>
            <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
              Face ID / Face
            </div>
          </div>
        </button>
      </div>

      {supportInfo && !supportInfo.platformAvailable && (
        <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
          {pickLang(lang, {
            ar: 'ملاحظة: متصفح هذا الجهاز لا يوفر قارئ بصمة/وجه (مثل ويندوز 7 أو Supermium)، لكن تفضيلك محفوظ، والدخول الفوري بمجرد كتابة رمز PIN يشتغل تلقائياً بدون ضغط إضافي.',
            fr: "Note : ce navigateur ne dispose pas de capteur biométrique matériel, mais votre choix est enregistré et l'accès instantané par PIN reste actif.",
            amz: 'ⵜⴰⵎⴰⵡⵜ: ⵉⵎⵙⵙⵉⴳⴳⵣ ⴰⴷ ⵓⵔ ⵖⵓⵔⵙ ⵜⴰⴱⴰⵚⵎⵜ, ⵎⴰⵛⴰ ⴰⴽⵛⵓⵎ ⵙ PIN ⵉⵙⵡⵓⵔⵉ.',
            en: 'Note: this browser does not expose hardware biometrics, so your mode preference is saved while instant PIN unlock works automatically.',
            es: 'Nota: este navegador no expone biometría física, pero tu preferencia está guardada y el acceso instantáneo por PIN funciona automáticamente.',
            zh: '注意：此浏览器不支持硬件生物识别，但您的偏好已保存，输入 PIN 码即可自动快速解锁。',
            pt: 'Nota: este navegador não possui biometria física, mas a sua preferência fica guardada e o PIN instantâneo funciona automaticamente.',
            de: 'Hinweis: Dieser Browser stellt keine Hardware-Biometrie bereit; Ihre Einstellung ist gespeichert und PIN-Sofortentsperrung funktioniert automatisch.',
            hi: 'नोट: यह ब्राउज़र हार्डवेयर बायोमेट्रिक्स प्रदान नहीं करता है, लेकिन आपकी पसंद सहेजी गई है और त्वरित PIN लॉगिन स्वचालित रूप से काम करता है।',
          })}
        </div>
      )}

      {statusError && (
        <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-[11px] font-semibold flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusError}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(!supportInfo || supportInfo.platformAvailable) && (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleEnrollDevice}
            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-zinc-900 dark:bg-amber-500 hover:bg-zinc-800 dark:hover:bg-amber-400 text-white dark:text-zinc-950 font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {busyAction === 'enroll' ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : activeMethod === 'face' ? (
              <ScanFace className="w-3.5 h-3.5" />
            ) : (
              <Fingerprint className="w-3.5 h-3.5" />
            )}
            <span>
              {hasCredential
                ? pickLang(lang, {
                    ar: `تحديث ربط (${methodLabel(activeMethod)})`,
                    fr: `Mettre à jour (${methodLabel(activeMethod)})`,
                    amz: `ⵙⵎⴰⵢⵏⵓ (${methodLabel(activeMethod)})`,
                    en: `Re-link (${methodLabel(activeMethod)})`,
                    es: `Actualizar (${methodLabel(activeMethod)})`,
                    zh: `更新绑定 (${methodLabel(activeMethod)})`,
                    pt: `Atualizar (${methodLabel(activeMethod)})`,
                    de: `Neu verknüpfen (${methodLabel(activeMethod)})`,
                    hi: `पुनः लिंक करें (${methodLabel(activeMethod)})`,
                  })
                : pickLang(lang, {
                    ar: `تفعيل وربط ${methodLabel(activeMethod)} بهذا الجهاز`,
                    fr: `Activer ${methodLabel(activeMethod)} sur cet appareil`,
                    amz: `ⵙⵎⵔ ${methodLabel(activeMethod)} ⴳ ⵡⴰⵍⵍⴰⵍ`,
                    en: `Enable ${methodLabel(activeMethod)} on this device`,
                    es: `Activar ${methodLabel(activeMethod)} en este dispositivo`,
                    zh: `在此设备上启用 ${methodLabel(activeMethod)}`,
                    pt: `Ativar ${methodLabel(activeMethod)} neste dispositivo`,
                    de: `${methodLabel(activeMethod)} auf diesem Gerät aktivieren`,
                    hi: `इस डिवाइस पर ${methodLabel(activeMethod)} सक्षम करें`,
                  })}
            </span>
          </button>
        )}

        {hasCredential && (
          <>
            <button
              type="button"
              onClick={handleToggleQuickUnlock}
              className={`min-h-[38px] px-3 py-2 rounded-xl border font-bold cursor-pointer transition-colors ${
                quickEnabled
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                  : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {quickEnabled
                ? pickLang(lang, {
                    ar: 'زر القفل السريع: مفعّل ✓',
                    fr: 'Déverrouillage rapide : Actif ✓',
                    amz: 'ⴰⵕⵥⵥⵓⵎ ⴰⵔⵓⵔⴰⴷ: ⵉⵙⵡⵓⵔⵉ ✓',
                    en: 'Lock-screen button: On ✓',
                    es: 'Botón rápido: Activo ✓',
                    zh: '锁屏快捷按钮：开启 ✓',
                    pt: 'Botão rápido: Ativo ✓',
                    de: 'Schnellzugriff-Taste: Ein ✓',
                    hi: 'लॉक-स्क्रीन बटन: चालू ✓',
                  })
                : pickLang(lang, {
                    ar: 'زر القفل السريع: موقوف',
                    fr: 'Déverrouillage rapide : Désactivé',
                    amz: 'ⴰⵕⵥⵥⵓⵎ ⴰⵔⵓⵔⴰⴷ: ⵉⴱⴷⴷ',
                    en: 'Lock-screen button: Off',
                    es: 'Botón rápido: Apagado',
                    zh: '锁屏快捷按钮：关闭',
                    pt: 'Botão rápido: Desativado',
                    de: 'Schnellzugriff-Taste: Aus',
                    hi: 'लॉक-स्क्रीन बटन: बंद',
                  })}
            </button>

            {supportInfo?.platformAvailable && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleTestVerify}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 border border-stone-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {busyAction === 'test' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                )}
                <span>
                  {pickLang(lang, {
                    ar: 'اختبار الفتح',
                    fr: 'Tester',
                    amz: 'ⴰⵔⵎ',
                    en: 'Test',
                    es: 'Probar',
                    zh: '测试验证',
                    pt: 'Testar',
                    de: 'Testen',
                    hi: 'जांचें',
                  })}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleUnlinkDevice}
              className="min-h-[38px] px-2.5 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold flex items-center gap-1 cursor-pointer"
              title={pickLang(lang, {
                ar: 'إزالة الربط من هذا الجهاز',
                fr: 'Dissocier de cet appareil',
                amz: 'ⴽⴽⵙ ⵙⴳ ⵡⴰⵍⵍⴰⵍ',
                en: 'Remove from this device',
                es: 'Eliminar de este dispositivo',
                zh: '从此设备移除绑定',
                pt: 'Remover deste dispositivo',
                de: 'Von diesem Gerät entfernen',
                hi: 'इस डिवाइस से हटाएं',
              })}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, {
                  ar: 'إزالة',
                  fr: 'Retirer',
                  amz: 'ⴽⴽⵙ',
                  en: 'Remove',
                  es: 'Quitar',
                  zh: '移除',
                  pt: 'Remover',
                  de: 'Entfernen',
                  hi: 'हटाएं',
                })}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
