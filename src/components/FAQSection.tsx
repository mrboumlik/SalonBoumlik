import React, { useState } from 'react';
import { ChevronDown, HelpCircle, MapPin, CalendarCheck, Scissors, ShieldCheck } from 'lucide-react';
import { Language } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { SALON_INFO } from '../data/barbershopData';
import { pickLang } from '../utils/i18n';
import { normalizeSalonWhatsappDigits, useSalonProfileSettings } from '../utils/salonSettingsStore';
import { buildWhatsAppInquiryMessage } from '../utils/whatsappAutomation';

type FaqCategory = 'all' | 'booking' | 'services' | 'policies';

interface FaqEntry {
  id: string;
  category: Exclude<FaqCategory, 'all'>;
  question: Record<Language, string>;
  answer: Record<Language, string>;
}

const FAQ_ENTRIES: FaqEntry[] = [
  {
    id: 'faq-location-hours',
    category: 'policies',
    question: {
      ar: 'أين يقع صالون بومليك في تارودانت وما هي أوقات العمل؟',
      fr: 'Où se situe le Salon Boumlik à Taroudant et quels sont les horaires ?',
      en: 'Where is Salon Boumlik located in Taroudant and what are your hours?',
      amz: 'ⵎⴰⵏⵉ ⴳ ⵉⵍⵍⴰ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ ⴷ ⵉⵎⵉⵔⵏ ⵏ ⵓⵕⵥⵥⵓⵎ?',
      es: '¿Dónde está ubicado Salon Boumlik en Taroudant y cuál es su horario?',
      zh: 'Salon Boumlik 在塔鲁丹特的什么位置，营业时间是几点？',
      pt: 'Onde fica o Salon Boumlik em Taroudant e qual é o horário?',
      de: 'Wo befindet sich Salon Boumlik in Taroudant und wie sind die Öffnungszeiten?',
      hi: 'तारूदांत में सैलून बूमलिक कहाँ स्थित है और खुलने का समय क्या है?',
    },
    answer: {
      ar: 'يقع الصالون في شارع بئر أنزران بتارودانت، الطابق الثاني فوق صانع الأسنان ومخبزة إتري (ITRI). نستقبلكم من الثلاثاء إلى الأحد (11:00–13:00 و 16:00–22:00)، ويوم الجمعة بعد الصلاة (15:00–22:00). يوم الإثنين عطلة أسبوعية.',
      fr: 'Nous sommes situés Rue Bir Anzarane à Taroudant, au 2ème étage au-dessus du technicien dentaire et de la boulangerie ITRI. Ouvert du mardi au dimanche (11h00–13h00 et 16h00–22h00), vendredi de 15h00 à 22h00. Fermé le lundi.',
      en: 'We are on Rue Bir Anzarane (Bir Anzarane St.) in Taroudant, 2nd floor above the Dental Technician and ITRI Bakery. Open Tuesday–Sunday (11:00–13:00 & 16:00–22:00) and Friday (15:00–22:00). Closed on Mondays.',
      amz: 'ⵏⵍⵍⴰ ⴳ ⵓⵖⴰⵔⴰⵙ ⵏ ⴱⵉⵔ ⴰⵏⵣⴰⵔⴰⵏ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ, ⴰⵙⵡⵉⵔ ⵡⵉⵙⵙ 2 ⵖⵉⴳⴼ ⵏ ⵜⴼⵔⵏⵓⵜ ⵏ ITRI. ⵏⵕⵥⵎ ⵙⴳ ⴰⵙⵉⵏⴰⵙ ⴰⵔ ⴰⵙⴰⵎⴰⵙ (11:00–13:00 ⴷ 16:00–22:00), ⵙⵉⵎⵡⴰⵙ 15:00–22:00. ⴰⵢⵏⴰⵙ ⵉⵇⵇⵏ.',
      es: 'Estamos en Calle Bir Anzarane, Taroudant, 2º piso sobre la panadería ITRI y el protésico dental. Abierto de martes a domingo (11:00–13:00 y 16:00–22:00) y viernes (15:00–22:00). Cerrado los lunes.',
      zh: '沙龙位于塔鲁丹特比尔·安扎兰路 (Rue Bir Anzarane) 二楼（牙科技师和 ITRI 面包店楼上）。周二至周日营业（11:00–13:00 及 16:00–22:00），周五礼拜后营业（15:00–22:00），周一休息。',
      pt: 'Estamos na Rua Bir Anzarane em Taroudant, 2º andar acima do técnico dentário e da padaria ITRI. Aberto de terça a domingo (11:00–13:00 e 16:00–22:00), sexta-feira (15:00–22:00). Encerrado à segunda-feira.',
      de: 'Wir befinden uns in der Bir-Anzarane-Straße (Rue Bir Anzarane) in Taroudant, 2. Etage über dem Zahntechniker und der Bäckerei ITRI. Geöffnet Di–So (11:00–13:00 & 16:00–22:00), Freitag (15:00–22:00). Montag Ruhetag.',
      hi: 'हम तारूदांत में बिर अनज़ारान रोड (Rue Bir Anzarane) पर डेंटल टेक्नीशियन और ITRI बेकरी के ऊपर दूसरी मंज़िल पर हैं। मंगलवार–रविवार (11:00–13:00 और 16:00–22:00), शुक्रवार (15:00–22:00) खुले हैं। सोमवार बंद रहता है।',
    },
  },
  {
    id: 'faq-booking-flexible',
    category: 'booking',
    question: {
      ar: 'كيف يتم الحجز عبر الموقع وماذا أفعل إذا كان توقيتي المفضل محجوزاً؟',
      fr: 'Comment réserver en ligne et que faire si mon créneau préféré est pris ?',
      en: 'How does online booking work and what if my preferred time slot is busy?',
      amz: 'ⵎⴰⵎⵏⴽ ⴰ ⵙⵔⵓⵙⵖ ⴰⵙⴰⴽⵓⴷ ⴳ ⵓⵙⵉⵜ ⵉⵖ ⵉⵜⵜⵓⵟⵟⴼ ⵓⴽⵓⴷ ⵉⵏⵓ?',
      es: '¿Cómo funciona la reserva en línea y qué pasa si mi hora está ocupada?',
      zh: '如何在线预约？如果我喜欢的时间已被预约怎么办？',
      pt: 'Como funciona a reserva online e o que faço se o meu horário estiver ocupado?',
      de: 'Wie funktioniert die Online-Buchung und was tun, wenn meine Wunschzeit belegt ist?',
      hi: 'ऑनलाइन बुकिंग कैसे काम करती है और अगर मेरा पसंदीदा समय बुक हो तो क्या करें?',
    },
    answer: {
      ar: 'الحجز يتم في خطوات بسيطة بدون إنشاء حساب: اختر حالتك (جديد أو زبون دائم)، الحلاق (حسن، أنور، لحسن، أو حمزة)، الخدمات، والوقت. إذا كانت الساعة محجوزة، يقترح النظام حلاقاً آخر متاحاً في نفس الوقت أو يتيح لك خيار "دع الحلاق يختار لي الوقت المناسب".',
      fr: 'La réservation se fait en quelques clics sans compte : indiquez si vous êtes nouveau ou client fidèle, choisissez votre barbier, vos prestations et l’horaire. Si un créneau est complet, le système propose automatiquement un autre barbier disponible ou l’option « Laisser le barbier choisir ».',
      en: 'Booking takes seconds with no account required: select First Time or Returning Client, pick your barber, services, and slot. If a slot is booked, you will see real-time openings with other barbers or can choose "Let the barber choose a suitable time".',
      amz: 'ⴰⵙⵔⵓⵙ ⵉⴼⵙⵓⵙ ⴱⵍⴰ ⴰⵎⵉⴹⴰⵏ: ⵙⵜⵢ ⴰⵎⴽⵔⴰⴹ ⵏⵏⴽ (ⵃⴰⵙⴰⵏ, ⴰⵏⵡⴰⵔ, ⵍⵃⵙⵏ, ⵏⵖ ⵃⴰⵎⵣⴰ), ⵜⵉⵡⵓⵔⵉⵡⵉⵏ ⴷ ⵓⴽⵓⴷ. ⵉⵖ ⵉⵜⵜⵓⵟⵟⴼ ⵓⴽⵓⴷ, ⵜⵥⴹⴰⵕⴷ ⴰⴷ ⵜⵙⵜⵢⴷ ⴰⵎⴽⵔⴰⴹ ⵢⴰⴹⵏ ⵏⵖ ⴰⴷ ⵜⴰⵊⵊⴷ ⴰⵎⴽⵔⴰⴹ ⴰⴷ ⵉⴼⵔⵏ.',
      es: 'Reservas en segundos sin registro: elige si eres nuevo o habitual, selecciona barbero, servicios y horario. Si una hora está ocupada, verás barberos alternativos libres o la opción de horario flexible.',
      zh: '无需注册几秒即可预约：选择新客户或老客户、理发师、服务项目及时间。若当前时段已满，系统会自动展示同时间段空闲的其他理发师，或可选择“由理发师安排合适时间”。',
      pt: 'Reservar demora segundos sem precisar de conta: indique se é novo cliente ou habitual, escolha o barbeiro, serviços e horário. Se estiver ocupado, verá outros barbeiros livres ou a opção «Deixar o barbeiro escolher».',
      de: 'Die Buchung dauert Sekunden ohne Konto: Wählen Sie Neukunde oder Stammkunde, Barbier, Leistungen und Zeit. Ist eine Zeit belegt, werden freie Alternativen angezeigt oder die Option „Barbier wählt passende Zeit“.',
      hi: 'बिना अकाउंट बनाए कुछ सेकंड में बुकिंग करें: नया या नियमित ग्राहक चुनें, नाई, सेवाएँ और समय चुनें। यदि स्लॉट बुक है, तो आप अन्य उपलब्ध नाई देख सकते हैं या "नाई को उचित समय चुनने दें" विकल्प चुन सकते हैं।',
    },
  },
  {
    id: 'faq-queue-skip',
    category: 'booking',
    question: {
      ar: 'كيف يعمل «موعد دون انتظار» (+10 MAD) وهل توجد رسوم عند حجز الباقات؟',
      fr: 'Comment fonctionne l’option « Sans attente » (+10 MAD) et y a-t-il des frais sur les forfaits ?',
      en: 'How does "No-Wait Priority" (+10 MAD) work and are there fees on multi-service combos?',
      amz: 'ⵎⴰⵎⵏⴽ ⴰ ⵉⵙⵡⵓⵔⵉ «ⴱⵍⴰ ⵜⴰⵎⴰⵔⴰ» (+10 MAD) ⵉⵖ ⵏⵙⵔⵓⵙ ⴳ ⵓⵙⵉⵜ?',
      es: '¿Cómo funciona "Sin espera" (+10 MAD) y hay cargos en combos?',
      zh: '“免排队优先” (+10 MAD) 如何运作？预约套餐是否有额外费用？',
      pt: 'Como funciona a opção «Sem espera» (+10 MAD) e há taxas nos pacotes?',
      de: 'Wie funktioniert „Ohne Wartezeit“ (+10 MAD) und gibt es Gebühren bei Paketen?',
      hi: '"बिना इंतज़ार प्राथमिकता" (+10 MAD) कैसे काम करती है और क्या पैकेज पर कोई शुल्क है?',
    },
    answer: {
      ar: 'عند حجز باقة أو أكثر من خدمة (مثل حسانة + لحية بـ 35 درهم بدل 40)، لا تُضاف أي رسوم انتظار إضافية. أما عند اختيار خدمة فردية واحدة فقط فتُفعّل أولوية «موعد دون انتظار» (+10 درهم) مع تخفيض تلقائي مباشر على اللحية أو قناع الوجه (20 درهم بدل 25).',
      fr: 'Aucune taxe d’attente sur les forfaits ou multi-services (ex : Coupe + Barbe à 35 MAD au lieu de 40). En cas de prestation unique seule, la priorité « Sans attente » (+10 MAD) s’active avec une remise automatique sur la barbe ou le masque visage (20 MAD au lieu de 25).',
      en: 'Multi-service combos (like Haircut + Beard at 35 MAD instead of 40) carry zero extra wait fees. Selecting a single standalone service automatically applies Priority "No-Wait" (+10 MAD) with an instant automatic discount on Beard Trim or Face Mask (20 MAD instead of 25).',
      amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⴷⵔⵉⵎⵏ ⵏ ⵓⵙⵎⵓⵏ ⵉ ⵜⵡⵓⵔⵉⵡⵉⵏ ⵉⵎⵓⵏⵏ (ⵜⴰⴽⵔⴹⴰ + ⵜⴰⵎⴰⵔⵜ ⵙ 35 MAD). ⵉ ⵢⴰⵜ ⵜⵡⵓⵔⵉ ⵡⴰⵃⴷⵓⵜ, ⵜⴻⵜⵜⵓⵔⵏⴰ «ⴱⵍⴰ ⵜⴰⵎⴰⵔⴰ» (+10 MAD) ⵙ ⵓⵙⵙⵏⵇⵙ ⵉⵜⵜⵓⵙⴽⴰⵔⵏ.',
      es: 'Los paquetes combinados (como Corte + Barba a 35 MAD en vez de 40) no tienen recargo. Al elegir un solo servicio individual se activa "Sin espera" (+10 MAD) con descuento automático en barba o mascarilla facial (20 MAD en vez de 25).',
      zh: '组合套餐（如剪发 + 修须 35 MAD 代替 40 MAD）免收任何额外排队费。仅选单项服务时，系统会自动启用“免排队优先”（+10 MAD），并在修须或面部护理中自动立减（20 MAD 代替 25）。',
      pt: 'Os pacotes combinados (como Corte + Barba a 35 MAD em vez de 40) não têm taxa extra. Ao escolher apenas um serviço individual, ativa-se «Sem espera» (+10 MAD) com desconto automático na barba ou máscara (20 MAD em vez de 25).',
      de: 'Bei Kombi-Paketen (z. B. Schnitt + Bart für 35 statt 40 MAD) fallen keine Extra-Gebühren an. Bei einer einzelnen Leistung wird automatisch „Ohne Wartezeit“ (+10 MAD) mit Rabatt auf Bart oder Gesichtsmaske (20 statt 25 MAD) angewandt.',
      hi: 'मल्टी-सर्विस कॉम्बो (जैसे हेयरकट + दाढ़ी 40 के बजाय 35 MAD) पर कोई अतिरिक्त इंतज़ार शुल्क नहीं लगता। केवल एक सेवा चुनने पर "बिना इंतज़ार" (+10 MAD) स्वतः लागू होता है और दाढ़ी या फेस मास्क पर तुरंत छूट मिलती है (25 के बजाय 20 MAD)।',
    },
  },
  {
    id: 'faq-cih-payment',
    category: 'policies',
    question: {
      ar: 'متى يتم الدفع؟ وهل التحويل عبر CIH Bank ضروري؟',
      fr: 'Quand règle-t-on la prestation et le virement CIH Bank est-il obligatoire ?',
      en: 'When do I pay and is CIH Bank transfer required?',
      amz: 'ⵎⵉⵍⵎⵉ ⴰ ⵏⵜⵜⵅⵍⵍⴰⵚ? ⵉⵙ ⵉⴱⵣⵣⵉⵣ ⵓⵙⵙⵉⵡⴹ ⵏ CIH Bank?',
      es: '¿Cuándo se realiza el pago y es obligatoria la transferencia CIH?',
      zh: '何时付款？是否必须通过 CIH Bank 转账？',
      pt: 'Quando é feito o pagamento e a transferência CIH Bank é obrigatória?',
      de: 'Wann wird bezahlt und ist eine CIH-Bank-Überweisung erforderlich?',
      hi: 'भुगतान कब करना होता है और क्या CIH Bank ट्रांसफर ज़रूरी है?',
    },
    answer: {
      ar: 'الأداء الأساسي يتم نقداً في الصالون بعد إتمام الخدمة. التحويل البنكي عبر CIH Bank ورفع صورة الإيصال خيار إضافي مستحسن لمن يرغب في تثبيت موعده مسبقاً وبأولوية فورية.',
      fr: 'Le règlement s’effectue sur place au salon après votre prestation. Le virement CIH Bank avec envoi de reçu est une option facultative recommandée pour verrouiller votre rendez-vous en priorité à l’avance.',
      en: 'Standard payment is made in person at the salon after your service. Optional CIH Bank transfer with receipt upload is recommended if you prefer instant priority pre-confirmation.',
      amz: 'ⴰⵅⵍⵍⴰⵚ ⵉⵜⵜⵉⵍⵉ ⴳ ⵙⴰⵍⵓⵏ ⴷⴼⴼⵉⵔ ⵜⵡⵓⵔⵉ. ⴰⵙⵙⵉⵡⴹ ⵏ CIH Bank ⵉⴳⴰ ⴰⵙⵜⴰⵢ ⵉⴼⵓⵍⴽⵉⵏ ⵉ ⵓⵙⵙⴷⵓ ⴰⵣⵔⴰⴱ.',
      es: 'El pago se realiza en el salón tras el servicio. La transferencia por CIH Bank es opcional y ayuda a confirmar tu cita con prioridad.',
      zh: '标准付款方式为服务完成后在店内现金支付。如果您希望提前锁定并获得即时优先确认，也可选择通过 CIH Bank 转账并上传凭证。',
      pt: 'O pagamento padrão é feito presencialmente no salão após o serviço. A transferência CIH Bank com comprovativo é opcional e recomendada para confirmação prioritária imediata.',
      de: 'Die reguläre Zahlung erfolgt vor Ort im Salon nach der Leistung. Eine optionale CIH-Bank-Überweisung mit Beleg-Upload empfiehlt sich zur sofortigen Prioritätsbestätigung.',
      hi: 'सामान्य भुगतान सेवा के बाद सैलून में नकद किया जाता है। यदि आप तुरंत प्राथमिकता के साथ अपॉइंटमेंट पक्का करना चाहते हैं, तो रसीद अपलोड के साथ CIH Bank ट्रांसफर एक वैकल्पिक सुविधा है।',
    },
  },
  {
    id: 'faq-combos-pricing',
    category: 'services',
    question: {
      ar: 'ما هي العروض والتخفيضات المتوفرة على الباقات والعناية بالشعر؟',
      fr: 'Quels forfaits et remises automatiques proposez-vous sur vos prestations ?',
      en: 'What service combos and automatic discounts do you offer?',
      amz: 'ⵎⴰⵜⵜⴰ ⵜⵉⵙⵎⵖⵓⵔⵉⵏ ⴷ ⵉⵙⵉⴷⵔⵏ ⵉⵍⵍⴰⵏ ⴳ ⵜⵡⵓⵔⵉⵡⵉⵏ?',
      es: '¿Qué paquetes y descuentos automáticos ofrecen?',
      zh: '你们提供哪些套餐和自动优惠？',
      pt: 'Que pacotes de serviços e descontos automáticos oferecem?',
      de: 'Welche Service-Pakete und automatischen Rabatte bieten Sie an?',
      hi: 'आप कौन-से सर्विस कॉम्बो और ऑटोमैटिक छूट देते हैं?',
    },
    answer: {
      ar: 'يطبق الموقع التخفيضات تلقائياً: باقة حسانة + لحية بـ 35 درهم بدل 40 درهم، حسانة مجانية (0 درهم) عند اختيار البروتين/الكيراتين، تخفيض الحسانة إلى 15 درهم مع الترطيبة أو الصباغة الرمادية/البيضاء، وتخفيض غسيل الشعر والشمع والبروشينغ عند إضافتها مع الحسانة.',
      fr: 'Le calculateur applique les remises automatiquement : Coupe + Barbe à 35 MAD au lieu de 40 MAD, Coupe OFFERTE avec le soin Protéine/Kératine, Coupe à 15 MAD avec Défrisage ou Coloration Grise/Blanche, et tarifs réduits sur le shampoing, la cire et le brushing.',
      en: 'Discounts apply automatically: Haircut + Beard combo is 35 MAD (instead of 40 MAD), Haircut is FREE with Protein/Keratin treatment, Haircut drops to 15 MAD with Straightening or Grey/White color, and Hair Wash/Wax/Blowout receive 5 MAD off with a haircut.',
      amz: 'ⵉⵙⵉⴷⵔⵏ ⵜⵜⵓⴳⴳⴰⵏ ⵙ ⵜⵓⵎⴰⵏⵜ: ⵜⴰⴽⵔⴹⴰ + ⵜⴰⵎⴰⵔⵜ ⵙ 35 MAD, ⵜⴰⴽⵔⴹⴰ ⴼⴰⴱⵓⵔ ⴷ ⵓⴱⵔⵓⵜⵉⵏ, ⵜⴰⴽⵔⴹⴰ ⵙ 15 MAD ⴷ ⵓⵙⵎⵙⴰⵙ ⵏⵖ ⴰⴽⵍⵓ ⴰⵎⵍⵍⴰⵍ.',
      es: 'Los descuentos se aplican automáticamente: combo Corte + Barba por 35 MAD, Corte GRATIS con tratamiento de Proteína/Queratina, y descuentos en lavado, cera y peinado.',
      zh: '系统自动结算优惠：剪发+修须套餐 35 MAD（原价 40 MAD）；选择蛋白/角蛋白护理免费赠送剪发（0 MAD）；搭配拉直或灰白染发时剪发仅 15 MAD；搭配剪发加选洗发、发蜡或吹风均享 5 MAD 立减。',
      pt: 'Os descontos são automáticos: Corte + Barba a 35 MAD (em vez de 40), Corte GRÁTIS com Proteína/Queratina, Corte a 15 MAD com Alisamento ou Coloração Cinza/Branca e -5 MAD em lavagem, cera ou brushing.',
      de: 'Rabatte greifen automatisch: Schnitt + Bart 35 MAD (statt 40 MAD), Haarschnitt GRATIS zu Protein/Keratin, Schnitt für 15 MAD mit Glättung oder Grau/Weiß-Färbung sowie 5 MAD Rabatt auf Haarwäsche, Wachs & Föhnen.',
      hi: 'छूट स्वतः लागू होती है: हेयरकट + दाढ़ी कॉम्बो 35 MAD (40 की जगह), प्रोटीन/केराटिन ट्रीटमेंट के साथ हेयरकट मुफ़्त (0 MAD), स्ट्रेटनिंग या ग्रे/व्हाइट कलर के साथ हेयरकट 15 MAD, और हेयर वॉश/वैक्स/ब्लोआउट पर 5 MAD की छूट।',
    },
  },
  {
    id: 'faq-loyalty',
    category: 'policies',
    question: {
      ar: 'كيف يعمل برنامج نقاط الولاء والمكافآت للزبناء الدائمين؟',
      fr: 'Comment fonctionne le programme de fidélité et le cumul de points ?',
      en: 'How does the Salon Boumlik Loyalty Program work?',
      amz: 'ⵎⴰⵎⵏⴽ ⴰ ⵉⵙⵡⵓⵔⵉ ⵓⵖⴰⵡⴰⵙ ⵏ ⵜⵏⴼⵍⵓⵙⵜ ⴷ ⵉⵏⵇⵉⵟⵏ?',
      es: '¿Cómo funciona el programa de fidelidad y puntos?',
      zh: '常客积分与忠诚度奖励计划如何运作？',
      pt: 'Como funciona o programa de fidelidade e pontos?',
      de: 'Wie funktioniert das Treueprogramm mit Punkten und Prämien?',
      hi: 'नियमित ग्राहकों के लिए लॉयल्टी पॉइंट्स और रिवॉर्ड प्रोग्राम कैसे काम करता है?',
    },
    answer: {
      ar: 'تحصل على نقاط ولاء حسب الخدمة المختارة (+3 إلى +22 نقطة/زيارة) فور تأكيد حضورك في الصالون، إضافة إلى مكافآت تدريجية تبدأ بعد 5 زيارات مؤكدة (غسل شعر مجاني عند 5، ماسك للوجه مجاني عند 10، ثم تخفيضات -5 و -10 دراهم VIP). يمكنك تتبع تقدمك واستبدال نقاطك أثناء الحجز أو عبر «تتبع التذكرة».',
      fr: 'Chaque présence validée au salon rapporte des points selon vos prestations (+3 à +22 pts/visite) ainsi que des paliers cadeaux progressifs dès 5 visites confirmées (shampoing offert à 5, masque visage gratuit à 10, puis remises de -5 MAD à -10 MAD VIP). Échangez vos points à la réservation ou via « Suivi Ticket ».',
      en: 'Every confirmed salon visit earns service-based loyalty points (+3 to +22 pts/visit) plus progressive rewards starting after 5 confirmed visits (free hair wash at 5, free facial mask at 10, then 5 MAD and 10 MAD VIP discounts). Track and redeem points during booking or inside Track Ticket.',
      amz: 'ⴽⵓ ⵜⵉⵔⵣⵉ ⵉⵜⵜⵓⵙⵙⴷⴰⵏ ⵜⴰⴽⴽⴰ +3 ⴰⵔ +22 ⵜⵏⵇⵇⵉⴹⵉⵏ ⵙ ⵜⵡⵓⵔⵉ ⴷ ⵜⵙⵎⵖⵓⵔⵉⵏ ⵙⴳ 5 ⵏ ⵜⵉⵔⵣⴰ (ⴰⵙⵉⵔⴷ ⴼⴰⴱⵓⵔ ⴳ 5, ⵎⴰⵙⴽ ⵏ ⵡⵓⴷⵎ ⴼⴰⴱⵓⵔ ⴳ 10, ⴷ ⵉⵙⵉⴷⵔⵏ 5 ⴰⵔ 10 MAD VIP).',
      es: 'Cada visita verificada suma puntos según el servicio (+3 a +22 pts/visita) y desbloquea premios progresivos desde las 5 visitas confirmadas (lavado gratis en 5, mascarilla facial gratis en 10 y descuentos de 5 a 10 MAD VIP).',
      zh: '每次在店确认到店后，您将根据所选项目获得积分（每次 +3 至 +22 分），并在第 5 次到店起解锁阶梯奖励（满 5 次免洗发、满 10 次免面膜，以及 -5/-10 MAD VIP 折扣）。可在预约或“追踪票据”中查看并兑换。',
      pt: 'Cada visita confirmada acumula pontos consoante os serviços (+3 a +22 pts/visita) e desbloqueia prémios progressivos desde as 5 visitas (lavagem grátis às 5, máscara facial grátis às 10 e descontos de -5 a -10 MAD VIP).',
      de: 'Jeder bestätigte Besuch bringt je nach Leistung Treuepunkte (+3 bis +22 Pkt/Besuch) sowie Stufenprämien ab 5 Besuchen (gratis Haarwäsche bei 5, gratis Gesichtsmaske bei 10, danach -5 und -10 MAD VIP-Rabatte).',
      hi: 'सैलून में हर सत्यापित विज़िट पर सेवा के अनुसार पॉइंट्स (+3 से +22 अंक/विज़िट) और 5 विज़िट से क्रमिक पुरस्कार मिलते हैं (5 पर मुफ़्त हेयर वॉश, 10 पर मुफ़्त फेस मास्क, फिर -5 और -10 MAD VIP छूट)।',
    },
  },
  {
    id: 'faq-cancellation-mens',
    category: 'policies',
    question: {
      ar: 'ما هي سياسة الإلغاء، التعديل، والخدمات المخصصة للرجال؟',
      fr: 'Quelle est la politique d’annulation et d’accès réservé aux hommes ?',
      en: 'What is your cancellation policy and Men’s Services Only rule?',
      amz: 'ⵎⴰⵜⵜⴰ ⵜⴰⵙⵔⵜⵉⵜ ⵏ ⵓⵙⵙⵓⴼⵖ ⵏ ⵓⵙⵔⵓⵙ ⴷ ⵜⵏⴰⴼⵓⵜⵉⵏ ⵏ ⵉⵔⴳⴰⵣⵏ?',
      es: '¿Cuál es la política de cancelación y de servicio exclusivo masculino?',
      zh: '取消与改约政策以及男士专属服务规定是什么？',
      pt: 'Qual é a política de cancelamento e a regra de serviço exclusivo masculino?',
      de: 'Wie lautet die Stornierungsrichtlinie und die Regelung nur für Herren?',
      hi: 'रद्द करने की नीति और केवल पुरुषों की सेवा का नियम क्या है?',
    },
    answer: {
      ar: 'صالون بومليك مخصص للرجال فقط لضمان أقصى درجات الراحة والخصوصية. إذا تعذر عليك الحضور، يرجى إلغاء أو تعديل موعدك عبر «تتبع التذكرة» أو الواتساب قبل ساعة على الأقل لإتاحة الفرصة لزبناء آخرين في تارودانت.',
      fr: 'Le Salon Boumlik est exclusivement réservé aux hommes. En cas d’empêchement, merci d’annuler ou prévenir via « Suivi Ticket » ou WhatsApp au moins 1 heure avant l’horaire afin de libérer le fauteuil pour d’autres clients à Taroudant.',
      en: 'Salon Boumlik provides Men’s Services Only. If your plans change, please cancel or reschedule via Track Ticket or WhatsApp at least 1 hour ahead so another Taroudant client can book the slot.',
      amz: 'ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⵉⵥⵍⵉ ⵉ ⵉⵔⴳⴰⵣⵏ ⵖⴰⵙ. ⵉⵖ ⵓⵔ ⵜⵥⴹⵉⵕⴷ ⴰⴷ ⵜⴰⵙⴷ, ⵙⵙⵓⴼⵖ ⴰⵙⵔⵓⵙ ⵏⵏⴽ ⵙ « Suivi Ticket » ⵏⵖ ⵡⴰⵜⵙⴰⴱ 1 ⵜⵙⵔⴰⴳⵜ ⴷⴰⵜ.',
      es: 'Salon Boumlik ofrece servicios exclusivamente masculinos. Si no puedes asistir, cancela o reprograma al menos 1 hora antes mediante Seguimiento o WhatsApp.',
      zh: 'Salon Boumlik 仅提供男士专业理发服务。如行程有变，请至少提前 1 小时通过“追踪票据”或 WhatsApp 取消或改约，以便其他顾客预约。',
      pt: 'O Salon Boumlik dedica-se exclusivamente a serviços masculinos. Caso não possa comparecer, cancele ou reagende via Acompanhar Ticket ou WhatsApp com pelo menos 1 hora de antecedência.',
      de: 'Salon Boumlik bietet ausschließlich Herrenservices an. Falls Sie verhindert sind, stornieren oder verschieben Sie bitte mindestens 1 Stunde vorher über Ticket-Tracking oder WhatsApp.',
      hi: 'Salon Boumlik केवल पुरुषों की सेवाएँ प्रदान करता है। यदि आपकी योजना बदलती है, तो कृपया कम से कम 1 घंटे पहले टिकट ट्रैकिंग या WhatsApp के माध्यम से रद्द या रीशेड्यूल करें।',
    },
  },
];

export const FAQSection: React.FC = () => {
  const { lang } = useLanguage();
  const salonSettings = useSalonProfileSettings();
  const [activeCategory, setActiveCategory] = useState<FaqCategory>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  const visibleEntries = FAQ_ENTRIES.filter((entry) =>
    activeCategory === 'all' ? true : entry.category === activeCategory
  );

  const categories: { id: FaqCategory; label: string }[] = [
    {
      id: 'all',
      label: pickLang(lang, {
        ar: 'الكل',
        fr: 'Tout',
        amz: 'ⴰⴽⴽⵯ',
        en: 'All',
        es: 'Todo',
        zh: '全部',
        pt: 'Tudo',
        de: 'Alle',
        hi: 'सभी',
      }),
    },
    {
      id: 'booking',
      label: pickLang(lang, {
        ar: 'الحجز والمواعيد',
        fr: 'Réservation',
        amz: 'ⴰⵙⵔⵓⵙ',
        en: 'Booking',
        es: 'Reservas',
        zh: '预约',
        pt: 'Reservas',
        de: 'Buchung',
        hi: 'बुकिंग',
      }),
    },
    {
      id: 'services',
      label: pickLang(lang, {
        ar: 'الخدمات والأسعار',
        fr: 'Services & Tarifs',
        amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ',
        en: 'Services & Prices',
        es: 'Servicios',
        zh: '服务与价格',
        pt: 'Serviços & Preços',
        de: 'Leistungen & Preise',
        hi: 'सेवाएँ और मूल्य',
      }),
    },
    {
      id: 'policies',
      label: pickLang(lang, {
        ar: 'تارودانت والسياسات',
        fr: 'Taroudant & Règles',
        amz: 'ⵜⴰⵔⵓⴷⴰⵏⵜ ⴷ ⵉⵍⵓⴳⴰⵏ',
        en: 'Taroudant & Policies',
        es: 'Políticas',
        zh: '地址与规则',
        pt: 'Taroudant & Regras',
        de: 'Taroudant & Regeln',
        hi: 'तारूदांत और नियम',
      }),
    },
  ];

  const sectionUi = {
    kicker: pickLang(lang, {
      ar: 'الأسئلة الشائعة · تارودانت',
      fr: 'Questions Fréquentes · Taroudant',
      en: 'Frequently Asked Questions · Taroudant',
      amz: 'ⵉⵙⵇⵙⵉⵜⵏ ⵉⵜⵜⵓⵙⵇⵙⴰⵏ · ⵜⴰⵔⵓⴷⴰⵏⵜ',
      es: 'Preguntas Frecuentes · Taroudant',
      zh: '常见问题 · 塔鲁丹特',
      pt: 'Perguntas Frequentes · Taroudant',
      de: 'Häufige Fragen · Taroudant',
      hi: 'अक्सर पूछे जाने वाले प्रश्न · तारूदांत',
    }),
    title: pickLang(lang, {
      ar: 'كل ما تحتاج معرفته قبل زيارتك',
      fr: 'Réponses à Vos Questions',
      en: 'Answers Before Your Visit',
      amz: 'ⵉⵔⴰⵔⵏ ⵖⴼ ⵉⵙⵇⵙⵉⵜⵏ ⵏⵏⴽ',
      es: 'Respuestas a Tus Dudas',
      zh: '到店前常见解答',
      pt: 'Respostas Antes da Sua Visita',
      de: 'Antworten vor Ihrem Besuch',
      hi: 'आने से पहले आपके सवालों के जवाब',
    }),
    subtitle: pickLang(lang, {
      ar: 'معلومات دقيقة حول الحجز الفوري، الأسعار، الموقع بشارع بئر أنزران، وسياسات صالون بومليك.',
      fr: 'Tout savoir sur la réservation en ligne, les forfaits, l’accès Rue Bir Anzarane et nos règles.',
      en: 'Clear answers about booking, pricing combos, Rue Bir Anzarane access, and salon policies.',
      amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵖⴼ ⵓⵙⵔⵓⵙ, ⴰⵜⵉⴳ, ⴰⴷⵖⴰⵔ ⴳ ⴱⵉⵔ ⴰⵏⵣⴰⵔⴰⵏ ⴷ ⵉⵍⵓⴳⴰⵏ ⵏ ⵙⴰⵍⵓⵏ.',
      es: 'Todo sobre reservas, precios, ubicación en Rue Bir Anzarane y políticas del salón.',
      zh: '关于在线即时预约、套餐价格、Rue Bir Anzarane 地址及沙龙政策的准确说明。',
      pt: 'Tudo sobre reserva online, pacotes, acesso na Rue Bir Anzarane e regras do salão.',
      de: 'Alle Infos zu Online-Buchung, Paketen, Anfahrt Rue Bir Anzarane und Salonregeln.',
      hi: 'त्वरित बुकिंग, पैकेज दरों, Rue Bir Anzarane पते और सैलून नियमों की पूरी जानकारी।',
    }),
    ctaText: pickLang(lang, {
      ar: 'لديك سؤال إضافي؟ تواصل معنا مباشرة',
      fr: 'Une autre question ? Écrivez-nous sur WhatsApp',
      en: 'Still have a question? Message us directly',
      amz: 'ⵖⵓⵔⴽ ⴰⵙⵇⵙⵉ ⵢⴰⴹⵏ? ⴰⵣⵏ ⴰⵖ ⴳ ⵡⴰⵜⵙⴰⴱ',
      es: '¿Otra consulta? Escríbenos por WhatsApp',
      zh: '还有疑问？直接 WhatsApp 联系我们',
      pt: 'Ainda tem dúvidas? Escreva-nos no WhatsApp',
      de: 'Noch Fragen? Schreiben Sie uns direkt auf WhatsApp',
      hi: 'कोई और सवाल है? हमें सीधे WhatsApp करें',
    }),
  };

  return (
    <section
      id="faq"
      className="py-16 sm:py-20 bg-white dark:bg-[#08090C] text-slate-900 dark:text-white border-t border-slate-200 dark:border-zinc-900 transition-colors"
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <div className="inline-flex items-center justify-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
            <HelpCircle className="w-4 h-4 flex-shrink-0" />
            <span>{sectionUi.kicker}</span>
          </div>

          <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white font-display">
            {sectionUi.title}
          </h2>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
            {sectionUi.subtitle}
          </p>
        </div>

        {/* Interactive Category Tabs */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-zinc-900/90 border border-slate-200 dark:border-zinc-800 max-w-fit mx-auto">
          {categories.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setActiveCategory(cat.id);
                  setOpenId(null);
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-zinc-800 text-slate-950 dark:text-amber-300 shadow-xs ring-1 ring-slate-200 dark:ring-zinc-700'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Compact Accordion List */}
        <div className="divide-y divide-slate-200 dark:divide-zinc-800/90 rounded-3xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/90 overflow-hidden shadow-lg dark:shadow-2xl">
          {visibleEntries.map((item) => {
            const isExpanded = openId === item.id;
            const qText = item.question[lang] || item.question.fr;
            const aText = item.answer[lang] || item.answer.fr;
            const panelId = `faq-panel-${item.id}`;

            return (
              <div key={item.id} className="transition-colors">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={panelId}
                  onClick={() => setOpenId(isExpanded ? null : item.id)}
                  className="w-full min-h-[56px] px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-start hover:bg-slate-100/80 dark:hover:bg-zinc-900/60 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500"
                >
                  <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {qText}
                  </span>
                  <ChevronDown
                    className={`w-5 h-5 flex-shrink-0 transition-transform duration-200 ${
                      isExpanded
                        ? 'rotate-180 text-amber-600 dark:text-amber-400'
                        : 'text-slate-400 dark:text-zinc-500'
                    }`}
                  />
                </button>

                {isExpanded && (
                  <div
                    id={panelId}
                    className="px-5 sm:px-6 pb-5 pt-0.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-300 leading-relaxed"
                  >
                    {aText}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Quick Footer Bar inside FAQ */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 px-1 text-xs text-slate-600 dark:text-zinc-400">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <MapPin className="w-3.5 h-3.5 text-red-600 dark:text-red-400 flex-shrink-0" />
              <span>{SALON_INFO.city[lang] || 'Taroudant'}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CalendarCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <span>
                {pickLang(lang, {
                  ar: 'حجز فوري 6/7',
                  fr: 'Réservation 6j/7',
                  amz: 'ⴰⵙⵔⵓⵙ 6/7',
                  en: 'Instant Booking 6/7',
                  es: 'Reserva rápida 6/7',
                  zh: '每周6天即时预约',
                  pt: 'Reserva Imediata 6/7',
                  de: 'Sofortbuchung 6/7',
                  hi: 'सप्ताह में 6 दिन बुकिंग',
                })}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Scissors className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 flex-shrink-0" />
              <span>
                {pickLang(lang, {
                  ar: 'للرجال فقط',
                  fr: 'Hommes Uniquement',
                  amz: 'ⵉⵔⴳⴰⵣⵏ ⵖⴰⵙ',
                  en: "Men's Only",
                  es: 'Solo Hombres',
                  zh: '仅限男士',
                  pt: 'Apenas Homens',
                  de: 'Nur für Herren',
                  hi: 'केवल पुरुषों के लिए',
                })}
              </span>
            </span>
          </div>

          <a
            href={`https://wa.me/${normalizeSalonWhatsappDigits(salonSettings.salonWhatsapp)}?text=${encodeURIComponent(
              buildWhatsAppInquiryMessage({
                lang,
                requestType: 'inquiry',
                includeMessagePrompt: true,
              })
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="leading-tight text-center">{sectionUi.ctaText}</span>
          </a>
        </div>
      </div>
    </section>
  );
};
