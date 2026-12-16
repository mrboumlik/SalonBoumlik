import {
  Language,
  LocalizedTextMap,
  SelectedCartItem,
  PricingEngineResult,
  HairColorConfig,
  ServiceBundleRule,
  StandaloneNoWaitRule,
  ShopUpsellConfig,
  NoWaitSummary,
} from '../types';
import { pickLang } from './i18n';

export interface ServiceDefinition {
  id: string;
  name: LocalizedTextMap;
  category: 'haircut' | 'beard' | 'wash' | 'protein' | 'relaxing' | 'facial' | 'color';
  basePrice: number;
  durationMinutes: number;
  description: LocalizedTextMap;
  popular?: boolean;
  staffFavorite?: boolean;
}

export const BASE_SERVICES: ServiceDefinition[] = [
  {
    id: 'haircut',
    name: {
      fr: 'Coupe de Cheveux',
      ar: 'حسانة',
      en: 'Precision Haircut',
      amz: 'ⵜⴰⴽⵔⴹⴰ',
      es: 'Corte de pelo',
      zh: '精致男士剪发',
      pt: 'Corte de Cabelo',
      de: 'Präzisions-Haarschnitt',
      hi: 'प्रिसिजन हेयरकट',
    },
    category: 'haircut',
    basePrice: 25,
    durationMinutes: 30,
    popular: true,
    staffFavorite: true,
    description: {
      fr: 'Dégradé américain, ciseaux, fondu à blanc et finitions rasoir.',
      ar: 'تدريج عصري دقيق بالمقص والماكينة مع تحديد الحواف بالموس.',
      en: 'Master fade, scissor detailing, taper and crisp razor line-up.',
      amz: 'ⵜⴰⴽⵔⴹⴰ ⵜⴰⵎⴰⵜⵜⴰⵢⵜ ⵙ ⵓⵣⵣⴰⵔ ⴷ ⵜⵎⴰⴽⵉⵏⵜ.',
      es: 'Degradado profesional, tijeras, difuminado y acabado con navaja.',
      zh: '美式渐变、精细剪刀修剪、流畅过渡及剃刀修边。',
      pt: 'Degradê profissional, trabalho à tesoura, taper e acabamento à navalha.',
      de: 'Meister-Fade, Scherenarbeit, sauberer Übergang und Rasiermesser-Konturen.',
      hi: 'मास्टर फेड, कैंची डिटेलिंग, टेपर और शार्प रेज़र लाइन-अप।',
    },
  },
  {
    id: 'beard',
    name: {
      fr: 'Taille & Traçage Barbe',
      ar: 'طراساج اللحية',
      en: 'Beard Line-up & Styling',
      amz: 'ⴰⵙⵖⵍⵉ ⵏ ⵜⵎⴰⵔⵜ',
      es: 'Arreglo de barba',
      zh: '胡须修剪与轮廓造型',
      pt: 'Barba e Contorno',
      de: 'Bartschnitt & Konturen',
      hi: 'दाढ़ी ट्रिम और स्टाइलिंग',
    },
    category: 'beard',
    basePrice: 15,
    durationMinutes: 20,
    popular: true,
    staffFavorite: true,
    description: {
      fr: 'Sculptage au coupe-choux, serviette chaude et huile de soin.',
      ar: 'تحديد دقيق للحية بالموس الكلاسيكي، فوطة ساخنة وزيت مرطب.',
      en: 'Razor precision geometry, hot towel ritual and conditioning beard oil.',
      amz: 'ⴰⵙⵎⵙⴰⵙ ⵏ ⵜⵎⴰⵔⵜ ⵙ ⵓⵣⵣⴰⵔ ⴷ ⵣⵣⵉⵜ.',
      es: 'Perfilado con navaja tradicional, toalla caliente y aceite nutritivo.',
      zh: '直剃刀精细修型、热毛巾敷面与滋养护须油护理。',
      pt: 'Escultura à navalha tradicional, toalha quente e óleo hidratante.',
      de: 'Präzise Rasiermesser-Kontur, heißes Handtuch und pflegendes Bartöl.',
      hi: 'रेज़र से सटीक शेपिंग, गर्म तौलिया और पोषक बियर्ड ऑयल।',
    },
  },
  {
    id: 'wash',
    name: {
      fr: 'Lavage & Shampoing',
      ar: 'غسيل الشعر',
      en: 'Hair Wash & Scalp Care',
      amz: 'ⴰⵙⵉⵔⵉⴷ ⵏ ⵓⵣⵣⴰⵔ',
      es: 'Lavado de pelo',
      zh: '洗发与头皮护理',
      pt: 'Lavagem e Champô',
      de: 'Haarwäsche & Kopfmassage',
      hi: 'हेयर वॉश और स्कैल्प केयर',
    },
    category: 'wash',
    basePrice: 10,
    durationMinutes: 10,
    description: {
      fr: 'Shampoing purifiant avec massage revitalisant du cuir chevelu.',
      ar: 'غسيل منشط مع تدليك خفيف لفروة الرأس وإزالة الرواسب.',
      en: 'Invigorating scalp shampoo massage and refreshing hair wash.',
      amz: 'ⴰⵙⵉⵔⵉⴷ ⵏ ⵓⵣⵣⴰⵔ ⵙ ⵓⵎⴰⵙⴰⵊ.',
      es: 'Lavado purificante con masaje estimulante del cuero cabelludo.',
      zh: '深层净化洗发配合舒缓头皮按摩，焕活清爽。',
      pt: 'Champô purificante com massagem revigorante no couro cabeludo.',
      de: 'Reinigendes Shampoo mit belebender Kopfhautmassage.',
      hi: 'रिफ्रेशिंग शैम्पू और आरामदायक स्कैल्प मसाज।',
    },
  },
  {
    id: 'blowout',
    name: {
      fr: 'Brushing & Peinado',
      ar: 'تجفيف وتصفيف (Brushing)',
      en: 'Blowout & Styling',
      amz: 'ⴰⵙⴼⵍⵙ',
      es: 'Peinado',
      zh: '吹风定型与造型',
      pt: 'Brushing e Styling',
      de: 'Föhnen & Styling',
      hi: 'ब्लोआउट और स्टाइलिंग',
    },
    category: 'haircut',
    basePrice: 10,
    durationMinutes: 15,
    description: {
      fr: 'Séchage professionnel, mise en forme et cire coiffante texturisante.',
      ar: 'تجفيف هوائي احترافي، تثبيت وتصفيف بالواكس غير اللامع.',
      en: 'Professional blow-dry finish, volume sculpt and premium matte paste.',
      amz: 'ⴰⵙⴼⵍⵙ ⵏ ⵓⵣⵣⴰⵔ ⵙ ⵜⵎⴰⴽⵉⵏⵜ.',
      es: 'Secado profesional con volumen y fijación con cera mate.',
      zh: '专业吹风塑形，配合哑光质感发泥打造自然立体造型。',
      pt: 'Secagem profissional, volume modelado e cera mate texturizante.',
      de: 'Professionelles Föhnen, Volumenaufbau und matte Styling-Paste.',
      hi: 'प्रोफेशनल ब्लो-ड्राई, वॉल्यूम और प्रीमियम मैट वैक्स स्टाइलिंग।',
    },
  },
  {
    id: 'waxing',
    name: {
      fr: 'Épilation à la Cire',
      ar: 'إزالة الشعر بالشمع',
      en: 'Nose & Ear Waxing',
      amz: 'ⵜⴰⴷⴷⴰⴳⵜ',
      es: 'Depilación con cera',
      zh: '热蜡洁净护理（鼻/耳）',
      pt: 'Depilação a Cera',
      de: 'Warmwachs-Pflege',
      hi: 'नाक और कान वैक्सिंग',
    },
    category: 'facial',
    basePrice: 15,
    durationMinutes: 10,
    description: {
      fr: 'Nettoyage des poils indésirables (nez, oreilles, pommettes) à la cire tiède.',
      ar: 'إزالة شعر الأنف والأذنين والوجنتين بالشمع الدافئ بدقة وأمان.',
      en: 'Precise warm wax hygiene for nose, ear and cheek hair removal.',
      amz: 'ⵜⴰⴷⴷⴰⴳⵜ ⵏ ⵡⴰⵏⵣⴰⵔ ⴷ ⵉⵎⵣⴳⴰⵏ.',
      es: 'Eliminación higiénica del vello de nariz, orejas y pómulos.',
      zh: '使用温和热蜡安全洁净清理鼻腔、耳部及颧骨多余毛发。',
      pt: 'Remoção higiénica de pelos do nariz, orelhas e maçãs do rosto com cera morna.',
      de: 'Hygienische Warmwachs-Entfernung für Nase, Ohren und Wangen.',
      hi: 'नाक, कान और गालों के अनचाहे बालों की सुरक्षित गर्म वैक्स सफ़ाई।',
    },
  },
  {
    id: 'straightening',
    name: {
      fr: 'Défrisage / Alisado',
      ar: 'ترطيبة',
      en: 'Hair Straightening',
      amz: 'ⴰⵙⵎⵙⴰⵙ',
      es: 'Alisado',
      zh: '柔顺直发护理',
      pt: 'Alisamento Suave',
      de: 'Haarglättung',
      hi: 'हेयर स्ट्रेटनिंग',
    },
    category: 'relaxing',
    basePrice: 50,
    durationMinutes: 45,
    description: {
      fr: 'Soin relaxant doux pour assouplir les cheveux rebelles et frisés.',
      ar: 'جلسة ترطيبة آمنة لتليين الشعر المجعد وتسهيل تصفيفه بنعومة.',
      en: 'Gentle relaxing treatment to soften unruly curl patterns.',
      amz: 'ⴰⵙⵎⵙⴰⵙ ⵏ ⵓⵣⵣⴰⵔ ⵉⵇⵇⵓⵔⵏ.',
      es: 'Tratamiento alisador suave para cabello rebelde y rizado.',
      zh: '温和柔顺配方，抚平毛躁自然卷，让头发更易打理。',
      pt: 'Tratamento suavizante para disciplinar cabelos rebeldes e encaracolados.',
      de: 'Sanfte Glättungspflege für widerspenstiges und lockiges Haar.',
      hi: 'घुंघराले और रूखे बालों को मुलायम और सीधा बनाने का सुरक्षित ट्रीटमेंट।',
    },
  },
  {
    id: 'protein',
    name: {
      fr: 'Protéine ou Kératine',
      ar: 'بروتين أو كيراتين',
      en: 'Protein or Keratin Treatment',
      amz: 'ⴰⴱⵔⵓⵜⵉⵏ ⵏⵖ ⴽⵉⵔⴰⵜⵉⵏ',
      es: 'Proteína o Queratina',
      zh: '蛋白或角蛋白修护',
      pt: 'Proteína ou Queratina',
      de: 'Protein- oder Keratin-Kur',
      hi: 'प्रोटीन या केराटिन ट्रीटमेंट',
    },
    category: 'protein',
    basePrice: 200,
    durationMinutes: 90,
    popular: true,
    staffFavorite: true,
    description: {
      fr: 'Infusion de kératine et protéines naturelles brésiliennes sans formol.',
      ar: 'جلسة بروتين وكيراتين برازيلي أصلي لترميم ألياف الشعر وإعطائه لمعاناً.',
      en: 'Formaldehyde-free premium Brazilian keratin protein rebuilding infusion.',
      amz: 'ⴰⴱⵔⵓⵜⵉⵏ ⵏ ⵓⵣⵣⴰⵔ ⵉ ⵓⵙⵓⵊⵊⵉ ⴷ ⵓⵙⵎⵙⴰⵙ.',
      es: 'Infusión reparadora de queratina y proteínas sin formol.',
      zh: '无甲醛巴西天然角蛋白与蛋白质深层修护，赋予秀发持久柔顺光泽。',
      pt: 'Infusão reparadora de queratina brasileira e proteínas sem formol.',
      de: 'Formaldehydfreie brasilianische Keratin- und Protein-Aufbaukur.',
      hi: 'फॉर्मलडिहाइड-मुक्त प्रीमियम ब्राज़ीलियाई केराटिन और प्रोटीन रिपेयर थेरेपी।',
    },
  },
  {
    id: 'black-dye',
    name: {
      fr: 'Teinture Noire',
      ar: 'صباغة سوداء',
      en: 'Black Beard / Hair Dye',
      amz: 'ⴰⵚⴱⴱⴰⵖ ⴰⴱⵔⴽⴰⵏ',
      es: 'Tinte negro',
      zh: '自然黑染发/染须',
      pt: 'Pintura Preta',
      de: 'Schwarze Haar-/Bartfärbung',
      hi: 'ब्लैक हेयर / बियर्ड डाई',
    },
    category: 'color',
    basePrice: 25,
    durationMinutes: 20,
    description: {
      fr: 'Couverture immédiate et naturelle des cheveux ou poils blancs.',
      ar: 'تغطية طبيعية سريعة للشيب في شعر الرأس أو اللحية بمظهر جذاب.',
      en: 'Instant natural grey coverage for hair or beard with rich tone.',
      amz: 'ⴰⵚⴱⴱⴰⵖ ⵏ ⵛⵛⵉⴱ ⵙ ⵓⴱⵔⴽⴰⵏ.',
      es: 'Cobertura natural inmediata de canas para cabello o barba.',
      zh: '快速自然遮盖白发或白须，呈现饱满黑亮色泽。',
      pt: 'Cobertura natural imediata de cabelos ou barba brancos.',
      de: 'Sofortige natürliche Grauabdeckung für Haar oder Bart.',
      hi: 'सिर या दाढ़ी के सफेद बालों की तुरंत प्राकृतिक कवरेज।',
    },
  },
  {
    id: 'face-mask',
    name: {
      fr: 'Masque Visage Classique',
      ar: 'ماسك الوجه (العادي)',
      en: 'Classic Facial Mask',
      amz: 'ⴰⵎⴰⵙⴽ ⵏ ⵓⴷⵎ',
      es: 'Mascarilla facial',
      zh: '经典滋润面膜',
      pt: 'Máscara Facial Clássica',
      de: 'Klassische Gesichtsmaske',
      hi: 'क्लासिक फ़ेशियल मास्क',
    },
    category: 'facial',
    basePrice: 15,
    durationMinutes: 15,
    description: {
      fr: 'Masque apaisant et hydratant aux extraits naturels pour réveiller la peau.',
      ar: 'ماسك مغذي ومرطب للبشرة بمستخلصات طبيعية يمنحك انتعاشاً فورياً.',
      en: 'Nourishing hydrating natural mask to revive and smooth facial skin.',
      amz: 'ⴰⵎⴰⵙⴽ ⴰⵎⵏⵖⵓⴷ ⵉ ⵓⴷⵎ.',
      es: 'Mascarilla hidratante y calmante con extractos naturales.',
      zh: '天然植物精华保湿舒缓面膜，快速唤醒肌肤活力。',
      pt: 'Máscara nutritiva e hidratante com extratos naturais para revitalizar a pele.',
      de: 'Beruhigende Feuchtigkeitsmaske mit natürlichen Extrakten.',
      hi: 'त्वचा को ताज़गी और नमी देने वाला प्राकृतिक पोषक मास्क।',
    },
  },
  {
    id: 'black-mask',
    name: {
      fr: 'Masque Noir Purifiant',
      ar: 'الماسك الأسود (Black Mask)',
      en: 'Black Peel-off Mask',
      amz: 'ⴰⵎⴰⵙⴽ ⴰⴱⵔⴽⴰⵏ',
      es: 'Mascarilla negra',
      zh: '竹炭撕拉黑面膜',
      pt: 'Máscara Negra Purificante',
      de: 'Schwarze Peel-Off-Maske',
      hi: 'ब्लैक पील-ऑफ मास्क',
    },
    category: 'facial',
    basePrice: 10,
    durationMinutes: 15,
    description: {
      fr: 'Masque charbon actif pour extraire les points noirs et toxines.',
      ar: 'ماسك الفحم النشط لإزالة الرؤوس السوداء وتنقية المسام بعمق.',
      en: 'Activated charcoal peel-off mask to extract blackheads and toxins.',
      amz: 'ⴰⵎⴰⵙⴽ ⴰⴱⵔⴽⴰⵏ ⵉ ⵜⵉⴽⴽⵙⵜ ⵏ ⵜⵎⴰⵜⴰⵔⵉⵏ.',
      es: 'Mascarilla peel-off de carbón activo para puntos negros e impurezas.',
      zh: '活性炭黑面膜深层吸附黑头与毛孔油脂杂质。',
      pt: 'Máscara peel-off de carvão ativado para remover pontos negros e impurezas.',
      de: 'Aktivkohle-Peel-Off-Maske zur Tiefenreinigung gegen Mitesser.',
      hi: 'ब्लैकहेड्स और गंदगी निकालने वाला एक्टिवेटेड चारकोल पील-ऑफ मास्क।',
    },
  },
  {
    id: 'face-scrub',
    name: {
      fr: 'Gommage & Peeling Visage',
      ar: 'تقشير الوجه',
      en: 'Face Scrub & Peeling',
      amz: 'ⴰⵙⵉⵔⵉⴷ ⵏ ⵓⴷⵎ',
      es: 'Exfoliación facial',
      zh: '蒸汽面部磨砂去角质',
      pt: 'Esfoliação Facial a Vapor',
      de: 'Gesichtspeeling & Dampf',
      hi: 'फ़ेस स्क्रब और पीलिंग',
    },
    category: 'facial',
    basePrice: 40,
    durationMinutes: 25,
    popular: true,
    staffFavorite: true,
    description: {
      fr: 'Gommage exfoliant en profondeur à la vapeur chaude et serviette aromatique.',
      ar: 'جلسة تقشير عميق بالبخار الساخن مع إزالة الخلايا الميتة بالفوطة العطرية.',
      en: 'Deep steam exfoliation, scrub and warm aromatic towel refreshment.',
      amz: 'ⴰⵙⵉⵔⵉⴷ ⵏ ⵓⴷⵎ ⵙ ⵓⴱⵅⴰⵔ ⴷ ⵓⵙⵎⵙⴰⵙ.',
      es: 'Exfoliación profunda con vapor caliente y toalla aromática.',
      zh: '温热蒸汽深层去角质磨砂护理，配合香氛热毛巾焕新肌肤。',
      pt: 'Esfoliação profunda com vapor quente e toalha aromática.',
      de: 'Tiefenreinigendes Dampfpeeling mit wohltuendem warmem Handtuch.',
      hi: 'गर्म भाप के साथ गहरा फ़ेस स्क्रब और खुशबूदार तौलिया रिफ्रेशमेंट।',
    },
  },
  {
    id: 'hair-color',
    name: {
      fr: 'Coloration / Teinture aux Couleurs',
      ar: 'صباغة بالألوان',
      en: 'Color Dyeing',
      amz: 'ⴰⴽⵍⵓ ⵙ ⵉⴽⵯⵍⴰⵏ',
      es: 'Coloración y Tintes',
      zh: '潮流染发 / 挑染',
      pt: 'Coloração / Pintura',
      de: 'Haarfärbung & Strähnen',
      hi: 'हेयर कलर डाइंग',
    },
    category: 'color',
    basePrice: 150, // default tone grey/white
    durationMinutes: 100,
    description: {
      fr: 'Gris/Blanc (150 DH), Bleu/Rouge/Blond (100 DH), Marron/Jaune (50 DH) - Cheveux complets ou mèches.',
      ar: 'رمادي/أبيض (150 درهم)، أزرق/أحمر/أشقر (100 درهم)، بني/أصفر (50 درهم) - شعر كامل أو ميش.',
      en: 'Grey/White (150 DH), Blue/Red/Blonde (100 DH), Brown/Yellow (50 DH) - Full hair or highlights.',
      amz: 'ⴰⴽⵍⵓ ⵏ ⵓⵣⵣⴰⵔ: ⴰⵎⵍⵍⴰⵍ (150 DH), ⴰⵥⵕⵡⴰⵍ/ⴰⵣⴳⴳⵯⴰⵖ/ⴰⵛⵇⵇⴰⵔ (100 DH), ⴰⵎⴰⵔⵓ/ⴰⵡⵔⴰⵖ (50 DH).',
      es: 'Gris/Blanco (150 DH), Azul/Rojo/Rubio (100 DH), Castaño/Amarillo (50 DH) - Cabello completo o mechas.',
      zh: '灰/白 (150 DH)、蓝/红/金 (100 DH)、棕/黄 (50 DH) — 全染或挑染可选。',
      pt: 'Cinza/Branco (150 DH), Azul/Vermelho/Loiro (100 DH), Castanho/Amarelo (50 DH) — Completo ou madeixas.',
      de: 'Grau/Weiß (150 DH), Blau/Rot/Blond (100 DH), Braun/Gelb (50 DH) — Komplett oder Strähnen.',
      hi: 'ग्रे/व्हाइट (150 DH), ब्लू/रेड/ब्लॉन्ड (100 DH), ब्राउन/येलो (50 DH) — पूरा या हाइलाइट्स।',
    },
  },
];

export const COLOR_PRICES: Record<HairColorConfig['tone'], number> = {
  grey_white: 150,
  blue_red: 100,
  brown_blonde: 50,
};

export const COLOR_LABELS: Record<HairColorConfig['tone'], LocalizedTextMap> = {
  grey_white: {
    fr: 'Gris / Blanc',
    ar: 'رمادي / أبيض',
    en: 'Grey / White',
    amz: 'ⴰⵎⵍⵍⴰⵍ / ⴰⵎⵖⴷⴰⴷ',
    es: 'Gris / Blanco',
    zh: '高级灰 / 银白',
    pt: 'Cinza / Branco',
    de: 'Grau / Weiß',
    hi: 'ग्रे / सफेद',
  },
  blue_red: {
    fr: 'Bleu / Rouge / Blond',
    ar: 'أزرق / أحمر / أشقر',
    en: 'Blue / Red / Blonde',
    amz: 'ⴰⵥⵕⵡⴰⵍ / ⴰⵣⴳⴳⵯⴰⵖ / ⴰⵛⵇⵇⴰⵔ',
    es: 'Azul / Rojo / Rubio',
    zh: '潮蓝 / 酒红 / 金色',
    pt: 'Azul / Vermelho / Loiro',
    de: 'Blau / Rot / Blond',
    hi: 'ब्लू / रेड / ब्लॉन्ड',
  },
  brown_blonde: {
    fr: 'Marron / Jaune',
    ar: 'بني / أصفر',
    en: 'Brown / Yellow',
    amz: 'ⴰⵎⴰⵔⵓ / ⴰⵡⵔⴰⵖ',
    es: 'Castaño / Amarillo',
    zh: '自然棕 / 浅黄',
    pt: 'Castanho / Amarelo',
    de: 'Braun / Gelb',
    hi: 'ब्राउन / येलो',
  },
};

export const COVERAGE_LABELS: Record<HairColorConfig['coverage'], LocalizedTextMap> = {
  full: {
    fr: 'Cheveux complets',
    ar: 'شعر كامل',
    en: 'Full Hair',
    amz: 'ⵓⵣⵣⴰⵔ ⵉⵎⴷⴰⵏ',
    es: 'Cabello completo',
    zh: '全头染色',
    pt: 'Cabelo completo',
    de: 'Komplettes Haar',
    hi: 'पूरे बाल',
  },
  highlights: {
    fr: 'Mèches',
    ar: 'ميش خصلات',
    en: 'Highlights',
    amz: 'ⵜⵉⵎⵉⵛⵉⵏ',
    es: 'Mechas',
    zh: '局部挑染',
    pt: 'Madeixas',
    de: 'Strähnen',
    hi: 'हाइलाइट्स',
  },
};

export function resolveColorTierPricesMap(
  colorTierPrices?: Partial<Record<HairColorConfig['tone'], number>> | null
): Record<HairColorConfig['tone'], number> {
  const out: Record<HairColorConfig['tone'], number> = { ...COLOR_PRICES };
  if (colorTierPrices && typeof colorTierPrices === 'object') {
    (['grey_white', 'blue_red', 'brown_blonde'] as const).forEach((tone) => {
      const val = colorTierPrices[tone];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= 20000) {
        out[tone] = Math.round(val);
      }
    });
  }
  return out;
}

export const DEFAULT_STANDALONE_NO_WAIT_RULES: StandaloneNoWaitRule[] = [
  {
    serviceId: 'haircut',
    enabled: true,
    lockWhenStandalone: true,
    standaloneBasePriceMAD: 20,
    noWaitFeeMAD: 10,
    promoFinalPriceMAD: 30,
  },
  {
    serviceId: 'beard',
    enabled: true,
    lockWhenStandalone: true,
    standaloneBasePriceMAD: 15,
    noWaitFeeMAD: 10,
    promoFinalPriceMAD: 20,
  },
  {
    serviceId: 'face-mask',
    enabled: true,
    lockWhenStandalone: true,
    standaloneBasePriceMAD: 15,
    noWaitFeeMAD: 10,
    promoFinalPriceMAD: 20,
  },
  {
    serviceId: 'blowout',
    enabled: true,
    lockWhenStandalone: true,
    standaloneBasePriceMAD: 10,
    noWaitFeeMAD: 10,
    promoFinalPriceMAD: 20,
  },
  {
    serviceId: 'black-mask',
    enabled: true,
    lockWhenStandalone: true,
    standaloneBasePriceMAD: 10,
    noWaitFeeMAD: 10,
    promoFinalPriceMAD: 20,
  },
];

export const DEFAULT_UPSELL_CONFIG: ShopUpsellConfig = {
  haircutBeardUpsellEnabled: true,
  proteinFreeHaircutEnabled: true,
  proteinGiftSwapServiceIds: ['beard', 'wash', 'black-mask', 'face-mask'],
};

export interface PricingInput {
  selectedIds: string[];
  colorConfig?: HairColorConfig;
  proteinPrice?: number;
  lang?: Language;
  effectiveServicePrices?: Record<string, number>;
  colorTierPrices?: Partial<Record<HairColorConfig['tone'], number>>;
  hairColorLockedBySpecialRule?: boolean;
  specialRuleLabel?: string;
  hiddenServiceIds?: string[];
  serviceBundles?: ServiceBundleRule[];
  standaloneNoWaitRules?: StandaloneNoWaitRule[];
  noWaitRequested?: boolean;
  proteinGiftServiceId?: string | null;
}

export function resolveDisplayServicePrice(
  serviceId: string,
  effectiveServicePrices?: Record<string, number>,
  colorConfig: HairColorConfig = { tone: 'grey_white', coverage: 'full' },
  proteinPrice = 200,
  colorTierPrices?: Partial<Record<HairColorConfig['tone'], number>>,
  hairColorLockedBySpecialRule = false
): number {
  const serviceDef = BASE_SERVICES.find((s) => s.id === serviceId);
  const fallback = serviceDef?.basePrice ?? 0;
  const override = effectiveServicePrices?.[serviceId];
  const hasOverride = typeof override === 'number' && Number.isFinite(override) && override >= 0;
  const cleanOverride = hasOverride ? Math.round(override) : fallback;

  if (serviceId === 'protein') {
    if (hasOverride && cleanOverride !== 200) {
      return cleanOverride;
    }
    return typeof proteinPrice === 'number' && Number.isFinite(proteinPrice) && proteinPrice >= 0
      ? Math.round(proteinPrice)
      : 200;
  }

  if (serviceId === 'hair-color') {
    if (hairColorLockedBySpecialRule && hasOverride) {
      return cleanOverride;
    }
    if (colorTierPrices) {
      const resolvedTiers = resolveColorTierPricesMap(colorTierPrices);
      return resolvedTiers[colorConfig.tone] ?? COLOR_PRICES[colorConfig.tone] ?? 150;
    }
    if (hasOverride && cleanOverride !== 150) {
      return cleanOverride;
    }
    const tonePrice = COLOR_PRICES[colorConfig.tone];
    return typeof tonePrice === 'number' && Number.isFinite(tonePrice) ? tonePrice : 150;
  }

  return cleanOverride;
}

/**
 * Advanced Dynamic Pricing & Discount Engine
 * Evaluates hidden services, configurable service bundles, premium overrides, and yields exact savings.
 */
export function calculateCartPricing({
  selectedIds,
  colorConfig = { tone: 'grey_white', coverage: 'full' },
  proteinPrice = 200,
  lang = 'fr',
  effectiveServicePrices,
  colorTierPrices,
  hairColorLockedBySpecialRule = false,
  specialRuleLabel,
  hiddenServiceIds = [],
  serviceBundles,
  standaloneNoWaitRules,
  noWaitRequested = true,
  proteinGiftServiceId = 'haircut',
}: PricingInput): PricingEngineResult {
  const hiddenSet = new Set(hiddenServiceIds || []);
  const visibleSelectedIds = Array.from(
    new Set((selectedIds || []).filter((id) => Boolean(id) && !hiddenSet.has(id)))
  );

  const items: SelectedCartItem[] = [];
  const discountsBreakdown: { title: string; savedMAD: number }[] = [];
  const overridesApplied: string[] = [];
  let comboApplied: string | undefined = undefined;
  let noWaitSummary: NoWaitSummary | undefined = undefined;

  if (specialRuleLabel) {
    overridesApplied.push(specialRuleLabel);
  }

  // 1. Build base items with effective single-service prices
  for (const id of visibleSelectedIds) {
    const serviceDef = BASE_SERVICES.find((s) => s.id === id);
    if (!serviceDef) continue;

    const localizedName = pickLang(lang, serviceDef.name);
    const orig = resolveDisplayServicePrice(
      id,
      effectiveServicePrices,
      colorConfig,
      proteinPrice,
      colorTierPrices,
      hairColorLockedBySpecialRule
    );
    let discountStr: string | undefined = undefined;

    if (id === 'hair-color') {
      const toneLabel = pickLang(lang, COLOR_LABELS[colorConfig.tone]);
      const covLabel = pickLang(lang, COVERAGE_LABELS[colorConfig.coverage]);
      discountStr = `${toneLabel} (${covLabel})`;
    }

    items.push({
      serviceId: id,
      name: localizedName,
      category: serviceDef.category,
      originalPrice: orig,
      finalPrice: orig,
      discountApplied: discountStr,
      colorConfig: id === 'hair-color' ? colorConfig : undefined,
      proteinOption: id === 'protein' ? `${orig} MAD` : undefined,
    });
  }

  const findItem = (id: string) => items.find((it) => it.serviceId === id);

  // 1.5 Apply complimentary protein gift (haircut or swapped gift service -> 0 MAD)
  const hasProtein = visibleSelectedIds.includes('protein');
  const consumedGiftServiceId =
    hasProtein &&
    proteinGiftServiceId &&
    proteinGiftServiceId !== 'removed' &&
    proteinGiftServiceId !== 'haircut' &&
    visibleSelectedIds.includes(proteinGiftServiceId)
      ? proteinGiftServiceId
      : null;

  if (!specialRuleLabel && consumedGiftServiceId) {
    const giftItem = findItem(consumedGiftServiceId);
    if (giftItem && giftItem.finalPrice > 0) {
      const saved = giftItem.finalPrice;
      giftItem.finalPrice = 0;
      giftItem.isComplimentaryGift = true;
      giftItem.discountApplied = pickLang(lang, {
        ar: '🎁 مجاناً (فابور) مع البروتين',
        fr: '🎁 Offert avec Protéine',
        amz: '🎁 ⴼⴰⴱⵓⵔ ⵙ ⵓⴱⵔⵓⵜⵉⵏ',
        en: '🎁 Free with Protein',
        es: '🎁 Gratis con Proteína',
        zh: '🎁 做蛋白护理免费赠送',
        pt: '🎁 Oferta com Proteína',
        de: '🎁 Gratis zur Protein-Kur',
        hi: '🎁 प्रोटीन के साथ मुफ़्त',
      });
      overridesApplied.push(giftItem.discountApplied);
      discountsBreakdown.push({
        title: pickLang(lang, {
          ar: `تخفيض تلقائي — ${giftItem.name} مجانية مع البروتين`,
          fr: `Remise automatique — ${giftItem.name} offert`,
          amz: `ⴰⵙⵙⵏⵇⵙ — ${giftItem.name} ⴼⴰⴱⵓⵔ`,
          en: `Automatic discount — Free ${giftItem.name}`,
          es: `Descuento automático — ${giftItem.name} gratis`,
          zh: `自动优惠 — ${giftItem.name}随蛋白护理免费`,
          pt: `Desconto automático — ${giftItem.name} grátis`,
          de: `Automatischer Rabatt — ${giftItem.name} gratis`,
          hi: `ऑटो छूट — ${giftItem.name} प्रोटीन के साथ मुफ़्त`,
        }),
        savedMAD: saved,
      });
    }
  }

  // 2. Apply Bundles & Overrides (when no special Eid/day pricing rule locks rates)
  if (!specialRuleLabel && items.length >= 2) {
    const useBundlesList: ServiceBundleRule[] =
      serviceBundles !== undefined
        ? serviceBundles
        : [
            {
              id: 'bundle-haircut-protein',
              labelAr: 'باقة حسانة مجانية (فابور) + بروتين',
              labelFr: 'Coupe offerte + Protéine',
              labelEn: 'Free Haircut + Protein',
              serviceIds: ['haircut', 'protein'],
              bundlePriceMAD: 200,
              active: true,
            },
            {
              id: 'bundle-haircut-straightening',
              labelAr: 'باقة حسانة + ترطيبة',
              labelFr: 'Pack Coupe + Défrisage',
              labelEn: 'Haircut + Straightening Pack',
              serviceIds: ['haircut', 'straightening'],
              bundlePriceMAD: 65,
              active: true,
            },
            {
              id: 'bundle-haircut-beard',
              labelAr: 'باقة حسانة + طراساج اللحية',
              labelFr: 'Pack Coupe + Barbe',
              labelEn: 'Haircut + Beard Pack',
              serviceIds: ['haircut', 'beard'],
              bundlePriceMAD: 35,
              active: true,
            },
            {
              id: 'bundle-haircut-wash',
              labelAr: 'باقة حسانة + غسيل الشعر',
              labelFr: 'Pack Coupe + Lavage',
              labelEn: 'Haircut + Wash Pack',
              serviceIds: ['haircut', 'wash'],
              bundlePriceMAD: 30,
              active: true,
            },
            {
              id: 'bundle-haircut-waxing',
              labelAr: 'باقة حسانة + الشمع',
              labelFr: 'Pack Coupe + Cire',
              labelEn: 'Haircut + Waxing Pack',
              serviceIds: ['haircut', 'waxing'],
              bundlePriceMAD: 35,
              active: true,
            },
            {
              id: 'bundle-haircut-blowout',
              labelAr: 'باقة حسانة + سوشوار',
              labelFr: 'Pack Coupe + Brushing',
              labelEn: 'Haircut + Blowout Pack',
              serviceIds: ['haircut', 'blowout'],
              bundlePriceMAD: 30,
              active: true,
            },
          ];

    const selectedSet = new Set(items.map((it) => it.serviceId));
    const consumedServiceIds = new Set<string>(
      consumedGiftServiceId ? [consumedGiftServiceId] : []
    );
    const activeMatchingBundles = useBundlesList
      .filter(
        (b) =>
          b.active !== false &&
          Array.isArray(b.serviceIds) &&
          b.serviceIds.length >= 2 &&
          b.serviceIds.every((sid) => selectedSet.has(sid))
      )
      .map((b) => {
        const standaloneSum = b.serviceIds.reduce((sum, sid) => {
          return sum + (findItem(sid)?.originalPrice || 0);
        }, 0);
        let targetBundlePrice = Math.max(0, Math.round(Number(b.bundlePriceMAD) || 0));
        // Free-haircut protein pack scales with selected protein tier (200/250/300 MAD) instead of discounting protein itself
        if (b.id === 'bundle-haircut-protein' && targetBundlePrice === 200) {
          const proteinItem = findItem('protein');
          if (proteinItem && proteinItem.originalPrice > 200) {
            targetBundlePrice = proteinItem.originalPrice;
          }
        }
        const potentialSaving = standaloneSum - targetBundlePrice;
        return {
          bundle: b,
          standaloneSum,
          targetBundlePrice,
          potentialSaving,
        };
      })
      .filter((x) => x.potentialSaving > 0)
      .sort((a, b) => {
        if (b.bundle.serviceIds.length !== a.bundle.serviceIds.length) {
          return b.bundle.serviceIds.length - a.bundle.serviceIds.length;
        }
        return b.potentialSaving - a.potentialSaving;
      });

    let haircutDiscountedByPrimaryBundle = false;

    for (const match of activeMatchingBundles) {
      const { bundle, potentialSaving, targetBundlePrice } = match;
      // Skip bundle-haircut-protein if client explicitly removed or swapped the free haircut
      if (
        bundle.id === 'bundle-haircut-protein' &&
        hasProtein &&
        proteinGiftServiceId !== 'haircut'
      ) {
        continue;
      }

      const nonHaircutIds = bundle.serviceIds.filter((sid) => sid !== 'haircut');
      const includesHaircut = bundle.serviceIds.includes('haircut');

      // Non-haircut item in this bundle must not already be consumed by an earlier bundle or swapped gift
      const nonHaircutConflict = nonHaircutIds.some((sid) => consumedServiceIds.has(sid));
      if (nonHaircutConflict) continue;
      if (!includesHaircut && bundle.serviceIds.some((sid) => consumedServiceIds.has(sid))) {
        continue;
      }

      const haircutItem = includesHaircut ? findItem('haircut') : undefined;
      let savingLeft = potentialSaving;

      // 1) If haircut hasn't already absorbed a primary bundle, take from haircut first unless secondary add-on
      if (
        includesHaircut &&
        haircutItem &&
        !haircutDiscountedByPrimaryBundle &&
        ['protein', 'straightening', 'beard'].some((p) => nonHaircutIds.includes(p))
      ) {
        const deduct = Math.min(haircutItem.finalPrice, savingLeft);
        if (deduct > 0) {
          haircutItem.finalPrice -= deduct;
          savingLeft -= deduct;
          haircutDiscountedByPrimaryBundle = true;
          if (bundle.id === 'bundle-haircut-protein' && haircutItem.finalPrice === 0) {
            haircutItem.isComplimentaryGift = true;
          }
          const lbl = pickLang(lang, {
            ar: bundle.labelAr,
            fr: bundle.labelFr || bundle.labelAr,
            en: bundle.labelEn || bundle.labelFr || bundle.labelAr,
            amz: bundle.labelAmz || bundle.labelAr,
            es: bundle.labelEs || bundle.labelEn || bundle.labelFr || bundle.labelAr,
            zh: bundle.labelZh || bundle.labelEn || bundle.labelFr || bundle.labelAr,
            pt: bundle.labelPt || bundle.labelEn || bundle.labelFr || bundle.labelAr,
            de: bundle.labelDe || bundle.labelEn || bundle.labelFr || bundle.labelAr,
            hi: bundle.labelHi || bundle.labelEn || bundle.labelFr || bundle.labelAr,
          });
          haircutItem.discountApplied =
            bundle.id === 'bundle-haircut-protein' && haircutItem.finalPrice === 0
              ? pickLang(lang, {
                  ar: '🎁 حسانة مجانية (فابور) مع البروتين',
                  fr: '🎁 Coupe offerte avec Protéine',
                  amz: '🎁 ⵜⴰⴽⵔⴹⴰ ⴼⴰⴱⵓⵔ ⵙ ⵓⴱⵔⵓⵜⵉⵏ',
                  en: '🎁 Free Haircut with Protein',
                  es: '🎁 Corte gratis con Proteína',
                  zh: '🎁 蛋白护理免费赠剪发',
                  pt: '🎁 Corte grátis com Proteína',
                  de: '🎁 Haarschnitt gratis zu Protein',
                  hi: '🎁 प्रोटीन के साथ मुफ़्त हेयरकट',
                })
              : `${lbl} (${targetBundlePrice} MAD)`;
        }
      }

      // 2) Deduct any remaining saving from the non-haircut partner services in this bundle
      if (savingLeft > 0) {
        for (const sid of nonHaircutIds) {
          if (savingLeft <= 0) break;
          const targetItem = findItem(sid);
          if (!targetItem || targetItem.finalPrice <= 0) continue;
          const deduct = Math.min(targetItem.finalPrice, savingLeft);
          targetItem.finalPrice -= deduct;
          savingLeft -= deduct;
          const lbl = pickLang(lang, {
            ar: bundle.labelAr,
            fr: bundle.labelFr || bundle.labelAr,
            en: bundle.labelEn || bundle.labelFr || bundle.labelAr,
            amz: bundle.labelAmz || bundle.labelAr,
            es: bundle.labelEs || bundle.labelEn || bundle.labelFr || bundle.labelAr,
            zh: bundle.labelZh || bundle.labelEn || bundle.labelFr || bundle.labelAr,
            pt: bundle.labelPt || bundle.labelEn || bundle.labelFr || bundle.labelAr,
            de: bundle.labelDe || bundle.labelEn || bundle.labelFr || bundle.labelAr,
            hi: bundle.labelHi || bundle.labelEn || bundle.labelFr || bundle.labelAr,
          });
          if (!targetItem.discountApplied) {
            targetItem.discountApplied = `${lbl} (\u200E-${deduct} MAD\u200E)`;
          }
        }
      }

      // 3) If haircut wasn't discounted yet and saving still remains
      if (savingLeft > 0 && includesHaircut && haircutItem && haircutItem.finalPrice > 0) {
        const deduct = Math.min(haircutItem.finalPrice, savingLeft);
        haircutItem.finalPrice -= deduct;
        savingLeft -= deduct;
        haircutDiscountedByPrimaryBundle = true;
        const lbl = pickLang(lang, {
          ar: bundle.labelAr,
          fr: bundle.labelFr || bundle.labelAr,
          en: bundle.labelEn || bundle.labelFr || bundle.labelAr,
          amz: bundle.labelAmz || bundle.labelAr,
          es: bundle.labelEs || bundle.labelEn || bundle.labelFr || bundle.labelAr,
          zh: bundle.labelZh || bundle.labelEn || bundle.labelFr || bundle.labelAr,
          pt: bundle.labelPt || bundle.labelEn || bundle.labelFr || bundle.labelAr,
          de: bundle.labelDe || bundle.labelEn || bundle.labelFr || bundle.labelAr,
          hi: bundle.labelHi || bundle.labelEn || bundle.labelFr || bundle.labelAr,
        });
        if (!haircutItem.discountApplied) {
          haircutItem.discountApplied = `${lbl} (\u200E-${deduct} MAD\u200E)`;
        }
      }

      const actualSaved = potentialSaving - savingLeft;
      if (actualSaved > 0) {
        nonHaircutIds.forEach((sid) => consumedServiceIds.add(sid));
        if (!includesHaircut) {
          bundle.serviceIds.forEach((sid) => consumedServiceIds.add(sid));
        }

        const bundleDisplay = pickLang(lang, {
          ar: bundle.labelAr,
          fr: bundle.labelFr || bundle.labelAr,
          en: bundle.labelEn || bundle.labelFr || bundle.labelAr,
          amz: bundle.labelAmz || bundle.labelAr,
          es: bundle.labelEs || bundle.labelEn || bundle.labelFr || bundle.labelAr,
          zh: bundle.labelZh || bundle.labelEn || bundle.labelFr || bundle.labelAr,
          pt: bundle.labelPt || bundle.labelEn || bundle.labelFr || bundle.labelAr,
          de: bundle.labelDe || bundle.labelEn || bundle.labelFr || bundle.labelAr,
          hi: bundle.labelHi || bundle.labelEn || bundle.labelFr || bundle.labelAr,
        });

        if (!comboApplied) {
          comboApplied = `${bundleDisplay} (${targetBundlePrice} MAD)`;
        }
        overridesApplied.push(bundleDisplay);
        discountsBreakdown.push({
          title: pickLang(lang, {
            ar: `تخفيض تلقائي — ${bundleDisplay}`,
            fr: `Remise automatique — ${bundleDisplay}`,
            amz: `ⴰⵙⵙⵏⵇⵙ — ${bundleDisplay}`,
            en: `Automatic discount — ${bundleDisplay}`,
            es: `Descuento automático — ${bundleDisplay}`,
            zh: `自动优惠 — ${bundleDisplay}`,
            pt: `Desconto automático — ${bundleDisplay}`,
            de: `Automatischer Rabatt — ${bundleDisplay}`,
            hi: `ऑटो छूट — ${bundleDisplay}`,
          }),
          savedMAD: actualSaved,
        });
      }
    }

    // Special grey/white hair-color haircut reduction when haircut isn't already reduced further
    const haircutItem = findItem('haircut');
    const hasColor = selectedSet.has('hair-color');
    if (
      haircutItem &&
      hasColor &&
      colorConfig.tone === 'grey_white' &&
      haircutItem.finalPrice > 15 &&
      !haircutDiscountedByPrimaryBundle
    ) {
      const saved = haircutItem.finalPrice - 15;
      haircutItem.finalPrice = 15;
      haircutItem.discountApplied = pickLang(lang, {
        ar: 'تخفيض مع الصباغة البيضاء/الرمادية (15 MAD)',
        fr: 'Tarif réduit avec Coloration Grise (15 MAD)',
        amz: 'ⴰⵙⵙⵏⵇⵙ ⵙ ⵓⴽⵍⵓ ⵓⵎⵍⵉⵍ (15 MAD)',
        en: 'Discount with Grey/White Color (15 MAD)',
        es: 'Descuento con Color Gris/Blanco (15 MAD)',
        zh: '灰/白染发套餐剪发特惠 (15 MAD)',
        pt: 'Desconto com Coloração Cinza/Branco (15 MAD)',
        de: 'Rabatt bei Grau/Weiß-Färbung (15 MAD)',
        hi: 'ग्रे/व्हाइट कलर के साथ छूट (15 MAD)',
      });
      overridesApplied.push('Grey/White Color Override: Haircut 15 MAD');
      discountsBreakdown.push({
        title: pickLang(lang, {
          ar: `تخفيض تلقائي — الحسانة مع الصباغة الرمادية`,
          fr: `Remise automatique — Coupe avec Coloration Grise`,
          amz: `ⴰⵙⵙⵏⵇⵙ ⵏ ⵜⴽⵔⴹⴰ ⵙ ⵓⴽⵍⵓ`,
          en: `Automatic discount — Haircut with Grey Color`,
          es: `Descuento automático — Corte con Tinte Gris`,
          zh: `自动优惠 — 灰白染发套餐剪发`,
          pt: `Desconto automático — Corte com Coloração Cinza`,
          de: `Automatischer Rabatt — Haarschnitt mit Graufärbung`,
          hi: `ऑटो छूट — ग्रे कलर के साथ हेयरकट`,
        }),
        savedMAD: saved,
      });
    }
  }

  // 3. Apply Standalone Mandatory "موعد دون انتظار" (+10 MAD) & Standalone Auto-Discounts
  if (!specialRuleLabel && items.length === 1) {
    const singleItem = items[0];
    const activeNoWaitRules =
      standaloneNoWaitRules && standaloneNoWaitRules.length > 0
        ? standaloneNoWaitRules
        : DEFAULT_STANDALONE_NO_WAIT_RULES;
    const rule = activeNoWaitRules.find((r) => r.serviceId === singleItem.serviceId);

    if (rule && rule.enabled) {
      const feeMAD = Math.max(0, Math.round(Number(rule.noWaitFeeMAD) || 0));
      const basePrice =
        typeof rule.standaloneBasePriceMAD === 'number' &&
        Number.isFinite(rule.standaloneBasePriceMAD) &&
        rule.standaloneBasePriceMAD >= 0
          ? Math.round(rule.standaloneBasePriceMAD)
          : singleItem.originalPrice;

      // Sync singleItem baseline price with configured standalone base rate
      singleItem.originalPrice = basePrice;
      singleItem.finalPrice = basePrice;

      const isLocked = rule.lockWhenStandalone !== false;
      const applyFeeNow = isLocked ? true : Boolean(noWaitRequested);
      const preDiscountSum = applyFeeNow ? basePrice + feeMAD : basePrice;

      const hasPromoTarget =
        applyFeeNow &&
        typeof rule.promoFinalPriceMAD === 'number' &&
        Number.isFinite(rule.promoFinalPriceMAD) &&
        rule.promoFinalPriceMAD >= 0 &&
        rule.promoFinalPriceMAD < preDiscountSum;

      const targetFinal = hasPromoTarget
        ? Math.round(Number(rule.promoFinalPriceMAD))
        : preDiscountSum;
      const autoDiscountMAD = Math.max(0, preDiscountSum - targetFinal);

      if (applyFeeNow && feeMAD > 0) {
        let feeFinalPrice = feeMAD;
        if (autoDiscountMAD > 0) {
          const fromService = Math.min(singleItem.finalPrice, autoDiscountMAD);
          singleItem.finalPrice -= fromService;
          const remaining = autoDiscountMAD - fromService;
          if (remaining > 0) {
            feeFinalPrice = Math.max(0, feeMAD - remaining);
          }
          singleItem.discountApplied = pickLang(lang, {
            ar: `تخفيض تلقائي (\u200E-${autoDiscountMAD} MAD\u200E)`,
            fr: `Remise automatique (-${autoDiscountMAD} MAD)`,
            amz: `ⴰⵙⵙⵏⵇⵙ (-${autoDiscountMAD} MAD)`,
            en: `Automatic discount (-${autoDiscountMAD} MAD)`,
            es: `Descuento automático (-${autoDiscountMAD} MAD)`,
            zh: `自动优惠 (-${autoDiscountMAD} MAD)`,
            pt: `Desconto automático (-${autoDiscountMAD} MAD)`,
            de: `Automatischer Rabatt (-${autoDiscountMAD} MAD)`,
            hi: `ऑटो छूट (-${autoDiscountMAD} MAD)`,
          });
          discountsBreakdown.push({
            title: pickLang(lang, {
              ar: `تخفيض تلقائي (${singleItem.name} دون انتظار)`,
              fr: `Remise automatique (${singleItem.name} sans attente)`,
              amz: `ⴰⵙⵙⵏⵇⵙ (${singleItem.name})`,
              en: `Automatic discount (${singleItem.name} priority)`,
              es: `Descuento automático (${singleItem.name})`,
              zh: `自动优惠 (${singleItem.name} 优先预约)`,
              pt: `Desconto automático (${singleItem.name} sem espera)`,
              de: `Automatischer Rabatt (${singleItem.name} Priorität)`,
              hi: `ऑटो छूट (${singleItem.name} प्राथमिकता)`,
            }),
            savedMAD: autoDiscountMAD,
          });
        }

        const feeNameAr = isLocked ? 'موعد دون انتظار (إلزامي)' : 'موعد دون انتظار (أولوية)';
        const feeNameFr = isLocked ? 'Rendez-vous Sans Attente (Obligatoire)' : 'Rendez-vous Sans Attente';
        const feeNameEn = isLocked ? 'No-Wait Priority (Mandatory)' : 'No-Wait Priority';

        items.push({
          serviceId: 'no-wait-fee',
          name: pickLang(lang, {
            ar: feeNameAr,
            fr: feeNameFr,
            amz: 'ⴰⵙⵉⵀⵍ ⴱⵍⴰ ⴰⵇⵇⵍ',
            en: feeNameEn,
            es: isLocked ? 'Cita Sin Espera (Obligatoria)' : 'Cita Sin Espera',
            zh: isLocked ? '免等待优先预约（必选）' : '免等待优先预约',
            pt: isLocked ? 'Atendimento Sem Espera (Obrigatório)' : 'Atendimento Sem Espera',
            de: isLocked ? 'Priorität ohne Wartezeit (Pflicht)' : 'Priorität ohne Wartezeit',
            hi: isLocked ? 'बिना प्रतीक्षा प्राथमिकता (अनिवार्य)' : 'बिना प्रतीक्षा प्राथमिकता',
          }),
          category: 'priority',
          originalPrice: feeMAD,
          finalPrice: feeFinalPrice,
          isLockedNoWaitFee: true,
          discountApplied: isLocked
            ? pickLang(lang, {
                ar: 'مفعل تلقائياً ومقفل للخدمة الفردية',
                fr: 'Activé et verrouillé pour prestation seule',
                amz: 'ⵉⵜⵜⵓⵙⴽⵔ ⵉ ⵜⵡⵓⵔⵉ ⵜⴰⵢⵉⵡⵏⵜ',
                en: 'Auto-enabled & locked for single service',
                es: 'Activado y bloqueado para servicio único',
                zh: '单项服务已自动启用并锁定',
                pt: 'Ativado e bloqueado para serviço único',
                de: 'Für Einzelleistung automatisch aktiviert',
                hi: 'एकल सेवा के लिए स्वचालित रूप से सक्रिय',
              })
            : undefined,
        });

        overridesApplied.push(feeNameAr);
        noWaitSummary = {
          applied: true,
          locked: isLocked,
          canClientToggle: !isLocked,
          serviceId: singleItem.serviceId,
          feeMAD,
          autoDiscountMAD,
          promoFinalPriceMAD: targetFinal,
          labelAr: feeNameAr,
          labelFr: feeNameFr,
          labelEn: feeNameEn,
        };
      } else {
        noWaitSummary = {
          applied: false,
          locked: false,
          canClientToggle: !isLocked,
          serviceId: singleItem.serviceId,
          feeMAD,
          autoDiscountMAD: 0,
          promoFinalPriceMAD: targetFinal,
          labelAr: 'موعد دون انتظار',
          labelFr: 'Rendez-vous Sans Attente',
          labelEn: 'No-Wait Priority',
        };
      }
    }
  }

  const originalSubtotal = items.reduce((sum, item) => sum + item.originalPrice, 0);
  const finalTotal = items.reduce((sum, item) => sum + item.finalPrice, 0);
  const totalSavings = Math.max(0, originalSubtotal - finalTotal);

  return {
    items,
    originalSubtotal,
    finalTotal,
    totalSavings,
    comboApplied,
    overridesApplied,
    discountsBreakdown,
    noWaitSummary,
  };
}

export function getGiftLabel(lang: Language = 'ar'): string {
  return pickLang(lang, {
    ar: 'هدية',
    fr: 'Offert',
    en: 'Gift',
    amz: 'ⵜⵉⴽⴽⵉ',
    es: 'Regalo',
    zh: '赠送',
    pt: 'Oferta',
    de: 'Gratis',
    hi: 'उपहार',
  });
}

export function formatServicePriceLabel(
  priceMAD: number,
  lang: Language = 'ar',
  unit = 'DH'
): string {
  const clean = Math.round(Number(priceMAD) || 0);
  if (clean <= 0) {
    return getGiftLabel(lang);
  }
  return `${clean} ${unit}`;
}


