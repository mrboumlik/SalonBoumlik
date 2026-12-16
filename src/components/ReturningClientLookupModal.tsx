import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  X,
  Phone,
  Ticket,
  Camera,
  Upload,
  UserCheck,
  AlertCircle,
  Loader2,
  QrCode,
  CheckCircle2,
  UserPlus,
  HelpCircle,
  MessageCircle,
  ChevronDown,
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { doc, getDoc } from 'firebase/firestore';
import { AppointmentBooking, CrmClientProfile, Language } from '../types';
import {
  fetchAllBookingsOnce,
  findVerifiedClientBookings,
  normalizeMoroccanPhoneDigits,
} from '../utils/bookingStore';
import { getCrmDocId } from '../utils/crmStore';
import { parseScannedQrResult, scanQrImageFile } from '../utils/clientQr';
import { computeClientPointsSummary, getVerifiedVisitsCount } from '../utils/loyaltyEngine';
import {
  getRememberedVerifiedPairs,
  rememberTrackedTicket,
} from '../utils/clientReminderWatcher';
import {
  formatSalonDisplayPhone,
  normalizeSalonWhatsappDigits,
  useSalonProfileSettings,
} from '../utils/salonSettingsStore';
import { db } from '../utils/firebase';
import { pickLang } from '../utils/i18n';
import { safeCompareDesc } from '../utils/safeCoerce';
import { ModalPortal } from './ModalPortal';

export interface RecognizedClientData {
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  preferredBarberId?: string;
  loyaltyPoints: number;
  verifiedVisits: number;
  isVip: boolean;
  isBanned: boolean;
  customDiscountMAD: number;
  pastBookings: AppointmentBooking[];
}

interface ReturningClientLookupModalProps {
  isOpen: boolean;
  lang: Language;
  liveBookings: AppointmentBooking[];
  crmClientsMap: Record<string, CrmClientProfile>;
  onClose: () => void;
  onRecognized: (profile: RecognizedClientData) => void;
  onSwitchToFirstTime: () => void;
}

export const ReturningClientLookupModal: React.FC<ReturningClientLookupModalProps> = ({
  isOpen,
  lang,
  liveBookings,
  crmClientsMap,
  onClose,
  onRecognized,
  onSwitchToFirstTime,
}) => {
  const salonSettings = useSalonProfileSettings();
  const liveSalonDisplayPhone = formatSalonDisplayPhone(salonSettings.salonPhone);
  const liveSalonWhatsappDigits = normalizeSalonWhatsappDigits(salonSettings.salonWhatsapp);
  const [phoneInput, setPhoneInput] = useState('');
  const [ticketInput, setTicketInput] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [showForgotTicketHelp, setShowForgotTicketHelp] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setIsCameraOpen(false);
      setCameraError(null);
      setLookupError(null);
      setShowForgotTicketHelp(false);
    }
  }, [isOpen]);

  // Camera QR Scanner using Html5Qrcode rear camera
  useEffect(() => {
    if (!isOpen || !isCameraOpen) return;

    let html5Qr: Html5Qrcode | null = null;
    let isStopped = false;

    const timer = setTimeout(async () => {
      try {
        const el = document.getElementById('returning-client-qr-reader');
        if (!el) return;

        html5Qr = new Html5Qrcode('returning-client-qr-reader');
        await html5Qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 }, aspectRatio: 1.0 },
          (decodedText) => {
            if (isStopped) return;
            isStopped = true;
            const parsed = parseScannedQrResult(decodedText);
            if (html5Qr && html5Qr.isScanning) {
              html5Qr.stop().then(() => html5Qr?.clear()).catch(console.error);
            }
            setIsCameraOpen(false);
            if (parsed.kind === 'checkin' && parsed.query && parsed.checkInToken) {
              setPhoneInput(parsed.checkInToken);
              setTicketInput(parsed.query);
              void handleVerifyClient({
                phone: parsed.checkInToken,
                ticketCode: parsed.query,
                checkInToken: parsed.checkInToken,
              });
            } else {
              const maybeDigits = normalizeMoroccanPhoneDigits(parsed.query || decodedText);
              if (maybeDigits.length >= 9) {
                setPhoneInput(parsed.query);
              } else if (parsed.query) {
                setTicketInput(parsed.query);
              }
              setLookupError(
                pickLang(lang, {
                  ar: 'تمت قراءة الرمز. لإتمام التحقق بأمان، أدخل رقم الهاتف مع رمز التذكرة (#SB-XXXX).',
                  fr: 'Code lu. Par sécurité, complétez avec votre téléphone + code ticket (#SB-XXXX).',
                  amz: 'ⵉⵜⵜⵓⵖⵔⴰ ⵓⵏⴳⴰⵍ. ⵙⵙⴽⵛⵎ ⵜⵉⵍⵉⴼⵓⵏ + #SB-XXXX.',
                  en: 'Code read. For security, enter both Phone + Ticket Code (#SB-XXXX).',
                  es: 'Código leído. Por seguridad, introduce Teléfono + Código (#SB-XXXX).',
                  zh: '二维码已读取。为保障安全，请同时输入手机号和预约码 (#SB-XXXX)。',
                  pt: 'Código lido. Por segurança, introduza Telefone + Código (#SB-XXXX).',
                  de: 'Code erkannt. Bitte geben Sie aus Sicherheitsgründen Telefon + Ticketcode (#SB-XXXX) ein.',
                  hi: 'कोड पढ़ा गया। सुरक्षा के लिए फ़ोन नंबर + टिकट कोड (#SB-XXXX) दोनों दर्ज करें।',
                })
              );
            }
          },
          () => {
            // ignore scanning frame noise
          }
        );
      } catch (err: any) {
        setCameraError(
          err?.message ||
            pickLang(lang, {
              ar: 'تعذر فتح الكاميرا. يمكنك رفع صورة رمز QR أو إدخال رقم الهاتف والتذكرة يدوياً.',
              fr: 'Impossible d’accéder à la caméra. Importez une image QR ou saisissez téléphone + ticket.',
              amz: 'ⵓⵔ ⵉⵏⵏⵓⵕⵥⵎ ⵓⴽⴰⵎⵉⵔⴰ. ⵙⵙⴽⵛⵎ ⵜⴰⵡⵍⴰⴼⵜ QR ⵏⵖ ⵓⵟⵟⵓⵏ + #SB-XXXX.',
              en: 'Unable to access camera. Upload a QR image or type phone + ticket code.',
              es: 'No se pudo abrir la cámara. Sube un QR o ingresa teléfono + ticket.',
              zh: '无法打开摄像头。请上传二维码图片或手动输入手机号和预约码。',
              pt: 'Não foi possível abrir a câmara. Carregue uma imagem QR ou escreva telefone + bilhete.',
              de: 'Kamerazugriff fehlgeschlagen. Laden Sie ein QR-Bild hoch oder geben Sie Telefon + Ticket ein.',
              hi: 'कैमरा नहीं खुल सका। QR इमेज अपलोड करें या फ़ोन + टिकट कोड टाइप करें।',
            })
        );
      }
    }, 220);

    return () => {
      isStopped = true;
      clearTimeout(timer);
      if (html5Qr && html5Qr.isScanning) {
        html5Qr.stop().then(() => html5Qr?.clear()).catch(console.error);
      }
    };
  }, [isOpen, isCameraOpen]);

  const handleVerifyClient = async (overrideProof?: {
    phone?: string;
    ticketCode?: string;
    checkInToken?: string;
  }) => {
    const rawPhone = (overrideProof?.phone ?? phoneInput).trim();
    const rawTicket = (overrideProof?.ticketCode ?? ticketInput).trim();

    const cleanPhoneDigits = normalizeMoroccanPhoneDigits(rawPhone);
    const hasPairedInput = cleanPhoneDigits.length >= 9 && rawTicket.replace(/[#\s-]/g, '').length >= 4;

    if (!hasPairedInput && !overrideProof?.checkInToken) {
      setLookupError(
        pickLang(lang, {
          ar: 'حمايةً لخصوصيتك: أدخل رقم هاتفك (06...) مع رمز التذكرة (#SB-1234) أو امسح رمز QR للتذكرة.',
          fr: 'Par sécurité : saisissez téléphone (06...) + code ticket (#SB-1234), ou scannez le QR.',
          amz: 'ⵙⵙⴽⵛⵎ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ + #SB-1234 ⵏⵖ QR.',
          en: 'For privacy: enter both Phone (06...) + Ticket Code (#SB-1234), or scan your ticket QR.',
          es: 'Por seguridad: ingresa Teléfono (06...) + Código Ticket (#SB-1234) o escanea el QR.',
          zh: '为保护隐私：请输入手机号 (06...) 和预约码 (#SB-1234)，或扫描预约二维码。',
          pt: 'Por privacidade: introduza Telefone (06...) + Código (#SB-1234), ou leia o QR.',
          de: 'Aus Datenschutzgründen: Telefon (06...) + Ticketcode (#SB-1234) eingeben oder QR scannen.',
          hi: 'गोपनीयता के लिए: फ़ोन (06...) + टिकट कोड (#SB-1234) दोनों दर्ज करें या QR स्कैन करें।',
        })
      );
      return;
    }

    setIsSearching(true);
    setLookupError(null);

    try {
      let sourceBookings = liveBookings;
      try {
        const fresh = await fetchAllBookingsOnce();
        if (fresh && fresh.length > 0) {
          sourceBookings = fresh;
        }
      } catch {
        // Fallback smoothly to subscribed snapshot cache
      }

      const matchedBookings = findVerifiedClientBookings(
        {
          phone: rawPhone,
          ticketCode: rawTicket,
          checkInToken: overrideProof?.checkInToken || rawPhone,
        },
        sourceBookings
      );
      const firstMatch = matchedBookings[0];

      // Only fetch CRM profile if ownership was proved by verified Phone + Ticket / Check-In QR match
      if (!firstMatch) {
        setLookupError(
          pickLang(lang, {
            ar: 'رقم الهاتف أو رمز التذكرة غير متطابق. تأكد من إدخال التذكرة الصحيحة أو مسح رمز QR.',
            fr: 'Téléphone ou numéro de ticket non concordant. Vérifiez la saisie ou scannez le QR.',
            amz: 'ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ ⵏⵖ #SB-XXXX ⵓⵔ ⵎⵙⴰⵙⴰⵏ.',
            en: 'Phone number and Ticket Code did not match. Double-check both or scan your ticket QR.',
            es: 'El teléfono y el ticket no coinciden. Verifica ambos o escanea tu código QR.',
            zh: '手机号与预约码不匹配，请核对后重试或扫描您的二维码。',
            pt: 'O telefone e o código do bilhete não coincidem. Verifique ambos ou leia o QR.',
            de: 'Telefonnummer und Ticketcode stimmen nicht überein. Bitte prüfen oder QR scannen.',
            hi: 'फ़ोन नंबर और टिकट कोड मेल नहीं खाते। कृपया जांचें या QR स्कैन करें।',
          })
        );
        return;
      }

      const resolvedPhone = firstMatch?.clientPhone || rawPhone;
      const cleanDigits = normalizeMoroccanPhoneDigits(resolvedPhone);
      const candidateCid = getCrmDocId(resolvedPhone);

      let crmProfile: CrmClientProfile | undefined =
        crmClientsMap[candidateCid] ||
        Object.values(crmClientsMap).find((c) => {
          return cleanDigits.length >= 9 && c.normalizedPhone === cleanDigits;
        });

      if (!crmProfile && candidateCid && /^c_[a-zA-Z0-9_-]+$/.test(candidateCid)) {
        try {
          const crmSnap = await getDoc(doc(db, 'crm_clients', candidateCid));
          if (crmSnap.exists()) {
            crmProfile = { ...(crmSnap.data() as CrmClientProfile), id: crmSnap.id };
          }
        } catch {
          // ignore if direct read misses
        }
      }

      if (!firstMatch && !crmProfile) {
        setLookupError(
          pickLang(lang, {
            ar: 'لم نجد سجلاً مطابقاً في قاعدة البيانات. يمكنك المتابعة كحجز جديد.',
            fr: 'Aucun profil trouvé. Vous pouvez continuer en tant que nouveau client.',
            amz: 'ⵓⵔ ⵏⵓⴼⵉ ⴰⵎⵉⴹⴰⵏ. ⴽⵎⵎⵍ ⴰⵎ ⴰⵎⵙⴰⵖ ⴰⵎⴰⵢⵏⵓ.',
            en: 'No matching client record found. You can proceed as First Time.',
            es: 'No se encontró registro. Puedes continuar como nuevo cliente.',
            zh: '未找到匹配记录，您可以作为新顾客继续预约。',
            pt: 'Nenhum registo encontrado. Pode continuar como nova reserva.',
            de: 'Kein passender Eintrag gefunden. Sie können als Neukunde fortfahren.',
            hi: 'कोई मिलान रिकॉर्ड नहीं मिला। आप नए ग्राहक के रूप में जारी रख सकते हैं।',
          })
        );
        return;
      }

      const historyForClient =
        cleanDigits.length >= 9
          ? sourceBookings
              .filter((b) => normalizeMoroccanPhoneDigits(b.clientPhone) === cleanDigits)
              .sort((a, b) => safeCompareDesc(a.createdAt, b.createdAt))
          : matchedBookings;

      const resolvedName =
        crmProfile?.clientName ||
        firstMatch?.clientName ||
        pickLang(lang, { ar: 'زبون كريم', fr: 'Client', amz: 'ⴰⵎⵙⴰⵖ', en: 'Client', es: 'Cliente', zh: '尊贵顾客', pt: 'Cliente', de: 'Kunde', hi: 'ग्राहक' });
      const resolvedEmail = historyForClient.find((b) => b.clientEmail)?.clientEmail;
      const preferredBarberId = historyForClient.find(
        (b) => !['cancelled', 'rejected'].includes(b.status)
      )?.barberId;

      const verifiedVisits = getVerifiedVisitsCount(historyForClient, crmProfile);
      const pointsSummary = computeClientPointsSummary(verifiedVisits, crmProfile, historyForClient);

      if (firstMatch?.ticketNumber) {
        rememberTrackedTicket(firstMatch.ticketNumber, resolvedPhone, resolvedName);
      }

      onRecognized({
        clientName: resolvedName,
        clientPhone: resolvedPhone,
        clientEmail: resolvedEmail,
        preferredBarberId,
        loyaltyPoints: pointsSummary.pointsBalance,
        verifiedVisits,
        isVip: Boolean(crmProfile?.isVip),
        isBanned: Boolean(crmProfile?.isBanned),
        customDiscountMAD: crmProfile?.customDiscountMAD ?? 0,
        pastBookings: historyForClient,
      });
      onClose();
    } finally {
      setIsSearching(false);
    }
  };

  const handleQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLookupError(null);
    setCameraError(null);
    try {
      const decodedText = await scanQrImageFile(file, 'returning-qr-file-temp');
      const parsed = parseScannedQrResult(decodedText);
      if (parsed.kind === 'checkin' && parsed.query && parsed.checkInToken) {
        setPhoneInput(parsed.checkInToken);
        setTicketInput(parsed.query);
        await handleVerifyClient({
          phone: parsed.checkInToken,
          ticketCode: parsed.query,
          checkInToken: parsed.checkInToken,
        });
      } else {
        const maybeDigits = normalizeMoroccanPhoneDigits(parsed.query || decodedText);
        if (maybeDigits.length >= 9) {
          setPhoneInput(parsed.query);
        } else if (parsed.query) {
          setTicketInput(parsed.query);
        }
        setLookupError(
          pickLang(lang, {
            ar: 'تمت قراءة الصورة. أكمل بإدخال رقم الهاتف مع رمز التذكرة (#SB-XXXX).',
            fr: 'Image lue. Complétez téléphone + code ticket (#SB-XXXX).',
            amz: 'ⵜⵜⵓⵖⵔⴰ ⵜⵡⵍⴰⴼⵜ. ⵙⵙⴽⵛⵎ ⵜⵉⵍⵉⴼⵓⵏ + #SB-XXXX.',
            en: 'Image decoded. Enter both Phone + Ticket Code (#SB-XXXX).',
            es: 'Imagen leída. Completa Teléfono + Ticket (#SB-XXXX).',
            zh: '图片识别成功。请输入手机号与预约码 (#SB-XXXX)。',
            pt: 'Imagem lida. Introduza Telefone + Código (#SB-XXXX).',
            de: 'Bild erkannt. Bitte Telefon + Ticketcode (#SB-XXXX) eingeben.',
            hi: 'इमेज डिकोड हो गई। फ़ोन + टिकट कोड (#SB-XXXX) दर्ज करें।',
          })
        );
      }
    } catch {
      setLookupError(
        pickLang(lang, {
          ar: 'تعذر قراءة رمز QR من الصورة المرفوعة. جرب صورة أوضح أو أدخل رقم هاتفك والتذكرة.',
          fr: 'Impossible de lire le QR code sur cette image. Essayez une image plus nette.',
          amz: 'ⵓⵔ ⵉⵜⵜⵓⵖⵔⴰ ⵓⴽⵓⴷ QR ⴳ ⵜⵡⵍⴰⴼⵜ ⴰⴷ.',
          en: 'Could not decode QR code from this image.',
          es: 'No se pudo leer el código QR de la imagen.',
          zh: '无法识别该图片中的二维码，请上传更清晰的图片。',
          pt: 'Não foi possível ler o código QR desta imagem.',
          de: 'QR-Code konnte aus diesem Bild nicht gelesen werden.',
          hi: 'इस छवि से QR कोड पढ़ा नहीं जा सका।',
        })
      );
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  const handleOpenCamera = async () => {
    setCameraError(null);
    setIsCameraOpen((prev) => !prev);
  };

  return (
    <ModalPortal>
      <MotionConfig reducedMotion="user">
        <AnimatePresence>
          {isOpen && (
            <motion.div
              key="returning-lookup-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-2 sm:p-4 sb-modal-backdrop"
              onClick={onClose}
            >
              <motion.div
                key="returning-lookup-dialog"
                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.98 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg max-h-[88vh] overflow-y-auto overscroll-contain bg-white dark:bg-[#11141D] border border-stone-200 dark:border-zinc-800 rounded-3xl shadow-2xl"
              >
              <div className="p-4 sm:p-5 space-y-3.5">
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/12 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-black text-zinc-900 dark:text-white leading-tight">
                        {pickLang(lang, {
                          ar: 'أنا زبون دائم • التعرف السريع',
                          fr: 'Client Fidèle • Reconnaissance Rapide',
                          amz: 'ⴰⵎⵙⴰⵖ ⴰⵇⴱⵓⵔ • ⴰⵙⵏⵓⴱⴳ ⴰⵣⵔⴰⴱ',
                          en: 'Returning Client Lookup',
                          es: 'Cliente Habitual • Acceso Rápido',
                          zh: '老顾客快速识别',
                          pt: 'Cliente Habitual • Acesso Rápido',
                          de: 'Stammkunden-Schnellsuche',
                          hi: 'पुराने ग्राहक • त्वरित पहचान',
                        })}
                      </h3>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                        {pickLang(lang, {
                          ar: 'استرجع بياناتك ونقاط الولاء تلقائياً',
                          fr: 'Retrouvez vos infos et points en 1 seconde',
                          amz: 'ⵔⴰⵔⴷ ⵉⵙⵎ ⵏⵏⴽ ⴷ ⵜⵏⵇⵇⵉⴹⵉⵏ ⵏⵏⴽ',
                          en: 'Auto-fill your details & loyalty points',
                          es: 'Recupera tus datos y puntos de fidelidad',
                          zh: '1 秒自动找回您的资料与积分余额',
                          pt: 'Recupere os seus dados e pontos em 1 segundo',
                          de: 'Daten & Treuepunkte sofort automatisch laden',
                          hi: 'अपना विवरण और लॉयल्टी पॉइंट्स तुरंत भरें',
                        })}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className="min-w-[40px] min-h-[40px] rounded-xl text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Close lookup modal"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

          {/* Lookup Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleVerifyClient();
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-300 mb-1">
                  {pickLang(lang, {
                    ar: 'رقم الهاتف *',
                    fr: 'Téléphone *',
                    amz: 'ⵜⵉⵍⵉⴼⵓⵏ *',
                    en: 'Phone Number *',
                    es: 'Teléfono *',
                    zh: '手机号 *',
                    pt: 'Telemóvel *',
                    de: 'Telefonnummer *',
                    hi: 'फ़ोन नंबर *',
                  })}
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    dir="ltr"
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      if (lookupError) setLookupError(null);
                    }}
                    placeholder="06 35 39 25 03"
                    autoFocus
                    className="w-full min-h-[44px] bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl ps-9 pe-3 py-2 text-xs sm:text-sm font-mono text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-amber-500 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-300 mb-1">
                  {pickLang(lang, {
                    ar: 'رمز التذكرة * (#SB-1234)',
                    fr: 'Code Ticket * (#SB-1234)',
                    amz: 'ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⴽⵉ * (#SB-1234)',
                    en: 'Ticket Code * (#SB-1234)',
                    es: 'Código Ticket * (#SB-1234)',
                    zh: '预约码 * (#SB-1234)',
                    pt: 'Código Bilhete * (#SB-1234)',
                    de: 'Ticketcode * (#SB-1234)',
                    hi: 'टिकट कोड * (#SB-1234)',
                  })}
                </label>
                <div className="relative">
                  <Ticket className="w-3.5 h-3.5 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    dir="ltr"
                    value={ticketInput}
                    onChange={(e) => {
                      setTicketInput(e.target.value);
                      if (lookupError) setLookupError(null);
                    }}
                    placeholder="#SB-1234"
                    className="w-full min-h-[44px] bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl ps-9 pe-3 py-2 text-xs sm:text-sm font-mono text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-amber-500 transition-colors"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSearching}
              className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 transition-all cursor-pointer"
            >
              {isSearching ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {pickLang(lang, {
                      ar: 'جاري التحقق من قاعدة البيانات...',
                      fr: 'Vérification en cours...',
                      amz: 'ⴰⵙⵉⵜⴳ...',
                      en: 'Verifying...',
                      es: 'Verificando...',
                      zh: '正在验证...',
                      pt: 'A verificar...',
                      de: 'Wird überprüft...',
                      hi: 'सत्यापन हो रहा है...',
                    })}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {pickLang(lang, {
                      ar: 'تحقق واسترجاع حسابي الآن',
                      fr: 'Vérifier et Pré-remplir mes Coordonnées',
                      amz: 'ⵙⵙⵏⵜⵎ ⴷ ⵔⴰⵔⴷ ⴰⵎⵉⴹⴰⵏ ⵉⵏⵓ',
                      en: 'Verify & Auto-Fill My Details',
                      es: 'Verificar y Rellenar Mis Datos',
                      zh: '立即验证并自动填充资料',
                      pt: 'Verificar e Preencher Dados',
                      de: 'Prüfen & Daten automatisch ausfüllen',
                      hi: 'सत्यापित करें और विवरण भरें',
                    })}
                  </span>
                </>
              )}
            </button>

          </form>

          {/* Collapsible Forgot Ticket Code Helper (Hide Until Tapped) */}
          <div className="rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50/80 dark:bg-zinc-900/60 overflow-hidden">
            <button
              type="button"
              aria-expanded={showForgotTicketHelp}
              onClick={() => setShowForgotTicketHelp((prev) => !prev)}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:bg-stone-100/80 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {pickLang(lang, {
                    ar: 'نسيت رمز التذكرة (#SB-XXXX)؟',
                    fr: 'Code ticket (#SB-XXXX) oublié ?',
                    amz: 'ⵜⵜⵓⴷ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⴽⵉ (#SB-XXXX)?',
                    en: 'Forgot your ticket code (#SB-XXXX)?',
                    es: '¿Olvidaste tu código de ticket (#SB-XXXX)?',
                    zh: '忘记预约码 (#SB-XXXX)？',
                    pt: 'Esqueceu o código (#SB-XXXX)?',
                    de: 'Ticketcode (#SB-XXXX) vergessen?',
                    hi: 'टिकट कोड (#SB-XXXX) भूल गए?',
                  })}
                </span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                  showForgotTicketHelp ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showForgotTicketHelp && (() => {
              const enteredPhoneNorm = normalizeMoroccanPhoneDigits(phoneInput);
              const matchingLocalPairs =
                enteredPhoneNorm.length >= 8
                  ? getRememberedVerifiedPairs().filter((p) => p.phone === enteredPhoneNorm)
                  : [];
              const waRecoveryText = pickLang(lang, {
                ar: `السلام عليكم صالون بومليك، نسيت رمز التذكرة (#SB-XXXX) الخاص بهاتفي: ${phoneInput.trim() || '...'}`,
                fr: `Bonjour Salon Boumlik, j'ai oublié mon code ticket (#SB-XXXX) pour le numéro : ${phoneInput.trim() || '...'}`,
                amz: `ⴰⵣⵓⵍ Salon Boumlik, ⵜⵜⵓⵖ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⴽⵉ (#SB-XXXX) ⵉ ⵜⵉⵍⵉⴼⵓⵏ : ${phoneInput.trim() || '...'}`,
                en: `Hello Salon Boumlik, I forgot my ticket code (#SB-XXXX) for phone: ${phoneInput.trim() || '...'}`,
                es: `Hola Salon Boumlik, olvidé mi código de ticket (#SB-XXXX) para el teléfono: ${phoneInput.trim() || '...'}`,
                zh: `您好 Salon Boumlik，我忘记了手机号 ${phoneInput.trim() || '...'} 对应的预约码 (#SB-XXXX)。`,
                pt: `Olá Salon Boumlik, esqueci o meu código de bilhete (#SB-XXXX) para o número: ${phoneInput.trim() || '...'}`,
                de: `Hallo Salon Boumlik, ich habe meinen Ticketcode (#SB-XXXX) für die Nummer ${phoneInput.trim() || '...'} vergessen.`,
                hi: `नमस्ते Salon Boumlik, मैं फ़ोन ${phoneInput.trim() || '...'} के लिए अपना टिकट कोड (#SB-XXXX) भूल गया हूँ।`,
              });

              return (
                <div className="px-3 pb-3 pt-1.5 border-t border-stone-200/80 dark:border-zinc-800 space-y-2 text-[11px] text-stone-700 dark:text-zinc-300">
                  <p className="leading-relaxed">
                    {pickLang(lang, {
                      ar: `راجع آخر رسالة واتساب لك مع صالون بومليك (${liveSalonDisplayPhone}) — ستجد رمز التذكرة (#SB-XXXX) مكتوباً فيها. يمكنك أيضاً مسح أو رفع صورة QR بالأسفل.`,
                      fr: `Consultez votre dernier message WhatsApp avec Salon Boumlik (${liveSalonDisplayPhone}) — votre code (#SB-XXXX) s’y trouve. Vous pouvez aussi scanner le QR ci-dessous.`,
                      amz: `ⵥⵕ ⵜⴰⴱⵔⴰⵜ ⵜⴰⵎⴳⴳⴰⵔⵓⵜ ⴳ WhatsApp ⴷ Salon Boumlik (${liveSalonDisplayPhone}) — ⴰⴷ ⵜⴰⴼⴷ #SB-XXXX.`,
                      en: `Check your last WhatsApp message with Salon Boumlik (${liveSalonDisplayPhone}) — your #SB-XXXX code is saved there. You can also scan your ticket QR below.`,
                      es: `Revisa tu último mensaje de WhatsApp con Salon Boumlik (${liveSalonDisplayPhone}) — ahí está tu código #SB-XXXX.`,
                      zh: `请查看您与 Salon Boumlik (${liveSalonDisplayPhone}) 的最后一条 WhatsApp 消息，其中保存有您的 #SB-XXXX 预约码；您也可以在下方扫码。`,
                      pt: `Veja a sua última mensagem WhatsApp com Salon Boumlik (${liveSalonDisplayPhone}) — o código #SB-XXXX está lá. Também pode ler o QR abaixo.`,
                      de: `Prüfen Sie Ihre letzte WhatsApp-Nachricht mit Salon Boumlik (${liveSalonDisplayPhone}) — dort steht Ihr #SB-XXXX Code. Oder QR unten scannen.`,
                      hi: `Salon Boumlik (${liveSalonDisplayPhone}) के साथ अपना पिछला WhatsApp संदेश देखें — आपका #SB-XXXX कोड वहीं है। आप नीचे QR भी स्कैन कर सकते हैं।`,
                    })}
                  </p>

                  {matchingLocalPairs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {matchingLocalPairs.slice(-2).reverse().map((pair) => (
                        <button
                          key={`${pair.phone}-${pair.ticket}`}
                          type="button"
                          onClick={() => {
                            const formattedTicket = `#${pair.ticket}`;
                            setTicketInput(formattedTicket);
                            void handleVerifyClient({
                              phone: phoneInput || pair.phone,
                              ticketCode: formattedTicket,
                            });
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-black text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Ticket className="w-3 h-3" />
                          <span>
                            {pickLang(lang, {
                              ar: `استرجاع من هذا الجهاز: #${pair.ticket}`,
                              fr: `Restaurer sur cet appareil : #${pair.ticket}`,
                              amz: `ⵔⴰⵔⴷ : #${pair.ticket}`,
                              en: `Restore from this device: #${pair.ticket}`,
                              es: `Restaurar de este dispositivo: #${pair.ticket}`,
                              zh: `从本设备恢复：#${pair.ticket}`,
                              pt: `Restaurar deste dispositivo: #${pair.ticket}`,
                              de: `Von diesem Gerät laden: #${pair.ticket}`,
                              hi: `इस डिवाइस से पुनर्स्थापित करें: #${pair.ticket}`,
                            })}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  <a
                    href={`https://wa.me/${liveSalonWhatsappDigits}?text=${encodeURIComponent(waRecoveryText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>
                      {pickLang(lang, {
                        ar: 'طلب رمز التذكرة عبر واتساب الصالون',
                        fr: 'Demander mon code via WhatsApp',
                        amz: 'ⵙⵙⵓⵜⵔ ⵓⵟⵟⵓⵏ ⴳ WhatsApp',
                        en: 'Ask Salon via WhatsApp',
                        es: 'Pedir código por WhatsApp',
                        zh: '通过 WhatsApp 向门店询问预约码',
                        pt: 'Pedir código via WhatsApp',
                        de: 'Code per WhatsApp erfragen',
                        hi: 'WhatsApp पर सैलून से पूछें',
                      })}
                    </span>
                  </a>
                </div>
              );
            })()}
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3 text-[11px] text-zinc-400 font-semibold">
            <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
            <span>
              {pickLang(lang, {
                ar: 'أو عبر مسح رمز QR التذكرة / البطاقة',
                fr: 'Ou via QR Code',
                amz: 'ⵏⵖ ⵙ QR Code',
                en: 'Or via QR Code',
                es: 'O mediante código QR',
                zh: '或通过扫描二维码',
                pt: 'Ou via QR Code',
                de: 'Oder per QR-Code',
                hi: 'या QR कोड के माध्यम से',
              })}
            </span>
            <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
          </div>

          {/* QR Camera Scan & Image Upload Options */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleOpenCamera}
              className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                isCameraOpen
                  ? 'bg-amber-500 text-black border-amber-400'
                  : 'bg-stone-50 dark:bg-zinc-900 hover:bg-stone-100 dark:hover:bg-zinc-800 border-stone-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-amber-500/50'
              }`}
            >
              <Camera className={`w-4 h-4 ${isCameraOpen ? 'text-black' : 'text-amber-600 dark:text-amber-400'}`} />
              <span>
                {isCameraOpen
                  ? pickLang(lang, {
                      ar: 'إغلاق الكاميرا',
                      fr: 'Fermer Caméra',
                      amz: 'ⵇⵇⵏ ⵜⴰⴽⴰⵎⵉⵔⴰⵜ',
                      en: 'Close Camera',
                      es: 'Cerrar Cámara',
                      zh: '关闭摄像头',
                      pt: 'Fechar Câmara',
                      de: 'Kamera schließen',
                      hi: 'कैमरा बंद करें',
                    })
                  : pickLang(lang, {
                      ar: 'مسح بالكاميرا',
                      fr: 'Scanner Caméra',
                      amz: 'ⵙⴽⴰⵏ ⵙ ⵜⴽⴰⵎⵉⵔⴰⵜ',
                      en: 'Scan Camera',
                      es: 'Escanear Cámara',
                      zh: '摄像头扫码',
                      pt: 'Ler com Câmara',
                      de: 'Mit Kamera scannen',
                      hi: 'कैमरे से स्कैन करें',
                    })}
              </span>
            </button>

            <label className="min-h-[44px] py-2 px-3 rounded-xl bg-stone-50 dark:bg-zinc-900 hover:bg-stone-100 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-800 hover:border-amber-500/50 text-zinc-800 dark:text-zinc-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer">
              <Upload className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>
                {pickLang(lang, {
                  ar: 'رفع صورة QR',
                  fr: 'Importer Image QR',
                  amz: 'ⵙⵙⴽⵛⵎ ⵜⴰⵡⵍⴰⴼⵜ QR',
                  en: 'Upload QR Image',
                  es: 'Subir Imagen QR',
                  zh: '上传二维码图片',
                  pt: 'Carregar Imagem QR',
                  de: 'QR-Bild hochladen',
                  hi: 'QR छवि अपलोड करें',
                })}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleQrImageUpload}
                className="hidden"
              />
            </label>
          </div>

          {/* Active Camera Scanner Container */}
          <AnimatePresence>
            {isCameraOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="p-2.5 rounded-2xl bg-black border border-zinc-800 space-y-2 text-center">
                  <div className="text-[11px] text-zinc-300 flex items-center justify-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {pickLang(lang, {
                        ar: 'وجّه الكاميرا نحو رمز QR التذكرة أو بطاقة الولاء',
                        fr: 'Placez le QR code face à la caméra',
                        amz: 'ⵙⵏⵎⴰⵍⴰ ⵜⴰⴽⴰⵎⵉⵔⴰⵜ ⵉ QR Code',
                        en: 'Point camera at ticket or loyalty QR code',
                        es: 'Apunta la cámara al código QR',
                        zh: '请将摄像头对准预约凭据或会员卡二维码',
                        pt: 'Aponte a câmara para o código QR do bilhete',
                        de: 'Kamera auf Ticket- oder Treue-QR richten',
                        hi: 'टिकट या लॉयल्टी QR कोड की ओर कैमरा रखें',
                      })}
                    </span>
                  </div>
                  <div
                    id="returning-client-qr-reader"
                    className="w-full rounded-xl overflow-hidden bg-zinc-950 min-h-[200px]"
                  />
                  {cameraError && (
                    <p className="text-[11px] text-red-400 font-medium">{cameraError}</p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Error Feedback */}
          {lookupError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 text-xs font-semibold flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
              <span>{lookupError}</span>
            </div>
          )}

              {/* Fallback Switch to First-Time Booking */}
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">
                  {pickLang(lang, {
                    ar: 'أول مرة تزورنا؟',
                    fr: 'Première visite ?',
                    amz: 'ⵜⵉⵔⵣⵉ ⵜⴰⵎⵣⵡⴰⵔⵓⵜ?',
                    en: 'First visit?',
                    es: '¿Primera visita?',
                    zh: '首次光临？',
                    pt: 'Primeira visita?',
                    de: 'Erster Besuch?',
                    hi: 'पहली बार आ रहे हैं?',
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onSwitchToFirstTime();
                    onClose();
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5 text-amber-500" />
                  <span>
                    {pickLang(lang, {
                      ar: 'حجز جديد',
                      fr: 'Nouvelle Réservation',
                      amz: 'ⴰⵙⵔⵓⵙ ⴰⵎⴰⵢⵏⵓ',
                      en: 'New Booking',
                      es: 'Nueva Reserva',
                      zh: '新顾客预约',
                      pt: 'Nova Reserva',
                      de: 'Neue Buchung',
                      hi: 'नई बुकिंग',
                    })}
                  </span>
                </button>
              </div>
              </div>

              {/* Hidden node required by Html5Qrcode.scanFile */}
              <div id="returning-qr-file-temp" className="hidden" aria-hidden="true" />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
    </ModalPortal>
  );
};
