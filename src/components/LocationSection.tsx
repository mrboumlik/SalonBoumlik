import React, { useState } from 'react';
import { 
  MapPin, 
  Navigation, 
  Clock, 
  Phone, 
  Copy, 
  Check, 
  ExternalLink, 
  Car, 
  Compass, 
  ShieldCheck,
  Building,
  CalendarCheck
} from 'lucide-react';
import { SALON_INFO } from '../data/barbershopData';
import { useLanguage } from '../context/LanguageContext';
import { getLocalizedStreet, pickLang, pickSalonHourDay, pickSalonHourNote } from '../utils/i18n';
import {
  useSalonProfileSettings,
  formatSalonDisplayPhone,
  normalizeSalonTelHref,
} from '../utils/salonSettingsStore';
import { safeCopyToClipboard } from '../utils/safeBrowser';

interface LocationSectionProps {
  onOpenBooking: () => void;
}

export const LocationSection: React.FC<LocationSectionProps> = ({ onOpenBooking }) => {
  const { lang, t } = useLanguage();
  const salonSettings = useSalonProfileSettings();
  const [copied, setCopied] = useState(false);
  const [mapType, setMapType] = useState<'standard' | 'satellite'>('standard');

  const handleCopyAddress = () => {
    void safeCopyToClipboard(SALON_INFO.address[lang] || SALON_INFO.address.fr);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const currentDayIndex = new Date().getDay();
  const hourScheduleIndex = currentDayIndex === 0 ? 6 : currentDayIndex - 1;

  const embedSrc = mapType === 'standard'
    ? 'https://maps.google.com/maps?q=Rue%20Bir%20Anzarane,%20Taroudant,%20Morocco&t=&z=16&ie=UTF8&iwloc=&output=embed'
    : 'https://maps.google.com/maps?q=Rue%20Bir%20Anzarane,%20Taroudant,%20Morocco&t=k&z=16&ie=UTF8&iwloc=&output=embed';

  return (
    <section id="location" className="py-16 md:py-24 bg-[#050609] relative border-t border-zinc-800/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto space-y-3 mb-12">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-xs font-bold text-amber-300">
            <MapPin className="w-3.5 h-3.5 text-amber-400" />
            <span>{t.navLocation}</span>
          </div>

          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-white font-display tracking-tight">
            {pickLang(lang, {
              ar: 'الموقع وخرائط جوجل',
              amz: 'ⴰⴷⵖⴰⵔ ⴷ ⴳⵓⴳⵍ ⵎⴰⴱⵙ',
              en: 'LOCATION & GOOGLE MAPS',
              fr: 'ACCÈS & GOOGLE MAPS',
              es: 'UBICACIÓN Y GOOGLE MAPS',
              zh: '门店位置与谷歌地图',
              pt: 'LOCALIZAÇÃO & GOOGLE MAPS',
              de: 'STANDORT & GOOGLE MAPS',
              hi: 'लोकेशन और गूगल मैप्स',
            })}
          </h2>

          <p className="text-sm sm:text-base text-zinc-300 font-body">
            {pickLang(lang, {
              ar: 'يرحب بكم صالون بومليك في الطابق الثاني بشارع بئر أنزران بتارودانت.',
              amz: 'ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⵉⵍⵍⴰ ⴳ ⵓⵙⵡⵉⵔ 2 ⴳ ⵓⵖⴰⵔⴰⵙ ⵏ ⴱⵉⵔ ⴰⵏⵣⴰⵔⴰⵏ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ.',
              en: 'Salon Boumlik welcomes you on the 2nd floor on Rue Bir Anzarane (Bir Anzarane St.) in Taroudant.',
              fr: 'Salon Boumlik vous accueille au 2ème étage sur la Rue Bir Anzarane à Taroudant.',
              es: 'Salon Boumlik te da la bienvenida en el 2º piso de Calle Bir Anzarane en Taroudant.',
              zh: 'Salon Boumlik 欢迎您光临塔鲁丹特比尔·安扎兰路 (Rue Bir Anzarane) 二楼。',
              pt: 'O Salon Boumlik dá-lhe as boas-vindas no 2.º andar da Rua Bir Anzarane em Taroudant.',
              de: 'Salon Boumlik empfängt Sie im 2. Stock in der Bir-Anzarane-Straße (Rue Bir Anzarane) in Taroudant.',
              hi: 'सैलून बूमलिक तारूदांत में बिर अनज़ारान रोड (Rue Bir Anzarane) की दूसरी मंज़िल पर आपका स्वागत करता है।',
            })}
          </p>
        </div>

        {/* Grid: Details card + Google Maps Embed */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Left Column: Exact Location, Landmarks, Phone, Hours */}
          <div className="lg:col-span-5 space-y-6">
            
            {/* Address Card */}
            <div className="rounded-3xl bg-zinc-900/90 border border-zinc-800 p-6 sm:p-7 space-y-5 shadow-2xl">
              
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shadow-md">
                    <Building className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">
                      {pickLang(lang, {
                        ar: 'العنوان بالتفصيل',
                        amz: 'ⴰⴷⵖⴰⵔ ⵉⵎⴷⴰⵏ',
                        en: 'Exact Address',
                        fr: 'Adresse Précise',
                        es: 'Dirección exacta',
                        zh: '详细地址',
                        pt: 'Morada exata',
                        de: 'Genaue Adresse',
                        hi: 'सटीक पता',
                      })}
                    </h3>
                    <p className="text-xs text-amber-400 font-serif italic">
                      {SALON_INFO.shortAddress[lang] || SALON_INFO.shortAddress.fr}
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleCopyAddress}
                  className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-semibold border border-zinc-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">
                        {pickLang(lang, {
                          ar: 'تم النسخ !',
                          amz: 'ⵉⵜⵜⵓⵏⵖⵍ !',
                          fr: 'Copié !',
                          en: 'Copied!',
                          es: '¡Copiado!',
                          zh: '已复制！',
                          pt: 'Copiado!',
                          de: 'Kopiert!',
                          hi: 'कॉपी हो गया!',
                        })}
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>
                        {pickLang(lang, {
                          ar: 'نسخ',
                          amz: 'ⵏⵖⵍ',
                          fr: 'Copier',
                          en: 'Copy',
                          es: 'Copiar',
                          zh: '复制',
                          pt: 'Copiar',
                          de: 'Kopieren',
                          hi: 'कॉपी',
                        })}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {/* Exact landmark tags */}
              <div className="p-4 rounded-2xl bg-zinc-950/90 border border-amber-500/30 space-y-2 text-xs">
                <div className="font-bold text-white text-sm">
                  {SALON_INFO.name[lang] || SALON_INFO.name.fr} — "{SALON_INFO.slogan[lang] || SALON_INFO.slogan.fr}"
                </div>
                <div className="text-amber-300 font-medium">
                  {SALON_INFO.address[lang] || SALON_INFO.address.fr}
                </div>
                
                <div className="pt-2 border-t border-zinc-800/80 space-y-1.5 text-zinc-400">
                  <div className="flex items-start gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0 mt-1.5" />
                    <span className="font-semibold text-white flex-shrink-0">
                      {pickLang(lang, {
                        ar: 'العلامة 1 :',
                        amz: 'ⵜⴰⵎⴰⵜⴰⵔⵜ 1 :',
                        fr: 'Repère 1 :',
                        en: 'Landmark 1:',
                        es: 'Referencia 1:',
                        zh: '地标 1：',
                        pt: 'Referência 1:',
                        de: 'Orientierung 1:',
                        hi: 'पहचान 1:',
                      })}
                    </span>
                    <span className="min-w-0">
                      {pickLang(lang, {
                        ar: 'فوق صانع الأسنان',
                        amz: 'ⵖⵉⴳⴼ ⵏ ⵓⵎⵙⴽⴰⵔ ⵏ ⵓⵅⵙⴰⵏ',
                        fr: 'Au-dessus du Technicien Dentaire',
                        en: 'Above the Dental Technician',
                        es: 'Encima del Técnico Dental',
                        zh: '牙科诊所楼上',
                        pt: 'Por cima do Técnico Dentário',
                        de: 'Über dem Zahntechniker',
                        hi: 'डेंटल टेक्नीशियन के ऊपर',
                      })}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0 mt-1.5" />
                    <span className="font-semibold text-white flex-shrink-0">
                      {pickLang(lang, {
                        ar: 'العلامة 2 :',
                        amz: 'ⵜⴰⵎⴰⵜⴰⵔⵜ 2 :',
                        fr: 'Repère 2 :',
                        en: 'Landmark 2:',
                        es: 'Referencia 2:',
                        zh: '地标 2：',
                        pt: 'Referência 2:',
                        de: 'Orientierung 2:',
                        hi: 'पहचान 2:',
                      })}
                    </span>
                    <span className="min-w-0">
                      {pickLang(lang, {
                        ar: 'فوق مخبزة إتري (ITRI)',
                        amz: 'ⵖⵉⴳⴼ ⵏ ⵜⴼⵔⵏⵓⵜ ⵏ ⵉⵜⵔⵉ',
                        fr: 'Au-dessus de la Boulangerie ITRI',
                        en: 'Above ITRI Bakery',
                        es: 'Encima de la Panadería ITRI',
                        zh: 'ITRI 面包店楼上',
                        pt: 'Por cima da Padaria ITRI',
                        de: 'Über der Bäckerei ITRI',
                        hi: 'ITRI बेकरी के ऊपर',
                      })}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0 mt-1.5" />
                    <span className="font-semibold text-white flex-shrink-0">
                      {pickLang(lang, {
                        ar: 'الطابق :',
                        amz: 'ⴰⵙⵡⵉⵔ :',
                        fr: 'Niveau :',
                        en: 'Floor:',
                        es: 'Planta:',
                        zh: '楼层：',
                        pt: 'Piso:',
                        de: 'Etage:',
                        hi: 'मंज़िल:',
                      })}
                    </span>
                    <span className="min-w-0">
                      {pickLang(lang, {
                        ar: 'الطابق الثاني',
                        amz: 'ⴰⵙⵡⵉⵔ ⵡⵉⵙⵙ 2',
                        fr: '2ème Étage',
                        en: '2nd Floor',
                        es: '2.ª Planta',
                        zh: '2 楼',
                        pt: '2.º Andar',
                        de: '2. Etage',
                        hi: 'दूसरी मंज़िल',
                      })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons: Directions & Call Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <a
                  href={salonSettings.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-3.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-zinc-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-400/20 hover:brightness-105 active:scale-95 transition-all text-center"
                >
                  <Navigation className="w-4 h-4 text-zinc-950 flex-shrink-0" />
                  <span className="leading-tight">{t.getDirections}</span>
                </a>

                <a
                  href={normalizeSalonTelHref(salonSettings.salonPhone)}
                  className="py-3.5 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs flex items-center justify-center gap-2 border border-zinc-700 transition-colors text-center"
                >
                  <Phone className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  <bdi dir="ltr" className="tabular-nums">{formatSalonDisplayPhone(salonSettings.salonPhone)}</bdi>
                </a>
              </div>

              {(salonSettings.additionalPhones || []).length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {(salonSettings.additionalPhones || []).map((extraPhone) => (
                    <a
                      key={extraPhone}
                      href={normalizeSalonTelHref(extraPhone)}
                      dir="ltr"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 font-mono font-bold text-xs border border-zinc-700 transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                      <span className="tabular-nums">{formatSalonDisplayPhone(extraPhone)}</span>
                    </a>
                  ))}
                </div>
              )}

              {/* Practical tips */}
              <div className="pt-2 border-t border-zinc-800/80 space-y-2 text-xs text-zinc-400">
                <div className="flex items-start gap-2">
                  <Car className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                  <span className="min-w-0">
                    {pickLang(lang, {
                      ar: 'مواقف سيارات متوفرة بشارع بئر أنزران.',
                      amz: 'ⴰⵙⵔⵓⵙ ⵏ ⵜⴽⵕⵕⵓⵙⵉⵏ ⵉⵍⵍⴰ ⴳ ⵓⵖⴰⵔⴰⵙ.',
                      en: 'Easy parking available on Rue Bir Anzarane (Bir Anzarane St.).',
                      fr: 'Stationnement accessible sur la Rue Bir Anzarane.',
                      es: 'Fácil aparcamiento en Calle Bir Anzarane.',
                      zh: '比尔·安扎兰路 (Rue Bir Anzarane) 街边停车方便。',
                      pt: 'Estacionamento fácil na Rua Bir Anzarane.',
                      de: 'Parkmöglichkeiten direkt in der Bir-Anzarane-Straße.',
                      hi: 'बिर अनज़ारान रोड (Rue Bir Anzarane) पर आसान पार्किंग उपलब्ध है।',
                    })}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                  <span>
                    {pickLang(lang, {
                      ar: 'فضاء مكيف وهادئ في الطابق الثاني.',
                      amz: 'ⴰⴷⵖⴰⵔ ⵉⵙⵎⵎⴰⴹⵏ ⴳ ⵓⵙⵡⵉⵔ 2.',
                      en: 'Air-conditioned and peaceful space on 2nd floor.',
                      fr: 'Espace climatisé, insonorisé et calme au 2ème étage.',
                      es: 'Espacio climatizado y tranquilo en el 2º piso.',
                      zh: '二楼空间安静舒适、全天空调。',
                      pt: 'Espaço climatizado e calmo no 2.º andar.',
                      de: 'Klimatisierter, ruhiger Raum im 2. Stock.',
                      hi: 'दूसरी मंज़िल पर शांत और वातानुकूलित स्थान।',
                    })}
                  </span>
                </div>
              </div>

            </div>

            {/* Working Hours Card */}
            <div className="rounded-3xl bg-zinc-900/90 border border-zinc-800 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {pickLang(lang, {
                        ar: 'أوقات العمل',
                        amz: 'ⵉⵎⵉⵔⵏ ⵏ ⵓⵕⵥⵥⵓⵎ',
                        en: 'Working Hours',
                        fr: "Horaires d'Ouverture",
                        es: 'Horario',
                        zh: '营业时间',
                        pt: 'Horário de Funcionamento',
                        de: 'Öffnungszeiten',
                        hi: 'खुलने का समय',
                      })}
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      {pickLang(lang, {
                        ar: 'الإثنين عطلة أسبوعية',
                        amz: '6 ⵏ ⵡⵓⵙⵙⴰⵏ (ⴰⵢⵏⴰⵙ ⵉⵇⵇⵏ)',
                        fr: 'Lundi fermé • Mardi - Dimanche',
                        en: 'Closed Monday • Tue - Sun',
                        es: 'Cerrado lunes • Mar - Dom',
                        zh: '周一休息 • 周二至周日营业',
                        pt: 'Encerrado segunda • Ter - Dom',
                        de: 'Montag geschlossen • Di - So',
                        hi: 'सोमवार बंद • मंगल - रवि खुला',
                      })}
                    </p>
                  </div>
                </div>

                <span className="text-[11px] font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                  {pickLang(lang, {
                    ar: 'مفتوح 6/7',
                    amz: 'ⵉⵕⵥⵎ 6/7',
                    en: 'Open 6/7',
                    fr: 'Ouvert 6j/7',
                    es: 'Abierto 6/7',
                    zh: '每周营业6天',
                    pt: 'Aberto 6/7',
                    de: '6 Tage offen',
                    hi: 'सप्ताह में 6 दिन खुला',
                  })}
                </span>
              </div>

              <div className="divide-y divide-zinc-800/80 text-xs">
                {SALON_INFO.hours.map((item, idx) => {
                  const isToday = idx === hourScheduleIndex;
                  return (
                    <div 
                      key={idx}
                      className={`py-2 flex items-center justify-between ${
                        isToday ? 'bg-amber-500/10 -mx-2 px-2 rounded-lg font-bold text-amber-300' : 'text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span>{pickSalonHourDay(lang, item)}</span>
                        {isToday && (
                          <span className="text-[10px] bg-amber-400 text-zinc-950 px-1.5 py-0.2 rounded font-extrabold uppercase">
                            {pickLang(lang, {
                              ar: 'اليوم',
                              amz: 'ⴰⵙⵙ-ⴰ',
                              en: 'Today',
                              fr: "Aujourd'hui",
                              es: 'Hoy',
                              zh: '今天',
                              pt: 'Hoje',
                              de: 'Heute',
                              hi: 'आज',
                            })}
                          </span>
                        )}
                        {item.noteFr && (
                          <span className="text-[10px] text-zinc-400 italic">
                            ({pickSalonHourNote(lang, item)})
                          </span>
                        )}
                      </div>
                      <span
                        dir={/\d/.test(item.hours) ? 'ltr' : undefined}
                        className={`${isToday ? 'text-amber-300 font-bold' : 'text-zinc-400'} ${
                          /\d/.test(item.hours) ? 'font-mono tabular-nums' : 'font-semibold'
                        }`}
                      >
                        {item.hours}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

          {/* Right Column: Google Maps Interactive Embed */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-3xl overflow-hidden bg-zinc-900 border border-amber-500/30 shadow-2xl relative">
              
              {/* Map Toolbar */}
              <div className="bg-zinc-950 p-4 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="font-bold text-white">
                    {pickLang(lang, {
                      ar: 'الخريطة: شارع بئر أنزران، تارودانت',
                      amz: 'ⵜⴰⴽⴰⵕⴹⴰ: ⴱⵉⵔ ⴰⵏⵣⴰⵔⴰⵏ, ⵜⴰⵔⵓⴷⴰⵏⵜ',
                      fr: 'Carte : Rue Bir Anzarane, Taroudant',
                      en: 'Map: Rue Bir Anzarane (Bir Anzarane St.), Taroudant',
                      es: 'Mapa: Calle Bir Anzarane, Taroudant',
                      zh: '地图：塔鲁丹特 比尔·安扎兰路 (Rue Bir Anzarane)',
                      pt: 'Mapa: Rua Bir Anzarane, Taroudant',
                      de: 'Karte: Bir-Anzarane-Straße (Rue Bir Anzarane), Taroudant',
                      hi: 'मैप: बिर अनज़ारान रोड (Rue Bir Anzarane), तारूदांत',
                    })}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex bg-zinc-900 p-0.5 rounded-xl border border-zinc-800 text-xs">
                    <button
                      onClick={() => setMapType('standard')}
                      className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                        mapType === 'standard' ? 'bg-amber-400 text-zinc-950 font-bold' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {pickLang(lang, {
                        ar: 'عادي',
                        amz: 'ⴰⵏⵎⴰⵍⴰⵢ',
                        fr: 'Plan',
                        en: 'Map',
                        es: 'Mapa',
                        zh: '标准',
                        pt: 'Mapa',
                        de: 'Karte',
                        hi: 'मानचित्र',
                      })}
                    </button>
                    <button
                      onClick={() => setMapType('satellite')}
                      className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                        mapType === 'satellite' ? 'bg-amber-400 text-zinc-950 font-bold' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {pickLang(lang, {
                        ar: 'أقمار صناعية',
                        amz: 'ⴰⵙⴰⵜⵉⵍⵉⵜ',
                        fr: 'Satellite',
                        en: 'Satellite',
                        es: 'Satélite',
                        zh: '卫星',
                        pt: 'Satélite',
                        de: 'Satellit',
                        hi: 'सैटेलाइट',
                      })}
                    </button>
                  </div>

                  <a
                    href={salonSettings.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 transition-colors flex items-center gap-1.5 text-xs font-semibold"
                    title="Google Maps"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                    <span>
                      {pickLang(lang, {
                        ar: 'فتح في خرائط جوجل',
                        amz: 'ⴳⵓⴳⵍ ⵎⴰⴱⵙ',
                        fr: 'Google Maps',
                        en: 'Open in Google Maps',
                        es: 'Abrir en Google Maps',
                        zh: '在谷歌地图中打开',
                        pt: 'Abrir no Google Maps',
                        de: 'In Google Maps öffnen',
                        hi: 'Google Maps में खोलें',
                      })}
                    </span>
                  </a>
                </div>
              </div>

              {/* Map Iframe */}
              <div className="relative w-full h-[400px] sm:h-[480px] bg-zinc-950">
                <iframe
                  title="Google Maps Location - Salon Boumlik Taroudant"
                  src={embedSrc}
                  className="w-full h-full border-0 filter contrast-[1.05]"
                  loading="lazy"
                  allowFullScreen
                />

                {/* Floating GPS Launch Button */}
                <div className="absolute bottom-4 end-4 z-10">
                  <a
                    href={salonSettings.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-2xl hover:scale-105 active:scale-95 transition-all"
                  >
                    <Navigation className="w-4 h-4 text-zinc-950 flex-shrink-0" />
                    <span>{t.getDirections}</span>
                  </a>
                </div>
              </div>

              {/* Bottom footer banner */}
              <div className="p-4 bg-zinc-950 text-xs text-zinc-400 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 min-w-0">
                  <Compass className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  <span>{SALON_INFO.city[lang] || SALON_INFO.city.fr} • {getLocalizedStreet(lang)}</span>
                </span>
                <bdi dir="ltr" className="text-zinc-500 font-mono tabular-nums">
                  GPS: 30.4705° N, 8.8770° W
                </bdi>
              </div>

            </div>
          </div>

        </div>

      </div>
    </section>
  );
};
