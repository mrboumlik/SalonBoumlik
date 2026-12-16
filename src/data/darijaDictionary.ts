import { Language } from '../types';

export interface DarijaServiceKeywordGroup {
  id: string;
  terms: string[];
  matchNames: string[];
}

export interface DarijaWeekdayDef {
  weekday: number; // 0 = Sun, 1 = Mon, ... 6 = Sat
  terms: string[];
}

/**
 * Comprehensive Moroccan Darija, Arabic & Arabizi vocabulary & intent dictionary
 * for Salon Boumlik Smart Assistant ("باكاج كبير لمصطلحات الدارجة والعربيزي").
 */
export const DARIJA_SENSITIVE_INTERNAL_TERMS: string[] = [
  'لاكيس',
  'caisse',
  'lakiss',
  'lakis',
  'la kisse',
  'المجر',
  'lmjar',
  'mjar',
  'فلوس الفكه',
  'الفكه',
  'فكه',
  'الصرف فالمجر',
  'فلوس الصرف',
  'حساب الصرف',
  'flouss sarf',
  'flous sarf',
  'sarf f lmjar',
  'الكريدي',
  'كريدي',
  'عليه الكريدي',
  'kridi',
  'kredi',
  'crédit',
  'credit',
  'مداخيل الصالون',
  'مداخيل الحلاق',
  'مدخول اليوم',
  'مدخول الشهر',
  'ارباح الصالون',
  'تصفيه الحساب',
  'شحال دخلو',
  'شحال حط',
  'شحال هز',
  'مدخول الصالون',
  'رباح الصالون',
  'ch7al f caisse',
  'ch7al f lakiss',
  'flouss lyoum',
  'rba7',
  'recette',
  'code dyal ladmin',
  'ch7al 7at',
  'chhal hat',
  'ch7al haz',
  'chhal haz',
  'ch7al dkhl',
  'حصه المحل',
  'نسبه الحلاق',
  'cash drawer',
  'caisse_entries',
  'daily settlement',
  'monthly settlement',
  'لوحه الاداره',
  'ادمين',
  'admin panel',
  'admin dashboard',
  'كود الدخول',
  'كود الحلاق',
  'الرقم السري',
  'مود باس',
  'code pin',
  'pin code',
  'barber pin',
  'staff pin',
];

export const DARIJA_SENSITIVE_PII_TERMS: string[] = [
  'اسماء الزبناء',
  'سميات الزبناء',
  'سميت الزبون',
  'سمية الكليان',
  'ارقام الزبناء',
  'رقم هاتف زبون',
  'رقم زبون',
  'تليفون زبون',
  'نمره زبون',
  'نمره ديال كليان',
  'نيميرو ديال كليان',
  'smit lklyan',
  'nmra dyal client',
  'nmero dyal klyan',
  'num dyal client',
  'smiyt client',
  'ارقام الحلاقين',
  'رقم شخصي',
  'تليفون شخصي',
  'النمره الشخصيه',
  'نمرة الحلاق الشخصية',
  'رقم الهاتف الخاص',
  'الهاتف الخاص',
  'الرقم الخاص',
  'نمره خاصه',
  'numero prive',
  'numero personnel',
  'numero perso',
  'private phone',
  'personal phone',
  'private number',
  'personal number',
  'numero personal',
  'شكون حاجز',
  'شكون ريزيرفا',
  'شكون داير موعد',
  'شكون جا اليوم',
  'chkoun 7ajz',
  'chkoun hajz',
  'chkoun reser',
  'chkoun mreserva',
  'chkoun ja lyoum',
  'chkoun mkhalas',
  'من حجز',
  'لائحه الحجوزات',
  'ليست الحجوزات',
  'بيانات الزبناء',
  'معلومات الزبناء',
  'other clients',
  'list of clients',
  'client phone',
  'client email',
  'client names',
  'who booked',
  'liste des clients',
  'numeros des clients',
  'qui a reserve',
];

export const DARIJA_GREETING_TERMS: string[] = [
  'السلام',
  'السلام عليكم',
  'سلام',
  'سلامو عليكم',
  'اهلا',
  'اهلا وسهلا',
  'اهلين',
  'مرحبا',
  'على سلامه',
  'صباح الخير',
  'صباح النور',
  'مساء الخير',
  'مساء النور',
  'كيداير',
  'كي داير',
  'كيدير',
  'كيدايرين',
  'كيديرين',
  'شخبارك',
  'اش خبارك',
  'اشنو خبارك',
  'اشخبارك',
  'كي بقيتي',
  'لاباس',
  'لباس',
  'لاباس عليك',
  'هاني',
  'هانين',
  'مزيان',
  'مزيانين',
  'كلشي مزيان',
  'كلشي بخير',
  'خويا',
  'المعلم',
  'تحيه',
  'salam',
  'slm',
  'slm cv',
  'salamo alaykom',
  'salamo 3alaykom',
  'salam alaykum',
  'salut',
  'bonjour',
  'bonsoir',
  'hello',
  'hi',
  'hey',
  'hola',
  'kidayr',
  'ki dayr',
  'kidayer',
  'kidayrin',
  'labas',
  'labas 3lik',
  'bikhir 3lik',
  'kolchi mzyan',
  'chkhbark',
  'ach khbarek',
  'achnou khbark',
  'cv',
  'cava',
  'ça va',
  'ahlan',
  'mrhba',
  'mrehba',
  'marhaba',
  'sbah lkhir',
  'sba7 lkhir',
  'sbah nor',
  'msa lkhir',
  'msa nor',
  'hani',
  'bikhir',
  'hmd',
  'azul',
  'سالم',
  'سلام عليكم',
  'اهلا خويا',
  'اهلا معلم',
  'صباح الخير خويا',
  'مسا النور',
  'مساء الخير خويا',
  'كيداير اخويا',
  'كيداير المعلم',
  'اش خباركم',
  'كي دايرين',
  'لاباس عليكم',
  'لباس عليك',
  'كلشي هاني',
  'هانيين',
  'بيخير',
  'بخير',
  'الحمد لله',
  'نهاركم مبروك',
  'جمعه مباركه',
  'مساكم الله بالخير',
  'صباحكم مبروك',
  'واش هاني',
  'واش بيخير',
  'عواشر مبروكه',
  'slm khoya',
  'slm m3lm',
  'salam khoya',
  'salam 3alikom',
  'salam alikom',
  'labas 3likom',
  'lbas 3lik',
  'kidayr khoya',
  'kidayerin',
  'chkhbarkom',
  'ach khbarkom',
  'wach bikhir',
  'bikhir lhamdolilah',
  'hmdlh',
  'kolchi hani',
  'sbah lkhir khoya',
  'sba7 nor',
  'msalkhir',
  'nharkom mabrouk',
  'wach cv',
  'wsh',
  'فين بيخير',
  'فين بخير',
  'فين لاباس',
  'فين اخويا',
  'فين خويا',
  'فين صاحبي',
  'فين ا صاحبي',
  'اش كتعاود',
  'ما كاين باس',
  'fin bikhir',
  'fin bkhir',
  'fin labas',
  'fin khoya',
  'fin a khoya',
  'fin sa7bi',
  'ach kat3awd',
  'ca va khoya',
  'كي راك',
  'كي راكم',
  'ياك لباس',
  'كيداير آ خويا',
  'اش كاين',
  'شنو كاين',
  'yak labas',
  'ki rak',
  'ki rakom',
  'ach kayn',
  'chno kayn',
  'salam 3likom',
  'slm 3likom',
  'kidayr 3afak',
  'تبارك الله عليكم',
  'اهلا خوتي',
  'سلام خوتي',
  'لباس عليكم',
  'فين غابر',
  'صباح الفل',
  'مساء النور خويا',
  'salamo 3likom',
  'slm cv khoya',
  'labas 3lik khoya',
  'cv bikhir',
  'bikhir hmd',
  'lhamdolilah',
  'hmdolilah',
  'ahlan khoya',
  'mrhba bikom',
  'marhba',
  'finkom',
];

export const DARIJA_AFFIRMATION_REACTION_TERMS: string[] = [
  'اه',
  'آه',
  'أه',
  'ايه',
  'إيه',
  'اييه',
  'إييه',
  'ييه',
  'أيه',
  'ايوا',
  'إيوا',
  'واخا',
  'وخا',
  'صافي',
  'صافي واخا',
  'صافي مزيان',
  'واخا صافي',
  'تمام',
  'تماما',
  'مزيان',
  'ناضي',
  'بصح',
  'معقول',
  'هاكاك',
  'مرغل',
  'مريكل',
  'مريغل',
  'اكيد',
  'أكيد',
  'نعم',
  'بطبيعه الحال',
  'علاش لا',
  'داكور',
  'داكورد',
  'طري بيان',
  'واعر',
  'زوين',
  'موافق',
  'بالتاكيد',
  'ah',
  'ahh',
  'ahhh',
  'iyeh',
  'iyyeh',
  'yeh',
  'yyeh',
  'yih',
  'yyih',
  'ih',
  'iih',
  'ewa',
  'iwa',
  'wakha',
  'wkha',
  'wakhha',
  'safi',
  'sf',
  'safi wakha',
  'safi mzyan',
  'wakha safi',
  'mzyan',
  'mzian',
  'mzn',
  'nadi',
  'nadii',
  'bsa7',
  'bsah',
  'mrigel',
  'mrigl',
  'mrgl',
  'mrighl',
  'hakak',
  'wa3r',
  'zwin',
  'n9i',
  'nqi',
  'ok',
  'okay',
  'okey',
  'oki',
  'oui',
  'yes',
  'yep',
  'yeah',
  'si',
  'claro',
  'daccord',
  'd accord',
  'dakord',
  'tres bien',
  '3lach la',
  'alash la',
];

export const DARIJA_NEGATION_REACTION_TERMS: string[] = [
  'لا',
  'لالا',
  'لا لا',
  'أوهو',
  'اوهو',
  'ؤهو',
  'لا والو',
  'والو',
  'بلاش',
  'صافي بلاش',
  'بلاش منو',
  'ماشي هاكاك',
  'ماشي هكا',
  'مشي هكا',
  'ماشي دابا',
  'مشي دابا',
  'ماشي هادا',
  'ماشي هادشي',
  'ما بغيتش',
  'مبغيتش',
  'غير خليه',
  'خليه من بعد',
  'من بعد',
  'ما كاين لاش',
  'مكاين لاش',
  'لا شكرا',
  'لا شكراً',
  'لالا شكرا',
  'لا خويا',
  'لالا خويا',
  'لا بلاش',
  'لا صافي',
  'بلاتي',
  'دابا نشوف',
  'la',
  'laa',
  'lala',
  'la la',
  'oho',
  'ohho',
  'ouho',
  'ohoo',
  'walo',
  'walou',
  'la walo',
  'blach',
  'blash',
  'safi blach',
  'machi hakak',
  'machi haka',
  'machi daba',
  'mchi daba',
  'mabghitch',
  'ma bghitch',
  'khalih mn b3d',
  'mn ba3d',
  'mn b3d',
  'blati',
  'daba nchouf',
  'daba nchof',
  'la chokran',
  'la khoya',
  'la blach',
  'la safi',
  'non',
  'nn',
  'nope',
  'no',
  'nah',
  'pas maintenant',
  'plus tard',
  'not now',
  'never mind',
  'nevermind',
];

export const DARIJA_CONVERSATIONAL_CHECK_TERMS: string[] = [
  'لا بغيت غير نسولك',
  'لا غير بغيت نسولك',
  'بغيت غير نسولك',
  'غير نسولك',
  'بغيت نسولك',
  'نسولك',
  'نسولكم',
  'غير سولت',
  'واش نقدر نسولك',
  'ممكن نسولك',
  'ممكن سؤال',
  'واحد السؤال',
  'عندي سؤال',
  'عندي واحد السؤال',
  'سؤال عفاك',
  'غير سؤال',
  'بغيت نعرف غير',
  'كنسول غير',
  'واش فهمتي',
  'واش فهمتيني',
  'فهمتي',
  'فهمتيني',
  'سمعتيني',
  'واضح',
  'فهمت',
  'ماشي مشكل',
  'صافي واخا',
  'واخا',
  'صافي',
  'هاكاك',
  'اييه',
  'ايه',
  'أيه',
  'لا والو',
  'la bghit ghir nsowlk',
  'bghit ghir nsowlk',
  'ghir nsowlk',
  'bghit nsewlk',
  'nsowlk',
  'nsewel',
  'nsowel',
  'momkin nsowlk',
  'momkin so2al',
  'wa7ed so2al',
  '3ndi so2al',
  '3andi question',
  'wach fhmti',
  'wach fhamti',
  'wach fhmtini',
  'fhmti',
  'fhamti',
  'fhmtini',
  'fhamtini',
  'fhemt',
  'wade7',
  'wakha',
  'safi',
  'safi wakha',
  'iyeh',
  'jai une question',
  'juste une question',
  'une question svp',
  'tu as compris',
  'compris',
  'daccord',
  'd accord',
  'i have a question',
  'quick question',
  'just asking',
  'do you understand',
  'got it',
  'understood',
  'okay',
  'ok',
  'tengo una pregunta',
  'entendido',
  'واش كاين شي واحد',
  'كتفهم الدارجه',
  'كتفهم العربيزي',
  'هضر معايا بالدارجه',
  'جاوبني بالدارجه',
  'شرح ليا عفاك',
  'فهمت دابا',
  'وصلات',
  'كتسمعني',
  'واش مزال هنا',
  'katfhem darija',
  'katfham darija',
  'hder b darija',
  'chre7 liya',
  'chr7 liya',
  'wslat',
  'fhemt daba',
  'wach rak hna',
];

export const DARIJA_THANKS_POLITE_TERMS: string[] = [
  'شكرا',
  'شكراً',
  'شكرا بزاف',
  'بارك الله',
  'الله يرحم الوالدين',
  'الله يحفظك',
  'ربي يحفظك',
  'يعطيك الصحه',
  'الله يعطيك الصحه',
  'الله يعاونك',
  'تبارك الله عليك',
  'تبارك الله',
  'الله يكثر خيرك',
  'يعيشك',
  'مشكور',
  'تسلم',
  'على الراس',
  'عافاك',
  'عفاك',
  'merci',
  'merci bcp',
  'merci beaucoup',
  'thank',
  'thanks',
  'gracias',
  'tanmmirt',
  'chokran',
  'chokran bzaf',
  'choukran',
  'shokran',
  'shokran bzaf',
  'barak allah',
  'baraka lahou fik',
  'layhfdek',
  'lah yhfdk',
  'allah yhfdek',
  'allah y3awn',
  'lah y3tik sa7a',
  'lay3tik saha',
  'layrham lwalidin',
  'tbarkallah',
  'tbarklah 3lik',
  '3afak',
  'afak',
  'allahi3awn',
  'الله يجازيك بخير',
  'جزاك الله خيرا',
  'ربي يعاونك',
  'الله يسهل عليك',
  'الله يرحم والديك',
  'يرحم والديك',
  'صحيت',
  'صحا خويا',
  'سلمت',
  'بالتوفيق',
  'الله يوفقك',
  'ما قصرتيش',
  'كتر خيرك',
  'راكم منورين',
  'واخا شكرا',
  'مزيان شكرا',
  'layjazik',
  'lah yjazik',
  'yarham walidik',
  'yr7m lwalidin',
  'layr7m lwalidin',
  'lah y3awnk',
  'lah yshal',
  'saha khoya',
  'sa7a khoya',
  'barakalaho fik',
  'lah ybarek',
  'mrci',
  'mrc',
  'thx',
  'chokran khoya',
  'chkran',
  'shkran',
  'tbarklah',
];

export const DARIJA_NUMBER_CONTACT_TERMS: string[] = [
  'نمره',
  'النمره',
  'نمر',
  'نيميرو',
  'رقم',
  'رقم الهاتف',
  'الرقم ديالكم',
  'الهاتف',
  'هاتف',
  'التلفون',
  'تلفون',
  'تليفون',
  'تيليفون',
  'ارقام',
  'واتساب',
  'الواتساب',
  'واتس',
  'نتصل',
  'نعيط',
  'نتواصل معاكم',
  'nmra',
  'nemra',
  'nmert',
  'nemert',
  'nmero',
  'numro',
  'numero',
  'telfon',
  'tilifon',
  'telephone',
  'phone',
  'wattsap',
  'watsap',
  'whatsap',
  'lwatssap',
  'whatsapp',
  'n3ayet',
  'n3ayt',
  'ntasel',
  'ntasl',
  '3tiwni nmra',
  'نمرتكم',
  'نمره ديالكم',
  'النمره ديال الصالون',
  'الرقم ديال الصالون',
  'رقم الواتساب',
  'نمره الواتساب',
  'رقم الصالون',
  'تواصل',
  'التواصل',
  'نتصل بيكم',
  'نعيط ليكم',
  'ندوز ليكم تليفون',
  'نصوني ليكم',
  'nmrtkom',
  'nemra dyal salon',
  'nmra dyal salon',
  'num salon',
  'num dyalkom',
  'tel salon',
  'n3ayat likom',
  'n3ayet lkom',
  'nsoni likom',
  'ntwasel m3akom',
  'whtsp',
  'wtsp',
  'watsp',
  'lwatsp',
  'contact',
];

export const DARIJA_QUIET_TIME_TERMS: string[] = [
  'احسن وقت',
  'افضل وقت',
  'احسن ساعه',
  'وقت مناسب',
  'وقت خفيف',
  'وقت هادئ',
  'بلا زحام',
  'بلا ضغط',
  'ما كاينش الزحام',
  'ما كاينش الضغوط',
  'قليل الزحام',
  'فوقاش خاوي',
  'امتى خاوي',
  'meilleur moment',
  'heure calme',
  'moins de monde',
  'calme',
  'best time',
  'quieter',
  'less busy',
  'ahsan waqt',
  'ahsan lwe9t',
  'wa9t mzyan',
  'waqt zwin',
  'we9t khawi',
  'imta mkhfef',
  'fo9ach kayn lferagh',
  'bla zham',
  'blazham',
  'bla z7am',
  'بلا صداع',
  'بلا زحمه',
  'مكينش الزحام',
  'امتى الصالون خاوي',
  'فوقاش كيكون خاوي',
  'فوقاش قليل الزحام',
  'الوقت الخفيف',
  'الوقت المزيان',
  'وقت الراحه',
  'ساعه خفيفه',
  'ما يكونش عامر',
  'بلا ما نتسنى',
  'fo9ach khawi',
  'imta kaykon khawi',
  'imta khawi',
  'foqach makhfich',
  'bla z7ma',
  'bla sda3',
  'bla ma ntsena',
  'waqt khfif',
  'saa khfifa',
  'makaynch z7am',
  'makaynch zham',
  'quiet hours',
  '清闲时段',
  '人少',
  'horas tranquilas',
  'sem fila',
  'ruhige zeiten',
  'wenig los',
  'शांत समय',
  'कम भीड़',
];

export const DARIJA_HOURS_TERMS: string[] = [
  'ⵉⵎⵉⵔⵏ',
  'ⵉⵎⵉⵔⵏ ⵏ ⵜⵡⵓⵔⵉ',
  'ⵜⵡⵓⵔⵉ',
  'ساعات',
  'اوقات العمل',
  'وقت العمل',
  'وقت الفتح',
  'وقت الاغلاق',
  'توقيت',
  'التوقيت',
  'محلول',
  'محلولين',
  'مفتوح',
  'مفتوحين',
  'فاتحين',
  'حالين',
  'حالن',
  'خدامين',
  'مسدود',
  'مسدودين',
  'سادين',
  'امتى',
  'امتا',
  'فوقاش',
  'فوق اش',
  'وقتاش',
  'كتفتحو',
  'كتحلو',
  'كتسدو',
  'العطله',
  'عطله',
  'السد',
  'horaire',
  'horaires',
  'ouverture',
  'ferme',
  'fermeture',
  'ouvert',
  'hours',
  'open now',
  'opening',
  'closed',
  'horario',
  'abierto',
  'cerrado',
  'mhloulin',
  'm7loulin',
  'm7lolin',
  'mahloulin',
  'meftouhin',
  'mefto7',
  'halin',
  '7alin',
  'msdoud',
  'mesdoud',
  'msdoudin',
  'msdodin',
  'sadin',
  'ktft7o',
  'ktsedo',
  'wach halin',
  'wach 7alin',
  'wach m7lolin',
  'wach msdoudin',
  'wach khdamin',
  'l3otla',
  '3otla',
  'fuqach',
  'fu9ach',
  'fo9ach',
  'imta',
  'we9tach',
  'wa9tach katft7o',
  'wa9tach katsedo',
  'waqtach',
  'واش حالين دابا',
  'واش محلولين دابا',
  'واش مسدودين',
  'واش سادين',
  'امتى كتفتحو',
  'امتى كتسدو',
  'فوقاش كتحلو',
  'فوقاش كتسدو',
  'وقتاش كتحلو',
  'وقتاش كتسدو',
  'توقيت العمل',
  'توقيت الصالون',
  'توقيت الجمعه',
  'نهار الاثنين',
  'يوم الاثنين',
  'واش خدامين الاثنين',
  'واش الصالون محلول',
  'فتره الراحه',
  'استراحه الغداء',
  'واش حالين الصباح',
  'واش حالين العشيه',
  'حتى لشحال خدامين',
  'لاشمن ساعه كتسدو',
  'من شحال لشحال',
  'wach m7loulin daba',
  'wach 7alin daba',
  'wach msdoudin daba',
  'wach sadin',
  'fo9ach kat7lo',
  'fo9ach katsedo',
  'foqach katft7o',
  'imta kat7lo',
  'imta katsedo',
  'imta katsdo',
  'wach khdamin ltnin',
  'wach m7lolin ltnin',
  '7ta lch7al khdamin',
  'hta lchhal',
  'mn ch7al lch7al',
  'taw9it',
  'tawqit',
  'taw9it salon',
  'sa3at l3amal',
  'فوقاش كتفتحو',
  'علاش مسدودين الاثنين',
  'امتى كتساليو',
  'fo9ach 7alin',
  'fo9ach kat7elo',
  'imta katsdo',
  'wach 7alin fl3chiya',
  'wach m7lolin f sba7',
  '3la ch7al katft7o',
  '3la ch7al katsdo',
  'ltnin wach 7alin',
  'بلاتي واش حالين',
  'دابا واش محلول',
  'مسدودين اليوم',
  'حتى ليل',
  'حتى لعشيه',
  'معاش كتحلو',
  'معاش كتسدو',
  'من اشمن ساعه',
  'لاشمن وقت',
  'm3ach kat7lo',
  'm3ach katsedo',
  'm3ach katsdo',
  'ma3ach kat7ello',
  'daba wach 7alin',
  'wach msddin',
  'blati wach halin',
  '7ta llil',
  'hta llil',
  '营业时间',
  '几点开门',
  'horario de funcionamento',
  'horário',
  'offnungszeiten',
  'geoffnet',
  'खुलने का समय',
  'समय क्या है',
];

export const DARIJA_LOCATION_TERMS: string[] = [
  'ⴰⴷⵖⴰⵔ',
  'فين',
  'فيين',
  'فين جا',
  'فين كاين',
  'فين كاينين',
  'فين جات',
  'اين يقع',
  'البلاصه',
  'بلاصه',
  'بلاصتكم',
  'عنوان',
  'العنوان',
  'الموقع',
  'لوكاليزاسيون',
  'جي بي اس',
  'خريطه',
  'خرائط',
  'اتجاه',
  'الاتجاهات',
  'كيفاش نجي',
  'الطريق',
  'طريق الصالون',
  'تارودانت',
  'بئر انزران',
  'اتري',
  'adresse',
  'localisation',
  'itineraire',
  'ou se trouve',
  'ou etes vous',
  'address',
  'location',
  'directions',
  'maps',
  'gps',
  'ubicacion',
  'direccion',
  'fin',
  'fin ja',
  'fin kayn',
  'fin jat',
  'fin kayn salon',
  'fin ja salon',
  'blassa',
  'blasa',
  'lblassa',
  'tri9',
  'triq',
  'maw9i3',
  'mawqi3',
  '3onwan',
  'l3onwan',
  '3inwan',
  'taroudant',
  'bir anzaran',
  'bi2r anzaran',
  'itri',
  'kifach nji',
  'وين جا',
  'وين كاين',
  'وين جات',
  'اشمن حي',
  'اشمن بلاصه',
  'فين بالضبط',
  'فين كاينا البلاصه',
  'فين جيتو',
  'كيفاش نوصل',
  'كيفاش نوصلكم',
  'بغيت اللوكاليزاسيون',
  'صيفطو ليا اللوكاليزاسيون',
  'الموقع الجغرافي',
  'حداش جيتو',
  'حداياش',
  'فين فالخريطه',
  'fin jito',
  'fin kaynin',
  'fin jat lblassa',
  'fin bdebt',
  'fin bddabt',
  'win kayn',
  'win ja',
  'achmn blassa',
  'achman hay',
  'achmn 7ay',
  'kifach nwssel',
  'kifach nwsal',
  'localisation dyal salon',
  'gps dyal salon',
  '7da ach',
  'hdayach',
  'taroudannt',
  'adress',
  'l3onwan dyal salon',
  'من اينا جهه',
  'وين راكم',
  'وين جاي الصالون',
  'فين جيتو آ خويا',
  'mn ina jiha',
  'win rakom',
  'fin jito f taroudant',
  '3tini localisation',
  'sift localisation',
  '3tini l3onwan',
  'فاين',
  'فاين جيتو',
  'فين السيكتور',
  'اشمن شارع',
  'اللوكال',
  'طريق الصالون فين',
  'قريب من',
  'حدا اش جا',
  'fayen',
  'fayn',
  'fayn jito',
  'achmn chari3',
  'achman chari3',
  '9rib mn',
  'qrib men',
  'fin tari9',
  'taroudant fin',
  '地址',
  '位置',
  '在哪里',
  'localizacao',
  'onde fica',
  'endereco',
  'adresse',
  'wo ist',
  'standort',
  'पता',
  'लोकेशन',
  'कहाँ है',
];

export const DARIJA_SLOTS_AVAILABILITY_TERMS: string[] = [
  'ⵉⵣⵎⴰⵣ',
  'ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ',
  'ⵢⴰⵔⴰⵏ',
  'المره',
  'مره ديال',
  'النوبه',
  'نوبه',
  'نوبتي',
  'النوبتي',
  'الدور',
  'دوري',
  'متاح',
  'متاحه',
  'اوقات فارغه',
  'اوقات',
  'خاوي',
  'خاويه',
  'خاويين',
  'فارغ',
  'فارغه',
  'فاضي',
  'فاضيين',
  'مسالي',
  'مسالين',
  'شكون مسالي',
  'كاين شي بلاصه',
  'باقي شي وقت',
  'عامر',
  'عامره',
  'عامرين',
  'معمّر',
  'مشغول',
  'ممتلئ',
  'زحام',
  'كاين وقت',
  'شي وقت',
  'بغيت الوقت',
  'شكون خاوي',
  'lwe9t',
  'lwa9t',
  'lweqt',
  'wa9t',
  'waqt',
  'khawi',
  'khawya',
  'khawin',
  'khawyin',
  '5awi',
  '5awya',
  '5awin',
  'wach khawi',
  'wach kayn lwe9t',
  'wach b9a chi we9t',
  'b9a chi blassa',
  'chi blassa khawya',
  '3amr',
  '3amra',
  '3amrin',
  'm3amer',
  'm3amrin',
  'm3mr',
  'zham',
  'mra',
  'lmra',
  'lmarra',
  'marra',
  'noba',
  'nobba',
  'nobti',
  'nwbti',
  'dor',
  'rdv',
  'libre',
  'dispo',
  'creneau',
  'creneaux',
  'disponibilite',
  'disponible',
  'slot',
  'slots',
  'available',
  'turn',
  'turno',
  'شكون مسالي دابا',
  'كاين شي دور',
  'باقي شي بلاصه خاويه',
  'كاين شي خاوي',
  'عندكم شي خاوي',
  'عندو شي بلاصه',
  'واش عندو الوقت',
  'باقي شي وقت خاوي',
  'شحال باقي فالنوبه',
  'شحال قدامي',
  'كاين الزحام دابا',
  'عامرين دابا',
  'ساعات خاوين',
  'اوقات متاحه',
  'بغيت المره',
  'شد ليا النوبه',
  'خاويين فالعشيه',
  'خاويين فالصباح',
  'متوفرين',
  'wach 3ando lwe9t',
  'wach 3ndkom lwe9t',
  '3ndkom chi khawi',
  'kayn chi khawi',
  'kayn chi dor',
  'b9at chi blassa',
  'ba9i chi we9t',
  'baqi chi wa9t',
  'khawyin fl3chiya',
  'khawin fsba7',
  'chkoun msali',
  'chkon msali',
  'chkoun fadi',
  'fadi',
  'faragh',
  'msali',
  'msalin',
  '3amer',
  '3amerin',
  'm3amerin',
  'nuba',
  'turn dyali',
  'dori',
  'douri',
  'available slots',
  'creneau libre',
  'عام فالمحل',
  'لي عام فالمحل',
  'شكون لي عام',
  'شكون عام',
  'عام فالصالون',
  'عامر فالمحل',
  'عامرين فالمحل',
  'المحل عامر',
  'الصالون عامر',
  'المحل خاوي',
  'الصالون خاوي',
  'شكون كاين فالمحل',
  'فالمحل',
  'فالصالون',
  'الزحام فالمحل',
  'الزحام فالصالون',
  'كاين الزحام فالصالون',
  'واش عامر المحل',
  'واش المحل خاوي',
  '3am f lma7al',
  '3am f mahal',
  'chkoun lli 3am',
  'chkon li 3am',
  'chkoun 3am',
  '3amr f lma7al',
  'lma7al 3amr',
  'lma7al khawi',
  'salon 3amr',
  'salon khawi',
  'f lma7al',
  'flma7al',
  'flmahal',
  'f salon',
  'fsalon',
  'z7am f salon',
  'zham f lma7al',
  'maz7oum',
  'mchargi',
  'شكون اللي خاوي دابا',
  'واش مسالي شي واحد',
  'واش مزاحمين',
  'واش غادي يكون خاوي',
  'كاين شي كرينو',
  'عطيني شي ساعة',
  'chkoun li 7adi',
  'chkoun msali lwe9t',
  'wach b9at chi sa3a',
  '3tini chi we9t',
  '3ndi lwe9t m3a',
  'chkoun m3amer',
  'wach kayn chi 9rib',
  'a9rab we9t',
  'a9rab sa3a',
  'chi blassa lyoum',
  'chi blassa ghda',
  'باقي خاوي',
  'كاين شي بلايصه',
  'خاوي اليوم',
  'خاوي غدا',
  'مسالي اليوم',
  'مسالي غدا',
  'واش كاين الدور',
  'شحال د الوقت',
  'نتسنى بزاف',
  'كاين الانتظار',
  'واش نجي دابا',
  'نقدر نجي دابا',
  'مورا الضهر',
  'بعد الصلاه',
  'مورا العصر',
  'قبل المغرب',
  'العشيه بكري',
  'فالليل',
  'فليل',
  'wach nji daba',
  'n9dr nji daba',
  'nqder nji daba',
  'mora dohr',
  'ba3d ssalat',
  'mora l3asr',
  '9bel lmaghrib',
  'fl3chiya bkri',
  'flil',
  'f lil',
  'kayn intidar',
  'ch7al d lwe9t',
  'chhal dlwaqt',
  'ba9i khawi',
  'khawi lyoum',
  'khawi ghda',
  'msali lyoum',
  'msali ghda',
  '空位',
  '空闲时段',
  '有空吗',
  'horarios livres',
  'vagas',
  'disponibilidade',
  'freie termine',
  'verfugbar',
  'खाली स्लॉट',
  'उपलब्ध समय',
];

export const DARIJA_TEAM_TERMS: string[] = [
  'الحلاقين',
  'حلاقين',
  'الحلاقه',
  'اسماء الحلاقين',
  'الفريق',
  'الدراري',
  'المعلمين',
  'شكون كيحسن',
  'شكون خدام',
  'شكون كاين',
  'شكون مسالي',
  'chkoun khdam',
  'chkoun kayn',
  'chkoun m3akom',
  'chkoun ki7ssen',
  'chkon lli kay7ssen',
  'lbarbiya',
  '7la9in',
  'hla9in',
  '7ela9a',
  'drari',
  'm3almin',
  'm3lmin',
  'barbiers',
  'equipe',
  'team',
  'barbers',
  'barberos',
  'شكون لي كيخدم',
  'شكون الحلاقين لي كاينين',
  'طاقم الصالون',
  'الدراري ديال الصالون',
  'المعلميه',
  'الحلاقين ديالكم',
  'شحال من حلاق',
  'كول ليا الحلاقين',
  'chkoun lli khdam',
  'chkoun l7la9in',
  'ch7al mn 7la9',
  'chhal mn barbi',
  'l7la9a',
  'lhla9a',
  'm3almiya',
  'm3lmiya',
  'drari dyal salon',
  'lbarberia',
  'barbers team',
];

export const DARIJA_PRICE_TERMS: string[] = [
  'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ',
  'ⵉⵜⵉⴳⵏ',
  'ⴰⵜⵉⴳ',
  'ثمن',
  'الثمن',
  'اثمنه',
  'الاثمنه',
  'سعر',
  'اسعار',
  'بكم',
  'شحال',
  'كم الثمن',
  'بشحال',
  'شحال كيدير',
  'شحال كيدوز',
  'شحال كيسوى',
  'شحال داير',
  'شحال الثمن',
  'خدمات',
  'الخدمات',
  'عروض',
  'باقه',
  'باقات',
  'بروتين',
  'كيراتين',
  'ترطيبه',
  'ماسك',
  'غسيل',
  'غسل',
  'شمع',
  'صباغه',
  'صبغه',
  'تقشير',
  'تنظيف',
  'ch7al',
  'chhal',
  'bch7al',
  'bchhal',
  'ch7al dayr',
  'chhal dayra',
  'ch7al kiswa',
  'chhal taman',
  'taman',
  'taman dyal',
  'ttaman',
  'ltaman',
  'atmina',
  'prix',
  'les prix',
  'tarif',
  'tarifs',
  'menu',
  'catalogue',
  'combien',
  'service',
  'services',
  'pack',
  'packs',
  'price',
  'pricing',
  'cost',
  'precio',
  'servicio',
  'شحال تمن',
  'شحال التمن',
  'شحال الثمن ديال',
  'بشحال الحسانه',
  'بشحال الطراساج',
  'بشحال الحلاقه',
  'شحال كتحسبو',
  'شحال كيديرو',
  'شحال كادير',
  'تمن الحسانه',
  'تمن اللحيه',
  'الباقات',
  'ليست الاثمنه',
  'لائحه الاثمنه',
  'قائمه الخدمات',
  'سيرفيس',
  'الخدمات المتوفره',
  'bch7al l7sana',
  'bchhal hsana',
  'bch7al trasaj',
  'ch7al kat7ssbo',
  'chhal kat7sbo',
  'ch7al kadir',
  'ch7al dayrin',
  'ch7al taman',
  'taman l7sana',
  'taman l7ya',
  'les tarifs',
  'grille tarifaire',
  'liste des prix',
  'pack complet',
  'ba9a',
  'baqa',
  '3orod',
  '3oroud',
  'شحال تسوى',
  'شحال السعر',
  'شحال كادير الحسانه واللحيه',
  'ch7al tswa',
  'ch7al l7sana w l7ya',
  'b7alach l7sana',
  '3orod salon',
  'شحال كاديرو',
  'شحال كديرو',
  'بشحال كتقطعو',
  'بشحال كتحسنو',
  'شحال كلشي',
  'باك كومبلي',
  'بروموسيون',
  'تمن مزيان',
  'ثمن مناسب',
  'chhal kadiro',
  'ch7al kadiro',
  'ch7al kadirou',
  'bch7al kat7sno',
  'bchhal katqet3o',
  'ch7al kolchi',
  'pack sghir',
  'pack kbir',
  'promotion',
  'taman monasib',
  '价格',
  '价目表',
  '多少钱',
  'precos',
  'servicos e precos',
  'quanto custa',
  'preise',
  'was kostet',
  'leistungen und preise',
  'कीमत',
  'सेवाएं और कीमतें',
  'कितने पैसे',
];

export const DARIJA_BOOKING_FLOW_TERMS: string[] = [
  'ⵃⵊⵣ',
  'ⵃⵊⵣⵖ',
  'ⵜⴰⵎⵓⴷⵉⵜ',
  'ⴰⵙⵉⵀⵍ',
  'كيفاش نحجز',
  'طريقه الحجز',
  'حجز',
  'نحجز',
  'بغيت نحجز',
  'بغيت ندير موعد',
  'ناخذ موعد',
  'نشد نوبه',
  'نحجز بلاصه',
  'موعد',
  'مواعيد',
  'رونديفو',
  'ريزيرفي',
  'نريزيرفي',
  'تذكره',
  'كود التذكره',
  'تتبع',
  'تتبع الحجز',
  'كود الحجز',
  'bghit nhjez',
  'bghit n7jez',
  'baghi n7jez',
  'baghi nreservi',
  'kifach nhjez',
  'kifach n7jez',
  'kifach ndir rdv',
  'ndir rdv',
  'nakhod rdv',
  'nchd noba',
  'nched noba',
  'nched blassa',
  'kifach nreservi',
  'nreservi',
  'reservi',
  'rdv',
  'suivi',
  'comment reserver',
  'reserver',
  'rendez-vous',
  'suivre',
  'ticket',
  'how to book',
  'book',
  'track',
  'reservar',
  'cita',
  'بغيت ناخد موعد',
  'بغيت نشد بلاصه',
  'بغيت نشد النوبه',
  'كيفاش نقدر نحجز',
  'ممكن نحجز',
  'حجز موعد',
  'ناخد نوبه',
  'نسجل راسي',
  'بغيت رونديفو',
  'دير ليا رونديفو',
  'عطيني موعد',
  'احجز ليا',
  'bghit nakhod rdv',
  'bghit nched noba',
  'bghit nched blassa',
  'momkin n7jez',
  'momkin nreservi',
  'kifach n7jez blassa',
  'nsjel rasi',
  'nsajel rassi',
  'dir liya rdv',
  '3tini rdv',
  'prendre rdv',
  'prendre rendez vous',
  'book appointment',
  'عندي الرونديفو',
  'دوز نحسن',
  '3ndi rdv',
  'bghit n9yed rdv',
  '9ayed liya noba',
  'بغيت نتفركس',
  'تفركيسه',
  'بغيت نتقاد',
  'بغيت نتهلا فراسي',
  'رانديفو',
  'رونديفو اليوم',
  'رونديفو غدا',
  'تثبيت الموعد',
  'قيد ليا',
  'شد ليا بلاصه',
  'bghit ntfarkess',
  'bghit ntfarkes',
  'tfarkissa',
  'tfarkisa',
  'bghit nt9ad',
  'bghit nthla f rassi',
  'randevo',
  'randivo',
  'rdv lyoum',
  'rdv ghda',
  'ched liya blasa',
  '9yed liya',
  'qayed liya',
  'coiffeur rdv',
];

export const DARIJA_TICKET_TRACKING_TERMS: string[] = [
  'تتبع موعدي',
  'تتبع الموعد',
  'تتبع التذكره',
  'تتبع الحجز',
  'فين وصل الموعد',
  'فين وصلت النوبه',
  'فين وصلات التذكره',
  'حاله الحجز',
  'حاله الموعد',
  'حاله التذكره',
  'مراقبه الموعد',
  'نتبع موعدي',
  'نتبع التذكره',
  'نتبع نوبتي',
  'واش تاكد الموعد',
  'واش مقبول',
  'واش تاجل',
  'كود التذكره',
  'رقم التذكره',
  'نمره التذكره',
  'تذكرتي',
  'موعدي',
  'ntaba3',
  'ntb3',
  'ntabe3',
  'fin wsal',
  'fin wslat',
  'wach tconfirm',
  'suivi',
  'suivre mon ticket',
  'suivre mon rdv',
  'suivre ma reservation',
  'mon ticket',
  'statut reservation',
  'statut rdv',
  'track my booking',
  'track ticket',
  'check my booking',
  'my ticket',
  'booking status',
  'seguir cita',
  'mi ticket',
  'estado de reserva',
  'فين وصلات نوبتي',
  'واش تقبل الموعد',
  'واش تقبلات النوبه',
  'نشوف موعدي',
  'نقلب على موعدي',
  'بغيت نتبع التذكره',
  'تتبع النوبه',
  'تفاصيل حجزي',
  'معلومات حجزي',
  'الكود ديالي',
  'التذكره ديالي',
  'fin wslat nobti',
  'fin wsal rdv',
  'wach t9bel rdv',
  'wach tqbel',
  'wach tconfirma',
  'chouf rdv dyali',
  'n9leb 3la rdv',
  'tizkara dyali',
  'tdkira dyali',
  'code dyali',
  'ticket dyali',
  'ma reservation',
  'نسيت الكود',
  'نسيت التذكره',
  'نسيت رقم التذكره',
  'مشا ليا الكود',
  'مشا ليا التذكره',
  'مشات ليا التذكره',
  'فقدت التذكره',
  'ضاع الكود',
  'ما بقيتش عاقل على الكود',
  'فين نلقى الكود',
  'فين نلقى التذكره',
  'nsit code',
  'nsit ticket',
  'nsit lcode',
  'mcha liya ticket',
  'fin nl9a code',
  'code oublie',
  'perdu mon ticket',
  'ticket perdu',
  'forgot ticket',
  'forgot my code',
  'lost my ticket',
  'lost ticket',
  'olvide mi ticket',
  'ticket perdido',
];

export const DARIJA_WIFI_LOYALTY_TERMS: string[] = [
  'wifi',
  'wi-fi',
  'واي فاي',
  'ويفي',
  'الويفي',
  'ولاء',
  'الولاء',
  'بطاقه الولاء',
  'مجاني',
  'تخفيض',
  'فابور',
  'هديه',
  'fidelite',
  'loyalty',
  'انستغرام',
  'انستقرام',
  'instagram',
  'insta',
  'الويفي ديال الصالون',
  'كود الويفي',
  'موط باس الويفي',
  'كلمه سر الويفي',
  'انستا',
  'باج انستغرام',
  'الكونط ديالكم',
  'كارط فيديليتي',
  'كارت الولاء',
  'الحسانه السادسه',
  'برومو',
  'كادو',
  'code wifi',
  'mot de passe wifi',
  'mdp wifi',
  'compte insta',
  'page instagram',
  'carte fidelite',
  'kado',
  'cadeau',
  'fabor',
  'fabour',
  'promo',
  'remise',
];

export const DARIJA_HAIRCUT_GROOMING_TERMS: string[] = [
  'ⵜⴰⴽⵔⴹⴰ',
  'ⵔⵉⵖ ⴰⴷ ⴽⵔⴹⵖ',
  'ⵜⴰⵎⴰⵔⵜ',
  'نحسن',
  'بغيت نحسن',
  'باغي نحسن',
  'ندير حسانه',
  'نقصر شعري',
  'نقاد لحيتي',
  'نطراسي',
  'تحسينه',
  'حسانه',
  'حلاقه',
  'نحلق',
  'طراساج',
  'تراساج',
  'طراسي',
  'تحديد اللحيه',
  'لحيه',
  'لحيتي',
  'موس',
  'بالموس',
  'مقص',
  'طوندوز',
  'تدرج',
  'تدريج',
  'تدريجه',
  'تشويكه',
  'ديكرادي',
  'ديغرادي',
  'دكرادي',
  'فيد',
  'تايبر',
  'تيبر',
  'كلاسيك',
  'كروب',
  'كيرلي',
  'بوكلي',
  'قصه',
  'قصه شعر',
  'قصه عصريه',
  'شعر',
  'شعري',
  'وجه',
  'وجهي',
  'ستايل',
  'ستيل',
  'مناسبه ليا',
  'كويف',
  'السوالف',
  'جبهه',
  'فراغات',
  'تساقط',
  'بشره حساسه',
  'صلع',
  'قشره',
  'جوانب',
  'دواره',
  'سليك باك',
  'باز كات',
  'موليت',
  'n7ssn',
  'n7sn',
  'nhsn',
  'n7sen',
  'nhssn',
  'nhassen',
  'baghi n7ssn',
  'baghi n7sn',
  'bghit t7sina',
  'bghit 7sana',
  't7sina',
  't7ssina',
  'thsina',
  '7sana',
  '7ssana',
  'hsana',
  '7ala9a',
  '7alaqa',
  'halaqa',
  'tadrig',
  'tadrij',
  'digradi',
  'degradi',
  'ta9sir',
  't9assir',
  'l7ya',
  'lhya',
  'le7ya',
  'l7iya',
  't3dil l7ya',
  'ta7did',
  'tracage',
  'trassage',
  'trassi',
  'mous',
  'coupe',
  'coiffure',
  'degrade',
  'taper',
  'fade',
  'crop',
  'quiff',
  'pompadour',
  'buzz cut',
  'crew cut',
  'side part',
  'slick back',
  'mullet',
  'fringe',
  'receding',
  'thinning',
  'barbe',
  'visage',
  'cheveux',
  'haircut',
  'beard',
  'face',
  'style',
  'corte',
  'peinado',
  'نقصر',
  'نقص شويه',
  'نضرب حسانه',
  'نحفف',
  'نحفف شعري',
  'نقاد الجوانب',
  'نطراسي اللحيه',
  'زيرو',
  'بالزيرو',
  'نمره واحد',
  'نمره جوج',
  'لو فيد',
  'ميد فيد',
  'هاي فيد',
  'سكن فيد',
  'تيبر فيد',
  'قصه شبابيه',
  'شعر حرش',
  'شعر رطب',
  'شعر مكمش',
  'شعر خفيف',
  'شعر غليظ',
  'شعر طويل',
  'شعر قصير',
  'لحيه خفيفه',
  'لحيه طويله',
  'سوالف',
  'شناب',
  'موستاش',
  'ndreb 7sana',
  'ndrb hsana',
  'nqess ch3ri',
  'n9ess ch3ri',
  'n9ad ch3ri',
  'nqad ch3ri',
  'n9ad l7ya',
  'nqad lhya',
  'n7afef',
  'nhafef',
  'ntrassi l7ya',
  'ntrassi lhya',
  'taper fade',
  'low fade',
  'mid fade',
  'high fade',
  'skin fade',
  'zero',
  'm9ess',
  'mqess',
  'tondeuse',
  'tonduz',
  'toundouz',
  'ch3ar',
  'ch3r',
  'ch3ri',
  'cha3ri',
  'ch3er',
  'moustache',
  'moustach',
  'chanab',
  'swalf',
  'l7ya khfifa',
  'ch3ar rtab',
  'ch3ar 7rech',
  'ch3ar curly',
  'coiffeur',
  '7la9',
  'hla9',
  'نقطع شعري',
  'نقطّع شعري',
  'تقطيعه',
  'نضرب ليا تحسينة',
  'نحيد اللحيه',
  'نقي اللحيه',
  'نقاد الشارب',
  'صوب ليا لحيتي',
  'نضرب طراساج',
  'نحلق راسي',
  'نقص شوية من الفوق',
  'شكون مزيان فالتدريج',
  'ندير لو فيد',
  'ندير تايبر',
  'bghit n9t3 ch3ri',
  'ta9ti3a',
  't9ti3a',
  'n9ess mn lfo9',
  '7yed l7ya',
  'n9i l7ya',
  't7sina n9iya',
  '9issa zina',
  '9issa jdida',
  '7la9a mzyana',
  'n7sen rassi',
  'ndreb 7sana w l7ya',
  'b7alach t9dr tns7ni',
  'تفركيسه',
  'بغيت نتفركس',
  'نقاد راسي',
  'نقاد وجهي',
  'طراساج خفيف',
  'حسانه سبيسيال',
  'حسانه نضيه',
  'كوبيه',
  'ميدل بارت',
  'سيزار',
  'فرينج',
  'كوافير',
  'معلم',
  'تحفاف',
  'زواق اللحيه',
  'broutin',
  'protin',
  'kiratin',
  'lasir',
  'sichwar',
  'kwafor',
  'm3lm',
  'khoya l3ziz',
  'bghit ntfarkess',
  'tfarkissa',
  'n9ad rassi',
  'nqad rassi',
  '7sana nadya',
  't7sina nadiya',
  'coupia',
  'middle part',
  'caesar',
  'french crop',
  'low taper',
  'mid taper',
  'high taper',
  'burst fade',
  'drop fade',
  'skin taper',
  '我想理发',
  '剪发',
  '发型建议',
  'quero cortar',
  'corte de cabelo',
  'ich mochte einen haarschnitt',
  'haarschnitt',
  'मुझे हेयरकट चाहिए',
  'बाल कटवाना',
];

export const DARIJA_COLORING_TERMS: string[] = [
  'صباغه',
  'صبغه',
  'نصبغ',
  'كولور',
  'لون الشعر',
  'صبغ',
  'صباغه الشعر',
  'نلون شعري',
  'sbagha',
  'sbgha',
  'sbaha',
  'nsbegh',
  'koulour',
  'sbagha ch3ar',
  'teinture',
  'teinture cheveux',
  'coloration',
  'hair dye',
  'dye hair',
];

export const DARIJA_SERVICE_KEYWORD_GROUPS: DarijaServiceKeywordGroup[] = [
  {
    id: 'protein',
    terms: ['بروتين', 'كيراتين', 'سوان بروتين', 'تغديه الشعر', 'علاج الشعر', 'proteine', 'protein', 'protin', 'brutine', 'soin proteine', 'keratine', 'keratin', 'soin keratine', 'ⴰⴱⵔⵓⵜⵉⵏ'],
    matchNames: ['بروتين', 'كيراتين', 'proteine', 'protein', 'keratin', 'ⴰⴱⵔⵓⵜⵉⵏ'],
  },
  {
    id: 'relaxing',
    terms: ['ترطيبه', 'ترطيب الشعر', 'تليس', 'تملس', 'defrisage', 'relaxing', 'straightening', 'lissage', 'tartiba', 'terteba', 'tmalis', 'ⵜⴰⵔⵟⵉⴱⴰ'],
    matchNames: ['ترطيبه', 'تليس', 'defrisage', 'relaxing', 'ⵜⴰⵔⵟⵉⴱⴰ'],
  },
  {
    id: 'black_mask',
    terms: ['ماسك اسود', 'ماسك كحل', 'قناع اسود', 'ماسك الفحم', 'الفحم', 'فحم', 'masque noir', 'masque charbon', 'black mask', 'charbon', 'mask k7al', 'mask khal', 'mask aswad', 'ⴰⵎⴰⵙⴽ ⴰⴱⵔⴽⴰⵏ'],
    matchNames: ['ماسك اسود', 'اسود', 'black mask', 'masque noir', 'ⴰⵎⴰⵙⴽ ⴰⴱⵔⴽⴰⵏ'],
  },
  {
    id: 'mask',
    terms: ['ماسك', 'ماسك الوجه', 'قناع', 'قناع الوجه', 'ماسك مرطب', 'masque', 'masque visage', 'facial mask', 'mask', 'mask lwjah', '9ina3', 'ⴰⵎⴰⵙⴽ'],
    matchNames: ['ماسك', 'mask', 'masque', 'ⴰⵎⴰⵙⴽ'],
  },
  {
    id: 'scrub',
    terms: ['تقشير', 'بخار', 'حمام بخار', 'تنظيف البشره', 'تنظيف عميق', 'سووان', 'سووان للوجه', 'سوان الوجه', 'gommage', 'scrub', 'vapeur', 'soin visage', 'soin de visage', 'nettoyage visage', 't9chir', 'gomaj', 'tndif lwjah', 'bukhar', 'ⴰⴱⵅⴰⵔ'],
    matchNames: ['تقشير', 'بخار', 'gommage', 'scrub', 'ⴰⴱⵅⴰⵔ'],
  },
  {
    id: 'wax',
    terms: ['شمع', 'الشمع', 'لاسير', 'لا سير', 'الشمع للوجه', 'waxing', 'wax', 'cire', 'la cire', 'epilation', 'chma3', 'chm3', 'chmaa'],
    matchNames: ['شمع', 'wax', 'cire'],
  },
  {
    id: 'wash',
    terms: ['غسل', 'غسيل', 'غسيل الشعر', 'غسله', 'شامبو', 'شامبوان', 'lavage', 'wash', 'shampoing', 'ghsil', 'ghassil', 'ghasla', 'rhasla', 'rhasil', 'ⴰⵙⵉⵔⵉⴷ'],
    matchNames: ['غسل', 'غسيل', 'wash', 'lavage', 'ⴰⵙⵉⵔⵉⴷ'],
  },
  {
    id: 'brushing',
    terms: ['تجفيف', 'بروشينغ', 'بروشينك', 'بروشنغ', 'تصويب الشعر', 'تنشاف', 'سشوار', 'سوشوار', 'brushing', 'brossing', 'broching', 'blowout', 'sechoir', 'sechwar', 'brachin'],
    matchNames: ['تجفيف', 'بروشينغ', 'brushing', 'blowout'],
  },
  {
    id: 'beard',
    terms: ['طراساج', 'تراساج', 'طراسي', 'لحيه', 'لحيتي', 'تحديد اللحيه', 'تحفاف اللحيه', 'تهذيب اللحيه', 'حلاقه اللحيه', 'barbe', 'beard', 'barba', 'l7ya', 'lhya', 'trasaj', 'tracage', 't7faf l7ya', 'ta7did l7ya', 'ⵜⴰⵎⴰⵔⵜ'],
    matchNames: ['لحيه', 'طراساج', 'beard', 'barbe', 'ⵜⴰⵎⴰⵔⵜ'],
  },
  {
    id: 'coloring',
    terms: DARIJA_COLORING_TERMS,
    matchNames: ['صباغه', 'صبغه', 'color', 'teinture'],
  },
  {
    id: 'haircut',
    terms: ['حسانه', 'تحسينه', 'حلاقه', 'حلاقة', 'نحسن', 'نضرب حسانه', 'نحسن شعري', 'ديغرادي', 'ديكرادي', 'فيد', 'تايبر', '7sana', '7ssana', 't7sina', 't7ssina', 'n7ssn', 'n7sn', 'ndreb 7sana', '7sana 3adiya', '7sana 3asriya', 'degrade', 'fade', 'taper', 'coupe', 'coupe homme', 'haircut', 'corte', 'ⵜⴰⴽⵔⴹⴰ'],
    matchNames: ['حسانه', 'حلاقه', 'قصة', 'coupe', 'haircut', 'fade', 'ⵜⴰⴽⵔⴹⴰ'],
  },
];

export const DARIJA_WEEKDAY_DEFS: DarijaWeekdayDef[] = [
  { weekday: 1, terms: ['الاثنين', 'اثنين', 'لتنين', 'نهار الاثنين', 'نهار التنين', 'lundi', 'monday', 'lunes', 'tnin', 'letnin', 'ltnin', 'nhar ltnin'] },
  { weekday: 2, terms: ['الثلاثاء', 'الثلاث', 'التلات', 'تلات', 'نهار الثلاثاء', 'نهار التلات', 'mardi', 'tuesday', 'martes', 'tlat', 'tlata', 'nhar tlata'] },
  { weekday: 3, terms: ['الاربعاء', 'الاربع', 'لاربع', 'اربعاء', 'نهار الاربعاء', 'نهار لاربع', 'mercredi', 'wednesday', 'miercoles', 'larb3', 'larba3', 'larb3a', 'nhar larb3'] },
  { weekday: 4, terms: ['الخميس', 'خميس', 'لخميس', 'نهار الخميس', 'نهار لخميس', 'jeudi', 'thursday', 'jueves', 'khmis', 'lkhmis', 'l5mis', 'nhar lkhmis'] },
  { weekday: 5, terms: ['الجمعه', 'جمعه', 'لجمعه', 'نهار الجمعه', 'نهار لجمعه', 'vendredi', 'friday', 'viernes', 'jemaa', 'jm3a', 'ljem3a', 'jom3a', 'ljoumou3a', 'nhar jm3a'] },
  { weekday: 6, terms: ['السبت', 'سبت', 'نهار السبت', 'السبت الجاي', 'samedi', 'saturday', 'sabado', 'sebt', 'ssebt', 'ssbt', 'nhar sebt'] },
  { weekday: 0, terms: ['الاحد', 'احد', 'الحد', 'نهار الاحد', 'نهار الحد', 'dimanche', 'sunday', 'domingo', 'l7ad', 'lhad', 'l7ed', 'lhed', 'nhar l7ad'] },
];

export const DARIJA_TODAY_TERMS: string[] = [
  'اليوم',
  'ليوم',
  'دابا',
  'دابا نيت',
  'هاد النهار',
  'هاد اليوم',
  'هاد الساعه',
  'aujourd',
  'today',
  'hoy',
  'lyoum',
  'lyouma',
  'lyum',
  'daba',
  'daba nit',
  'had nhar',
  '今天',
  'hoje',
  'heute',
  'आज',
];

export const DARIJA_TOMORROW_TERMS: string[] = [
  'غدا',
  'غداً',
  'غدوه',
  'غدوة',
  'الغد',
  'بكره',
  'demain',
  'tomorrow',
  'manana',
  'ghda',
  'ghedda',
  'ghadda',
  'gheda',
  'rada',
  'ghda inchallah',
  '明天',
  'amanha',
  'morgen',
  'कल',
];

export const DARIJA_AFTER_TOMORROW_TERMS: string[] = [
  'بعد غدا',
  'بعغدا',
  'بعد غد',
  'بعد غدوه',
  'apres demain',
  'after tomorrow',
  'b3d ghda',
  'ba3d ghda',
  'b3d ghedda',
  'ba3d ghedda',
];

/**
 * Computes a stable non-negative integer hash of input text.
 */
function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Picks a natural, non-repetitive template variant while avoiding repeating
 * phrasing used in the assistant's previous recent turns.
 */
export function pickVariedTemplate(
  variants: string[],
  seed: string,
  recentAssistantTexts: string[] = []
): string {
  if (variants.length === 0) return '';
  if (variants.length === 1) return variants[0];

  const baseIdx = (hashSeed(seed) + recentAssistantTexts.length) % variants.length;
  const recentJoined = recentAssistantTexts
    .slice(-2)
    .join(' ')
    .toLowerCase();

  for (let step = 0; step < variants.length; step += 1) {
    const candidate = variants[(baseIdx + step) % variants.length];
    const signature = candidate
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .trim()
      .slice(0, 22)
      .toLowerCase();
    if (!signature || !recentJoined.includes(signature)) {
      return candidate;
    }
  }

  return variants[baseIdx];
}

export function getGreetingPrefixes(lang: Language): string[] {
  if (lang === 'fr') {
    return [
      'Bonjour et bienvenue chez Salon Boumlik ! ',
      'Salut ! Ravi de vous accueillir chez Salon Boumlik. ',
      'Bonsoir / Bonjour, avec plaisir ! Voici pour vous : ',
    ];
  }
  if (lang === 'en') {
    return [
      'Hello and welcome to Salon Boumlik! ',
      'Hi there! Happy to help you right away: ',
      'Welcome! Here is what you need from Salon Boumlik: ',
    ];
  }
  if (lang === 'es') {
    return [
      '¡Hola y bienvenido a Salon Boumlik! ',
      '¡Buenas! Con mucho gusto te ayudo: ',
    ];
  }
  if (lang === 'zh') {
    return [
      '您好，欢迎来到 Salon Boumlik！ ',
      '你好！很高兴立即为您提供帮助： ',
    ];
  }
  if (lang === 'pt') {
    return [
      'Olá e bem-vindo ao Salon Boumlik! ',
      'Olá! Com todo o gosto ajudo já: ',
    ];
  }
  if (lang === 'de') {
    return [
      'Hallo und willkommen bei Salon Boumlik! ',
      'Guten Tag! Sehr gerne helfe ich Ihnen weiter: ',
    ];
  }
  if (lang === 'hi') {
    return [
      'नमस्ते, Salon Boumlik में आपका स्वागत है! ',
      'नमस्ते! आपकी मदद करके खुशी होगी: ',
    ];
  }
  if (lang === 'amz') {
    return [
      'ⴰⵣⵓⵍ ⴷ ⵎⵔⵃⴱⴰ ⵖⵓⵔ Salon Boumlik! ',
      'ⴰⵣⵓⵍ! ⵙ ⵜⵓⵎⵔⵜ ⴰⴷ ⴽ ⴰⵡⵙⵖ: ',
    ];
  }
  return [
    'وعليكم السلام ورحمة الله! بخير والحمد لله، مرحباً بك في صالون بومليك.\n',
    'أهلاً وسهلاً بك خويا في صالون بومليك بتارودانت! بكل فرح:\n',
    'مرحباً بك! على الرأس والعين، ها هي التفاصيل لي سولتي عليها:\n',
    'وعليكم السلام! نورتينا، تفضل ها الجواب المباشر:\n',
  ];
}

export function getPureGreetingReplies(lang: Language, barbersLine: string): string[] {
  if (lang === 'fr') {
    return [
      `Bonjour, ça va très bien merci ! Bienvenue chez Salon Boumlik (Taroudant) 👋\nJe peux vérifier pour vous :\n• Les créneaux libres vs réservés (${barbersLine})\n• Les horaires d’ouverture et l’itinéraire\n• Les tarifs, packs ou conseils de coupe\n\nQue voulez-vous consulter en premier ?`,
      `Salut et bienvenue chez Salon Boumlik ! 💈\nDites-moi si vous souhaitez voir les disponibilités d’un barbier (${barbersLine}), nos tarifs ou recevoir une recommandation de coupe adaptée à votre visage.`,
      `Ravie de vous aider à Taroudant ! Vous voulez vérifier un créneau libre aujourd’hui/demain, voir les prix ou choisir un style de coupe & barbe ?`,
    ];
  }
  if (lang === 'en') {
    return [
      `Hello! Doing great, welcome to Salon Boumlik (Taroudant) 👋\nI can help you check:\n• Live free vs. booked slots (${barbersLine})\n• Opening hours, pricing & directions\n• Tailored haircut & beard suggestions\n\nWhat would you like to check first?`,
      `Hi and welcome to Salon Boumlik! 💈 Ask me about any barber's open times (${barbersLine}), service prices, or a haircut style recommendation.`,
      `Welcome! Looking for an open slot today or tomorrow, directions to the salon, or a fresh haircut suggestion? Just ask!`,
    ];
  }
  if (lang === 'es') {
    return [
      `¡Hola! Todo muy bien, bienvenido a Salon Boumlik (Taroudant) 👋\nPuedo ayudarte con horarios, dirección, turnos disponibles (${barbersLine}), precios y consejos de corte.`,
      `¡Buenas! Encantado de atenderte en Salon Boumlik. ¿Quieres ver turnos libres, precios o consejos para tu corte y barba?`,
    ];
  }
  if (lang === 'zh') {
    return [
      `您好！一切顺利，欢迎来到塔鲁丹特 Salon Boumlik 👋\n我可以帮您查询：\n• 实时空位与已约时段 (${barbersLine})\n• 营业时间、价目表与门店位置\n• 适合您脸型的发型与胡须建议\n\n您想先了解哪一项？`,
      `你好，欢迎来到 Salon Boumlik！💈 您可以问我任意理发师的空余时间 (${barbersLine})、价格或发型建议。`,
    ];
  }
  if (lang === 'pt') {
    return [
      `Olá! Tudo ótimo, bem-vindo ao Salon Boumlik (Taroudant) 👋\nPosso ajudar com:\n• Horários livres vs. ocupados (${barbersLine})\n• Horário de funcionamento, preços e localização\n• Sugestões de corte e barba\n\nO que gostaria de ver primeiro?`,
      `Olá e bem-vindo ao Salon Boumlik! 💈 Pergunte sobre vagas dos barbeiros (${barbersLine}), preços ou dicas de corte.`,
    ];
  }
  if (lang === 'de') {
    return [
      `Hallo! Alles bestens, willkommen bei Salon Boumlik (Taroudant) 👋\nIch kann für Sie prüfen:\n• Live freie vs. gebuchte Termine (${barbersLine})\n• Öffnungszeiten, Preise & Anfahrt\n• Passende Haarschnitt- & Bart-Empfehlungen\n\nWas möchten Sie zuerst ansehen?`,
      `Hallo und willkommen bei Salon Boumlik! 💈 Fragen Sie nach freien Zeiten (${barbersLine}), Preisen oder einer Stil-Empfehlung.`,
    ];
  }
  if (lang === 'hi') {
    return [
      `नमस्ते! सब बढ़िया है, तारूदांत में सैलून बूमलिक में आपका स्वागत है 👋\nमैं आपकी मदद कर सकता हूँ:\n• लाइव खाली बनाम बुक किए गए स्लॉट (${barbersLine})\n• खुलने का समय, कीमतें और लोकेशन\n• हेयरकट और दाढ़ी के सुझाव\n\nआप पहले क्या देखना चाहेंगे?`,
      `नमस्ते और सैलून बूमलिक में स्वागत है! 💈 किसी भी नाई के खाली समय (${barbersLine}), सेवाओं की कीमत या हेयरकट सलाह के बारे में पूछें।`,
    ];
  }
  if (lang === 'amz') {
    return [
      `ⴰⵣⵓⵍ, ⵎⵔⵃⴱⴰ ⵖⵓⵔ Salon Boumlik (Taroudant) 👋\nⵥⴹⴰⵕⵖ ⴰⴷ ⴽ ⴰⵡⵙⵖ ⵙ:\n• ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ (${barbersLine})\n• ⵉⵎⵉⵔⵏ, ⵉⵜⵉⴳⵏ ⴷ ⵓⴷⵖⴰⵔ\n• ⵜⴰⴽⵔⴹⴰ ⵉⵎⵙⴰⵙⴰⵏ ⴷ ⵡⵓⴷⵎ ⵏⵏⴽ`,
    ];
  }
  return [
    `وعليكم السلام ورحمة الله! لاباس الحمد لله، مرحباً بك في صالون بومليك 👋\n\nكيفاش نقدر نعاونك اليوم خويا؟ تقدر تسولني على الأوقات الخاوية، الأثمنة، العنوان، ولا تكتب «بغيت نحسن».`,
    `أهلاً وسهلاً خويا، كلشي بخير والحمد لله! نورتي صالون بومليك 💈\n\nقول ليا غير آش بغيتي: تحسينة جديدة، أوقات أي حلاق (${barbersLine})، ولا أثمنة الخدمات؟`,
    `مرحباً بك في صالون بومليك بتارودانت! ✨\n\nسولني مباشرة بالدارجة ولا العربية على الأوقات الفارغة، العنوان، الأثمنة، أو اختار من الأزرار التحت.`,
  ];
}

export function getThanksReplies(lang: Language): string[] {
  if (lang === 'fr') {
    return [
      'Avec grand plaisir ! Nous sommes à votre service à Taroudant. N’hésitez pas si vous avez d’autres questions ou souhaitez réserver.',
      'Je vous en prie ! Au plaisir de vous accueillir très vite chez Salon Boumlik.',
      'Merci à vous ! Si vous voulez bloquer un créneau avant qu’il ne soit pris, utilisez « Réserver maintenant ».',
    ];
  }
  if (lang === 'en') {
    return [
      'You are very welcome! Happy to help anytime. Let me know if you want to check open times or book a slot.',
      'My pleasure! Hope to see you soon at Salon Boumlik in Taroudant.',
      'Anytime! Feel free to ask about another barber or tap Book Now whenever you are ready.',
    ];
  }
  if (lang === 'es') {
    return [
      '¡Con mucho gusto! Estamos a tu servicio en Taroudant cuando quieras reservar o consultar.',
      '¡De nada! Será un placer recibirte pronto en Salon Boumlik.',
    ];
  }
  if (lang === 'zh') {
    return [
      '不客气！随时很高兴为您服务。如需查看空余时段或预约，请随时告诉我。',
      '我的荣幸！期待很快在塔鲁丹特 Salon Boumlik 见到您。',
    ];
  }
  if (lang === 'pt') {
    return [
      'Com todo o gosto! Estamos ao seu dispor em Taroudant sempre que quiser consultar ou reservar.',
      'De nada! Esperamos recebê-lo em breve no Salon Boumlik.',
    ];
  }
  if (lang === 'de') {
    return [
      'Sehr gerne! Wir sind jederzeit in Taroudant für Sie da, wenn Sie Fragen haben oder buchen möchten.',
      'Gern geschehen! Wir freuen uns, Sie bald bei Salon Boumlik begrüßen zu dürfen.',
    ];
  }
  if (lang === 'hi') {
    return [
      'आपका स्वागत है! हम तारूदांत में आपकी सेवा के लिए हमेशा तैयार हैं। बुकिंग के लिए कभी भी पूछें।',
      'कोई बात नहीं! सैलून बूमलिक में जल्द ही आपसे मिलने की उम्मीद है।',
    ];
  }
  if (lang === 'amz') {
    return [
      'ⵙ ⵜⵓⵎⵔⵜ! ⵏⵍⵍⴰ ⴷⴰ ⵖⵓⵔ Salon Boumlik ⵉ ⵜⵡⵓⵔⵉ ⵏⵏⴽ ⴽⵓ ⴰⴽⵓⴷ.',
    ];
  }
  return [
    'على الرأس والعين! مرحباً بك في صالون بومليك بتارودانت في أي وقت. إذا احتجتي تحجز موعد أو تعرف الأوقات الفارغة، أنا هنا.',
    'العفو خويا، بارك الله فيك! بالصحة والراحة مسبقاً، وإذا بغيتي تشد نوبتك تقدر تضغط على «احجز موعد الآن» وقتما بغيتي.',
    'الله يحفظك! تشرفنا بتواصلك، ونتمناو نشوفوك قريباً في صالون بومليك.',
    'لاشكر على واجب! إذا جاك أي استفسار آخر على حلاق معين أو قصة شعر مرحباً بك.',
  ];
}

export function getFallbackClarificationReplies(lang: Language): string[] {
  if (lang === 'fr') {
    return [
      'Désolé, je n’ai pas bien compris votre question 😅\n\nVouliez-vous consulter nos horaires, notre adresse ou réserver un rendez-vous ? Choisissez un sujet ci-dessous :',
      'Je n’ai pas saisi votre demande clairement 🙏 Souhaitez-vous prendre rendez-vous, voir les horaires d’ouverture ou connaître l’adresse du salon ?',
    ];
  }
  if (lang === 'en') {
    return [
      "Sorry, I didn't quite understand your question 😅\n\nDid you want to book an appointment, check opening hours, or see salon location & prices? Tap an option below:",
      "I'm not sure I understood that clearly 🙏 Pick a quick topic below such as Book Now, Opening Hours, or Salon Location:",
    ];
  }
  if (lang === 'es') {
    return [
      'Perdona, no entendí bien tu mensaje 😅\n\n¿Querías reservar una cita, consultar los horarios o ver la ubicación del salón? Elige una opción abajo:',
    ];
  }
  if (lang === 'zh') {
    return [
      '抱歉，我不太明白您的问题 😅\n\n您是想预约理发、查看营业时间，还是了解地址与价格？请点击下方快捷选项：',
    ];
  }
  if (lang === 'pt') {
    return [
      'Desculpe, não percebi bem a sua pergunta 😅\n\nQueria marcar um horário, ver o horário de funcionamento ou saber a localização e preços? Escolha abaixo:',
    ];
  }
  if (lang === 'de') {
    return [
      'Entschuldigung, ich habe Ihre Frage nicht ganz verstanden 😅\n\nMöchten Sie einen Termin buchen, Öffnungszeiten prüfen oder Adresse & Preise sehen? Wählen Sie unten eine Option:',
    ];
  }
  if (lang === 'hi') {
    return [
      'क्षमा करें, मैं आपका प्रश्न ठीक से समझ नहीं पाया 😅\n\nक्या आप अपॉइंटमेंट बुक करना, समय देखना, या सैलून का पता व कीमत जानना चाहते हैं? नीचे एक विकल्प चुनें:',
    ];
  }
  if (lang === 'amz') {
    return [
      'ⵙⵓⵔⴼ ⵉⵢⵉ, ⵓⵔ ⴼⵀⵉⵎⵖ ⵎⵍⵉⵃ ⵜⴰⴱⵔⴰⵜ ⵏⵏⴽ 😅\n\nⵉⵙ ⵜⵔⵉⴷ ⴰⴷ ⵜⵃⵊⵣⴷ ⵜⴰⵎⵓⴷⵉⵜ, ⵉⵎⵉⵔⵏ ⵏ ⵜⵡⵓⵔⵉ, ⵏⵖ ⴰⴷⵖⴰⵔ ⵏ ⵙⴰⵍⵓⵏ? ⵙⵜⵢ ⴷⴷⴰⵡ-ⴰⵙ:',
    ];
  }
  return [
    'سمح ليا خويا، ما فهمتكش مزيان 😅\n\nياكما بغيتي تحجز موعد، تعرف ساعات العمل، ولا تشوف موقع الصالون والأثمنة؟ اختار من الأزرار التحت:',
    'عذراً خويا، ما فهمتكش مزيان 🙏 واش بغيتي تسول على حجز موعد، ساعات العمل، موقع الصالون، ولا قصة مناسبة؟ اضغط على الزر لي بغيتي التحت:',
  ];
}

export function getConversationalQuestionReadyReplies(lang: Language): string[] {
  if (lang === 'fr') {
    return [
      'Bien sûr, je vous écoute avec plaisir ! 😊\nPosez votre question directement (horaires, tarifs, créneaux d’un barbier, adresse ou conseil de coupe).',
      'Allez-y, demandez ce que vous voulez ! Je suis là pour vous renseigner rapidement sur Salon Boumlik.',
    ];
  }
  if (lang === 'en') {
    return [
      'Of course, go right ahead! 😊\nFeel free to ask me anything about open slots, barber schedules, pricing, directions, or haircut advice.',
      "Sure thing! Ask away—I'm happy to help with whatever you need at Salon Boumlik.",
    ];
  }
  if (lang === 'es') {
    return [
      '¡Claro, dime con confianza! 😊\nPuedes preguntarme por horarios, precios, turnos libres, dirección o consejos de corte.',
    ];
  }
  if (lang === 'zh') {
    return [
      '当然可以，请随时提问！😊\n您可以问我空余时段、理发师排班、价格、地址或发型建议。',
    ];
  }
  if (lang === 'pt') {
    return [
      'Claro, pode perguntar à vontade! 😊\nPosso ajudar com horários livres, preços, localização ou sugestões de corte.',
    ];
  }
  if (lang === 'de') {
    return [
      'Natürlich, fragen Sie gerne! 😊\nIch helfe Ihnen bei freien Terminen, Preisen, Anfahrt oder Schnitt-Tipps.',
    ];
  }
  if (lang === 'hi') {
    return [
      'बिल्कुल, बेझिझक पूछें! 😊\nआप खाली स्लॉट, नाई के समय, कीमतें, पता या हेयरकट सलाह के बारे में कुछ भी पूछ सकते हैं।',
    ];
  }
  if (lang === 'amz') {
    return [
      'ⴰⵡⴰⵀ, ⵙⵙⵓⵍ ⵙ ⵜⵓⵎⵔⵜ! 😊\nⵜⵥⴹⴰⵕⴷ ⴰⴷ ⵜⵙⵙⵓⵍⴷ ⵖⴼ ⵉⵎⵉⵔⵏ, ⵉⵜⵉⴳⵏ, ⴰⴷⵖⴰⵔ, ⵏⵖ ⵜⴰⴽⵔⴹⴰ.',
    ];
  }
  return [
    'مرحباً بك خويا، تفضل سولني على راحتك! 😊\nأنا هنا نجاوبك على أي حاجة: الأوقات الخاوية، شكون مسالي دابا، الأثمنة، العنوان، ولا نصيحة لقصة مناسبة.',
    'على الرأس والعين خويا، غير سولني فاش ما بغيتي! 💈\nقول ليا غير شنو باغي تعرف على صالون بومليك وغادي نعاونك دغيا.',
  ];
}

export function getConversationalUnderstandingReplies(
  lang: Language,
  activeBarberName?: string | null
): string[] {
  const barberNoteAr = activeBarberName
    ? ` (كنا كنهضرو على ${activeBarberName})`
    : '';
  const barberNoteFr = activeBarberName
    ? ` (nous parlions de ${activeBarberName})`
    : '';
  const barberNoteEn = activeBarberName
    ? ` (we were checking ${activeBarberName})`
    : '';
  const barberNoteOther = activeBarberName ? ` (${activeBarberName})` : '';

  if (lang === 'fr') {
    return [
      `Oui, tout à fait compris ! 👍${barberNoteFr}\nVous pouvez continuer votre question ou choisir un sujet ci-dessous.`,
      `C’est bien noté ! ✨ Dites-moi comment je peux vous aider ensuite (créneau libre, tarif, itinéraire ou conseil de coupe).`,
    ];
  }
  if (lang === 'en') {
    return [
      `Yes, I got you! 👍${barberNoteEn}\nFeel free to continue your question or pick an option below.`,
      `Crystal clear! ✨ Let me know what you'd like to check next—open slots, prices, directions, or style advice.`,
    ];
  }
  if (lang === 'es') {
    return [
      `¡Sí, entendido perfectamente! 👍${barberNoteOther}\nPuedes seguir con tu consulta o elegir una opción abajo.`,
    ];
  }
  if (lang === 'zh') {
    return [
      `明白，完全清楚！👍${barberNoteOther}\n您可以继续提问，或点击下方快捷选项。`,
    ];
  }
  if (lang === 'pt') {
    return [
      `Sim, percebi perfeitamente! 👍${barberNoteOther}\nPode continuar a sua pergunta ou escolher uma opção abaixo.`,
    ];
  }
  if (lang === 'de') {
    return [
      `Ja, alles klar verstanden! 👍${barberNoteOther}\nStellen Sie gerne Ihre nächste Frage oder wählen Sie unten eine Option.`,
    ];
  }
  if (lang === 'hi') {
    return [
      `जी हाँ, बिल्कुल समझ गया! 👍${barberNoteOther}\nआप अपना सवाल जारी रख सकते हैं या नीचे से कोई विकल्प चुन सकते हैं।`,
    ];
  }
  if (lang === 'amz') {
    return [
      `ⵢⴰⵀ, ⴼⵀⵉⵎⵖ ⴽ ⵎⵍⵉⵃ! 👍${barberNoteOther}\nⵜⵥⴹⴰⵕⴷ ⴰⴷ ⵜⵙⵎⴷⴷ ⴰⵙⵇⵙⵉ ⵏⵏⴽ ⵏⵖ ⵜⵙⵜⵢⴷ ⴷⴷⴰⵡ-ⴰⵙ.`,
    ];
  }
  return [
    `أيه خويا، فهمتك مزيان وواضح 100%! 👍${barberNoteAr}\nتفضل كمل سؤالك ولا اختار من الأزرار التحت باش نعاونك دغيا.`,
    `واضح خويا على الرأس والعين! ✨${barberNoteAr}\nإلى باقي عندك أي استفسار على الأوقات الخاوية، الحلاقين، ولا الحجز قولها ليا مباشرة.`,
  ];
}

export function getShortAffirmationReplies(
  lang: Language,
  context: {
    mode: 'step1_barber' | 'step2_service' | 'barber_active' | 'clarification' | 'general';
    barberName?: string | null;
  }
): string[] {
  const shortBarber = context.barberName ? context.barberName.split(' ')[0] : '';

  if (context.mode === 'step1_barber') {
    if (lang === 'fr') {
      return ['Parfait ! 👍 Choisissez directement votre barbier parmi les boutons ci-dessous pour continuer.'];
    }
    if (lang === 'en') {
      return ['Awesome! 👍 Simply tap your preferred barber below so we can continue.'];
    }
    if (lang === 'es') {
      return ['¡Perfecto! 👍 Elige tu barbero en los botones de abajo para continuar.'];
    }
    if (lang === 'zh') {
      return ['太好了！👍 请在下方按钮中直接选择您喜欢的理发师以继续。'];
    }
    if (lang === 'pt') {
      return ['Perfeito! 👍 Escolha o seu barbeiro nos botões abaixo para continuar.'];
    }
    if (lang === 'de') {
      return ['Perfekt! 👍 Wählen Sie unten direkt Ihren Barber aus, um fortzufahren.'];
    }
    if (lang === 'hi') {
      return ['बहुत बढ़िया! 👍 आगे बढ़ने के लिए नीचे दिए गए बटनों में से अपना पसंदीदा नाई चुनें।'];
    }
    if (lang === 'amz') {
      return ['ⵉⴼⵓⵍⴽⵉ! 👍 ⵙⵜⵢ ⴰⵎⴽⵔⴰⴹ ⵏⵏⴽ ⵙⴳ ⵉⵇⴼⴰⵍⵏ ⴷⴷⴰⵡ-ⴰⵙ ⴰⴷ ⵏⵙⵎⴷ.'];
    }
    return [
      'مزيان بزاف خويا! 👍 اختار غير الحلاق لي بغيتي من الأزرار التحت وغادي نكملو دغيا.',
      'واخا على الراس والعين! ✨ ضغط غير على سمية الحلاق لي مرتاح معاه التحت ونطلع ليك الخطوة الجاية.',
    ];
  }

  if (context.mode === 'step2_service') {
    if (lang === 'fr') {
      return [`Très bien avec ${context.barberName || 'votre barbier'} ! 👍 Choisissez votre prestation ci-dessous (Coupe, Barbe, Coupe + Barbe ou Protéine).`];
    }
    if (lang === 'en') {
      return [`Great with ${context.barberName || 'your barber'}! 👍 Pick the service you want below (Haircut, Beard, Combo, or Protein).`];
    }
    if (lang === 'es') {
      return [`¡Muy bien con ${context.barberName || 'tu barbero'}! 👍 Elige el servicio abajo para ver los turnos libres.`];
    }
    if (lang === 'zh') {
      return [`已选 ${context.barberName || '理发师'}！👍 请在下方选择您需要的服务（剪发、修须、套餐或护理）。`];
    }
    if (lang === 'pt') {
      return [`Ótimo com ${context.barberName || 'o seu barbeiro'}! 👍 Escolha o serviço abaixo para ver os horários livres.`];
    }
    if (lang === 'de') {
      return [`Super mit ${context.barberName || 'Ihrem Barber'}! 👍 Wählen Sie unten Ihren Service, um freie Termine zu sehen.`];
    }
    if (lang === 'hi') {
      return [`${context.barberName || 'आपके नाई'} के साथ बढ़िया चयन! 👍 खाली स्लॉट देखने के लिए नीचे अपनी सेवा चुनें।`];
    }
    if (lang === 'amz') {
      return [`ⵉⴼⵓⵍⴽⵉ ⴷ ${context.barberName || 'ⵓⵎⴽⵔⴰⴹ'}! 👍 ⵙⵜⵢ ⵜⴰⵏⴰⴼⵓⵜ ⵏⵏⴽ ⴷⴷⴰⵡ-ⴰⵙ.`];
    }
    return [
      `مزيان خويا، مع ${context.barberName || 'الحلاق'} نيت! 👍 اختار غير الخدمة لي بغيتي دير من الأزرار التحت (حسانة، طراساج، بجوج، ولا بروتين) باش نوريك الأوقات الخاوية.`,
      `واخا ناضي! ✨ ضغط على الخدمة لي باغي التحت ونعرض ليك الساعات المتوفرة عند ${shortBarber || 'الحلاق'}.`,
    ];
  }

  if (context.mode === 'barber_active' && context.barberName) {
    if (lang === 'fr') {
      return [
        `Parfait ! 👍 Cliquez sur « Réserver avec ${shortBarber} » ci-dessous pour bloquer votre heure, ou dites-moi si vous voulez vérifier un autre créneau.`,
      ];
    }
    if (lang === 'en') {
      return [
        `Sounds good! 👍 Tap "Book with ${shortBarber}" below to lock in your slot, or let me know if you want to check another time.`,
      ];
    }
    if (lang === 'es') {
      return [
        `¡Genial! 👍 Pulsa abajo para reservar con ${shortBarber}, o dime si prefieres revisar otro horario.`,
      ];
    }
    if (lang === 'zh') {
      return [
        `太好了！👍 点击下方“预约 ${shortBarber}”锁定您的时段，或告诉我您想查看其他时间。`,
      ];
    }
    if (lang === 'pt') {
      return [
        `Perfeito! 👍 Toque abaixo para reservar com ${shortBarber}, ou diga-me se pretende ver outro horário.`,
      ];
    }
    if (lang === 'de') {
      return [
        `Klingt super! 👍 Tippen Sie unten auf „Bei ${shortBarber} buchen“, oder sagen Sie mir Bescheid, falls Sie eine andere Uhrzeit prüfen möchten.`,
      ];
    }
    if (lang === 'hi') {
      return [
        `बढ़िया! 👍 अपना स्लॉट पक्का करने के लिए नीचे "${shortBarber} के साथ बुक करें" दबाएं, या दूसरा समय देखने के लिए बताएं।`,
      ];
    }
    if (lang === 'amz') {
      return [
        `ⵉⴼⵓⵍⴽⵉ! 👍 ⴰⴷⵔ ⵖⴼ «ⵃⵊⵣ» ⴷ ${shortBarber} ⴷⴷⴰⵡ-ⴰⵙ ⵏⵖ ⵙⵙⵓⵍ ⵖⴼ ⵡⴰⴽⵓⴷ ⵢⴰⴹⵏ.`,
      ];
    }
    return [
      `مزيان بزاف خويا! 👍 تقدر تثبّت نوبتك دابا مع ${context.barberName} بالضغط على زر «احجز عند ${shortBarber}» التحت، ولا قول ليا إلى بغيتي تشوف شي ساعة أخرى.`,
      `صافي ناضي خويا! ✨ ضغط غير على «احجز عند ${shortBarber}» التحت باش تشد بلاصتك قبل ما تعمر، ومرحباً بك!`,
    ];
  }

  if (context.mode === 'clarification') {
    if (lang === 'fr') {
      return ['Parfait ! 👍 Sélectionnez le sujet qui vous intéresse ci-dessous (Réservation, Horaires, Adresse ou Tarifs) pour que je vous réponde tout de suite.'];
    }
    if (lang === 'en') {
      return ['Great! 👍 Tap the topic you meant below (Book Now, Hours, Location, or Prices) and I will help right away.'];
    }
    if (lang === 'es') {
      return ['¡Perfecto! 👍 Selecciona el tema abajo (Reservar, Horarios, Ubicación o Precios) y te ayudo al instante.'];
    }
    if (lang === 'zh') {
      return ['好的！👍 请点击下方您想了解的主题（预约、营业时间、地址或价格），我立即为您解答。'];
    }
    if (lang === 'pt') {
      return ['Perfeito! 👍 Escolha o tema abaixo (Reservar, Horários, Localização ou Preços) para responder já.'];
    }
    if (lang === 'de') {
      return ['Super! 👍 Wählen Sie unten das passende Thema (Buchen, Zeiten, Adresse oder Preise), ich helfe sofort weiter.'];
    }
    if (lang === 'hi') {
      return ['बढ़िया! 👍 नीचे अपना विषय चुनें (बुक करें, समय, पता या कीमतें) और मैं तुरंत मदद करूँगा।'];
    }
    return [
      'واخا خويا! 👍 اختار غير الموضوع لي بغيتي من الأزرار التحت (حجز موعد، ساعات العمل، موقع الصالون، ولا الأثمنة) باش نجاوبك نيشان.',
    ];
  }

  if (lang === 'fr') {
    return [
      'Parfait ! 👍 Si tout est bon pour vous, vous pouvez réserver directement ou choisir une option ci-dessous.',
      'Très bien ! ✨ Dites-moi comment je peux vous aider ensuite, ou réservez votre créneau en un clic.',
    ];
  }
  if (lang === 'en') {
    return [
      'Sounds great! 👍 You can tap "Book Now" below anytime or pick another quick question.',
      'Awesome! ✨ Let me know what else you want to check—slots, prices, directions, or haircut ideas.',
    ];
  }
  if (lang === 'es') {
    return [
      '¡Perfecto! 👍 Cuando quieras puedes pulsar "Reservar ahora" abajo o preguntarme cualquier otra duda.',
    ];
  }
  if (lang === 'zh') {
    return [
      '太好了！👍 您随时可以点击下方“立即预约”或选择其他问题。',
    ];
  }
  if (lang === 'pt') {
    return [
      'Perfeito! 👍 Pode tocar em "Reservar agora" abaixo ou escolher outra opção.',
    ];
  }
  if (lang === 'de') {
    return [
      'Klingt super! 👍 Sie können jederzeit unten auf „Jetzt buchen“ tippen oder eine weitere Frage stellen.',
    ];
  }
  if (lang === 'hi') {
    return [
      'बहुत अच्छा! 👍 आप कभी भी नीचे "अभी बुक करें" दबा सकते हैं या कोई और सवाल पूछ सकते हैं।',
    ];
  }
  if (lang === 'amz') {
    return [
      'ⵉⴼⵓⵍⴽⵉ! 👍 ⵜⵥⴹⴰⵕⴷ ⴰⴷ ⵜⵃⵊⵣⴷ ⴷⵖⵉ ⵏⵖ ⵜⵙⵙⵓⵍⴷ ⵖⴼ ⴽⵔⴰ ⵏ ⵜⵖⴰⵡⵙⴰ ⵢⴰⴹⵏ.',
    ];
  }
  return [
    'مزيان خويا، على الراس والعين! 👍 إلى بغيتي تكمل دابا، تقدر تضغط على «احجز موعد الآن» ولا تختار من الأزرار التحت.',
    'واخا ناضي خويا! ✨ قول ليا شنو بغيتي تعرف دابا (الأوقات الخاوية، الأثمنة، العنوان، ولا قصة مناسبة) وأنا معاك.',
    'صافي تمام خويا! 👌 إلى واجد تحسن تقدر تحجز نوبتك مباشرة من الزر التحت، ولا سولني على أي تفاصيل أخرى.',
  ];
}

export function getShortNegationAlternativeReplies(
  lang: Language,
  context: {
    mode: 'step1_barber' | 'step2_service' | 'barber_active' | 'clarification' | 'general';
    barberName?: string | null;
    otherBarberName?: string | null;
  }
): string[] {
  const shortBarber = context.barberName ? context.barberName.split(' ')[0] : '';
  const shortOther = context.otherBarberName ? context.otherBarberName.split(' ')[0] : '';

  if (context.mode === 'step1_barber') {
    if (lang === 'fr') {
      return ['Pas de souci ! 👌 Si vous ne souhaitez pas choisir de barbier maintenant, je peux vous montrer les créneaux libres aujourd’hui, nos tarifs ou des idées de coupes ci-dessous.'];
    }
    if (lang === 'en') {
      return ['No problem at all! 👌 If you’d rather wait before picking a barber, check today’s open slots, prices, or haircut ideas below.'];
    }
    if (lang === 'es') {
      return ['¡Sin problema! 👌 Si prefieres no elegir barbero ahora, puedes ver los horarios libres de hoy o las tarifas abajo.'];
    }
    if (lang === 'zh') {
      return ['没关系！👌 如果您暂时不想选理发师，可以在下方查看今日空余时段、价格或发型建议。'];
    }
    if (lang === 'pt') {
      return ['Sem problema! 👌 Se preferir não escolher barbeiro agora, veja abaixo os horários livres de hoje ou os preços.'];
    }
    if (lang === 'de') {
      return ['Kein Problem! 👌 Wenn Sie noch keinen Barber wählen möchten, sehen Sie unten freie Termine heute oder unsere Preise.'];
    }
    if (lang === 'hi') {
      return ['कोई बात नहीं! 👌 यदि आप अभी नाई नहीं चुनना चाहते, तो नीचे आज के खाली स्लॉट, कीमतें या हेयरकट सुझाव देखें।'];
    }
    return [
      'ما كاين حتى مشكل خويا! 👌 إلى ما بغيتيش تختار الحلاق دابا، نقدر نوريك الأوقات الخاوية اليوم، قائمة الأثمنة، ولا نقترح عليك قصة مناسبة. اختار لي عجبك التحت:',
    ];
  }

  if (context.mode === 'step2_service') {
    if (lang === 'fr') {
      return [`Aucun problème ! 👌 Préférez-vous changer de barbier${shortOther ? ` (voir ${shortOther})` : ''} ou consulter d’abord nos tarifs et créneaux ?`];
    }
    if (lang === 'en') {
      return [`No worries! 👌 Would you like to switch to another barber${shortOther ? ` (such as ${shortOther})` : ''} or view services & prices first?`];
    }
    if (lang === 'es') {
      return [`¡Sin problema! 👌 ¿Prefieres cambiar a otro barbero${shortOther ? ` (${shortOther})` : ''} o ver precios y horarios primero?`];
    }
    if (lang === 'zh') {
      return [`没问题！👌 您想换一位理发师${shortOther ? `（如 ${shortOther}）` : ''}，还是先查看服务价格和空位？`];
    }
    if (lang === 'pt') {
      return [`Sem problema! 👌 Prefere mudar de barbeiro${shortOther ? ` (ver ${shortOther})` : ''} ou consultar preços e horários primeiro?`];
    }
    if (lang === 'de') {
      return [`Kein Problem! 👌 Möchten Sie einen anderen Barber wählen${shortOther ? ` (z. B. ${shortOther})` : ''} oder zuerst Preise & Zeiten ansehen?`];
    }
    if (lang === 'hi') {
      return [`कोई चिंता नहीं! 👌 क्या आप किसी अन्य नाई${shortOther ? ` (जैसे ${shortOther})` : ''} को चुनना चाहेंगे या पहले कीमतें व समय देखना चाहेंगे?`];
    }
    return [
      `على خاطرك خويا! 👌 بغيتي نبدلو الحلاق${shortOther ? ` (مثلاً نشوفو ${shortOther})` : ''}، ولا تطل على الأثمنة والأوقات الخاوية قبل ما تقرر؟ اختار من التحت:`,
    ];
  }

  if (context.mode === 'barber_active' && context.barberName) {
    if (lang === 'fr') {
      return [
        `Pas de souci ! 👌 Si ${shortBarber} ou ce créneau ne vous convient pas, vous pouvez vérifier ${shortOther || 'un autre barbier'}, un autre jour (ex : demain) ou les heures calmes ci-dessous.`,
      ];
    }
    if (lang === 'en') {
      return [
        `No problem! 👌 If ${shortBarber} or that time doesn’t work for you, tap below to check ${shortOther || 'another barber'}, tomorrow’s slots, or quieter hours.`,
      ];
    }
    if (lang === 'es') {
      return [
        `¡Sin problema! 👌 Si ${shortBarber} o ese horario no te encaja, revisa abajo ${shortOther || 'otro barbero'}, mañana o las horas más tranquilas.`,
      ];
    }
    if (lang === 'zh') {
      return [
        `没问题！👌 如果 ${shortBarber} 或该时间不合适，请在下方查看 ${shortOther || '其他理发师'}、明天时段或较清闲时段。`,
      ];
    }
    if (lang === 'pt') {
      return [
        `Sem problema! 👌 Se ${shortBarber} ou esse horário não der jeito, veja abaixo ${shortOther || 'outro barbeiro'}, amanhã ou horas mais calmas.`,
      ];
    }
    if (lang === 'de') {
      return [
        `Kein Problem! 👌 Wenn ${shortBarber} oder diese Zeit nicht passt, prüfen Sie unten ${shortOther || 'einen anderen Barber'}, morgen oder ruhigere Zeiten.`,
      ];
    }
    if (lang === 'hi') {
      return [
        `कोई बात नहीं! 👌 यदि ${shortBarber} या वह समय ठीक नहीं है, तो नीचे ${shortOther || 'दूसरे नाई'}, कल के स्लॉट या शांत समय देखें।`,
      ];
    }
    return [
      `ما كاين حتى مشكل خويا! 👌 إلا ما ناسبكش ${shortBarber} أو هاد التوقيت، نقدر نقترح عليك أوقات ${shortOther || 'حلاق آخر'}، ولا نشوفو نهار آخر (مثلاً غداً)، ولا أهدأ وقت بلا زحام. اختار من التحت:`,
    ];
  }

  if (lang === 'fr') {
    return [
      'Pas de problème, prenez votre temps ! 😊 Dites-moi plutôt ce dont vous avez besoin (horaires, adresse, tarifs ou disponibilités) ou choisissez ci-dessous.',
      'Très bien, avec plaisir ! 👌 Si vous cherchez autre chose à propos du salon, écrivez-moi librement ou cliquez sur une option ci-dessous.',
    ];
  }
  if (lang === 'en') {
    return [
      'No problem at all, take your time! 😊 Let me know what else you’d like to check—hours, location, prices, or open slots—or tap an option below.',
      'All good! 👌 Whenever you need info about Salon Boumlik or want to try another option, just let me know.',
    ];
  }
  if (lang === 'es') {
    return [
      '¡Sin problema, tómate tu tiempo! 😊 Dime si prefieres consultar horarios, precios, ubicación o turnos disponibles abajo.',
    ];
  }
  if (lang === 'zh') {
    return [
      '没关系，慢慢考虑！😊 您可以随时告诉我需要查询营业时间、价格、地址或空位，或点击下方选项。',
    ];
  }
  if (lang === 'pt') {
    return [
      'Sem problema, leve o seu tempo! 😊 Diga-me se prefere ver horários, preços, localização ou vagas abaixo.',
    ];
  }
  if (lang === 'de') {
    return [
      'Kein Problem, lassen Sie sich Zeit! 😊 Sagen Sie mir einfach, ob Sie Öffnungszeiten, Preise, Anfahrt oder freie Termine sehen möchten.',
    ];
  }
  if (lang === 'hi') {
    return [
      'कोई बात नहीं, अपना समय लें! 😊 मुझे बताएं कि आप समय, कीमतें, पता या खाली स्लॉट में से क्या देखना चाहते हैं।',
    ];
  }
  if (lang === 'amz') {
    return [
      'ⵓⵔ ⵉⵍⵍⵉ ⵓⵎⵓⴽⵔⵉⵙ! 😊 ⵉⵏⵉ ⵉⵢⵉ ⵎⴰⵜⵜⴰ ⵜⵔⵉⴷ ⴰⴷ ⵜⵙⵙⵏⴷ ⵖⴼ ⵙⴰⵍⵓⵏ ⵏⵖ ⵙⵜⵢ ⴷⴷⴰⵡ-ⴰⵙ.',
    ];
  }
  return [
    'على خاطرك خويا، ما كاين حتى مشكل! 😊 إلى بغيتي تسول على حاجة أخرى بحال أوقات العمل، العنوان، الأثمنة، ولا تشوف وقت آخر خاوي، اختار من التحت ولا كتب ليا مباشرة.',
    'واخا خويا، مرحباً بك فأي وقت! 👌 قول ليا غير شنو لي بغيتي بالضبط أو بدّل الموضوع من الأزرار التحت وأنا فخدمتك.',
  ];
}

/**
 * Moroccan Arabizi phonetic digit equivalents used across dialects.
 */
export const ARABIZI_DIGIT_PHONETIC_MAP: Record<'2' | '3' | '5' | '7' | '9', { arabic: string; latin: string }> = {
  '2': { arabic: 'ء / أ', latin: 'a' },
  '3': { arabic: 'ع', latin: 'a' },
  '5': { arabic: 'خ', latin: 'kh' },
  '7': { arabic: 'ح', latin: 'h' },
  '9': { arabic: 'ق', latin: 'q' },
};

export type SalonIntentId =
  | 'sensitive_internal'
  | 'sensitive_pii'
  | 'greeting'
  | 'affirmation_reaction'
  | 'negation_reaction'
  | 'conversational_check'
  | 'thanks'
  | 'contact_phone'
  | 'quiet_hours'
  | 'opening_hours'
  | 'location'
  | 'availability_crowd'
  | 'barber_team'
  | 'prices_services'
  | 'booking_flow'
  | 'ticket_tracking'
  | 'wifi_loyalty'
  | 'haircut_grooming'
  | 'coloring_unlisted';

export interface SalonIntentDictionaryEntry {
  id: SalonIntentId;
  terms: string[];
  isSensitive?: boolean;
}

/**
 * Master structured Intent Dictionary combining Moroccan Darija regional dialects,
 * Arabic expressions, French/English/Spanish phrases, and Arabizi ('3', '7', '9', '5', '2').
 */
export const SALON_INTENT_DICTIONARY: Record<SalonIntentId, SalonIntentDictionaryEntry> = {
  sensitive_internal: {
    id: 'sensitive_internal',
    terms: DARIJA_SENSITIVE_INTERNAL_TERMS,
    isSensitive: true,
  },
  sensitive_pii: {
    id: 'sensitive_pii',
    terms: DARIJA_SENSITIVE_PII_TERMS,
    isSensitive: true,
  },
  greeting: {
    id: 'greeting',
    terms: DARIJA_GREETING_TERMS,
  },
  affirmation_reaction: {
    id: 'affirmation_reaction',
    terms: DARIJA_AFFIRMATION_REACTION_TERMS,
  },
  negation_reaction: {
    id: 'negation_reaction',
    terms: DARIJA_NEGATION_REACTION_TERMS,
  },
  conversational_check: {
    id: 'conversational_check',
    terms: DARIJA_CONVERSATIONAL_CHECK_TERMS,
  },
  thanks: {
    id: 'thanks',
    terms: DARIJA_THANKS_POLITE_TERMS,
  },
  contact_phone: {
    id: 'contact_phone',
    terms: DARIJA_NUMBER_CONTACT_TERMS,
  },
  quiet_hours: {
    id: 'quiet_hours',
    terms: DARIJA_QUIET_TIME_TERMS,
  },
  opening_hours: {
    id: 'opening_hours',
    terms: DARIJA_HOURS_TERMS,
  },
  location: {
    id: 'location',
    terms: DARIJA_LOCATION_TERMS,
  },
  availability_crowd: {
    id: 'availability_crowd',
    terms: DARIJA_SLOTS_AVAILABILITY_TERMS,
  },
  barber_team: {
    id: 'barber_team',
    terms: DARIJA_TEAM_TERMS,
  },
  prices_services: {
    id: 'prices_services',
    terms: DARIJA_PRICE_TERMS,
  },
  booking_flow: {
    id: 'booking_flow',
    terms: DARIJA_BOOKING_FLOW_TERMS,
  },
  ticket_tracking: {
    id: 'ticket_tracking',
    terms: DARIJA_TICKET_TRACKING_TERMS,
  },
  wifi_loyalty: {
    id: 'wifi_loyalty',
    terms: DARIJA_WIFI_LOYALTY_TERMS,
  },
  haircut_grooming: {
    id: 'haircut_grooming',
    terms: DARIJA_HAIRCUT_GROOMING_TERMS,
  },
  coloring_unlisted: {
    id: 'coloring_unlisted',
    terms: DARIJA_COLORING_TERMS,
  },
};

