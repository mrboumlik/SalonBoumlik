import { Language } from '../types';
import { pickVariedTemplate } from '../data/darijaDictionary';

export type StyleFaceShapeId = 'oval' | 'round' | 'square' | 'oblong' | 'heart' | 'unsure';
export type StyleHairTypeId = 'straight' | 'wavy' | 'curly' | 'coarse' | 'fine' | 'short_sides';
export type StyleBeardPrefId = 'none' | 'light_stubble' | 'boxed_trimmed' | 'full_groomed';
export type StyleLookGoalId = 'modern_fade' | 'classic_clean' | 'low_maintenance' | 'vip_occasion';

export interface StyleSelectionInput {
  faceShape: StyleFaceShapeId;
  hairType: StyleHairTypeId;
  beardPref: StyleBeardPrefId;
  lookGoal: StyleLookGoalId;
  extraNote?: string;
}

export interface StyleServiceInfo {
  name: string;
  priceMAD: number;
  durationMinutes: number;
  description: string;
}

export interface StyleBundleInfo {
  label: string;
  priceMAD: number;
}

export interface StyleContextInfo {
  services: StyleServiceInfo[];
  bundles: StyleBundleInfo[];
}

interface CutOption {
  title: string;
  specs: string;
  reason: string;
  effort: string;
}

interface NoteAnalysis {
  rawNote: string;
  keepTopLength: boolean;
  softSidesNoZero: boolean;
  foreheadOrReceding: boolean;
  sensitiveSkin: boolean;
  crownCowlick: boolean;
  highSkinContrast: boolean;
}

function normSimple(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[àáâãäå]/g, 'a')
    .replace(/[èéêë]/g, 'e')
    .replace(/[ìíîï]/g, 'i')
    .replace(/[òóôö]/g, 'o')
    .replace(/[ùúûü]/g, 'u')
    .replace(/ç/g, 'c')
    .replace(/ñ/g, 'n')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesAny(text: string, terms: string[]): boolean {
  return terms.some((t) => text.includes(normSimple(t)));
}

export function analyzeBarberingNote(rawNote: string): NoteAnalysis {
  const clean = rawNote.trim();
  const n = normSimple(clean);
  return {
    rawNote: clean,
    keepTopLength: matchesAny(n, [
      'نخلي الطول',
      'خلي الطول',
      'طول الفوق',
      'ما تنقصش الفوق',
      'ماتنقصش بزاف',
      'طويل الفوق',
      'شعر طويل',
      'keep length',
      'length on top',
      'leave top',
      'garder longueur',
      'longueur au-dessus',
      'garder de la longueur',
      'mantener largo',
    ]),
    softSidesNoZero: matchesAny(n, [
      'بلا زيرو',
      'بدون زيرو',
      'تدريج خفيف',
      'تدرج خفيف',
      'الجناب خفاف',
      'ما تقرعش',
      'بالمقص',
      'no zero',
      'not too short',
      'low taper',
      'scissor sides',
      'pas de blanc',
      'degrade bas',
      'pas trop court',
      'degradado bajo',
    ]),
    foreheadOrReceding: matchesAny(n, [
      'جبهه عريضه',
      'جبهه',
      'فراغات',
      'تراجع الشعر',
      'خاوي من القدام',
      'خفيف من القدام',
      'صلع',
      'receding',
      'thinning front',
      'high forehead',
      'temples',
      'golfe',
      'front large',
      'calvitie',
      'entradas',
    ]),
    sensitiveSkin: matchesAny(n, [
      'بشره حساسه',
      'حساسيه',
      'حب الشباب',
      'كتحرقني الموس',
      'التهاب',
      'sensitive',
      'razor bumps',
      'irritation',
      'acne',
      'peau sensible',
      'boutons',
      'piel sensible',
    ]),
    crownCowlick: matchesAny(n, [
      'دواره',
      'شعر واقف',
      'كيوقف من اللور',
      'كيتنفخ',
      'cowlick',
      'whorl',
      'sticks up',
      'epi',
      'remolino',
    ]),
    highSkinContrast: matchesAny(n, [
      'زيرو',
      'بالموس',
      'سكين فيد',
      'تدريج عالي',
      'ديغرادي طالع',
      'skin fade',
      'high fade',
      'zero fade',
      'a blanc',
      'degrade haut',
    ]),
  };
}

export function inferStyleSelectionFromText(
  rawMessage: string,
  norm: string,
  aNorm: string
): { selection: StyleSelectionInput; hasSpecificCues: boolean } {
  const combined = `${norm} ${aNorm}`;

  let faceShape: StyleFaceShapeId = 'oval';
  let hasFace = false;
  if (matchesAny(combined, ['لست متاكدا', 'ما عارفش', 'not sure', 'je ne sais pas', 'unsure', 'no estoy seguro'])) {
    faceShape = 'unsure';
    hasFace = true;
  } else if (matchesAny(combined, ['دائري', 'مدور', 'rond', 'round', 'redondo', 'mdawar', 'mdawwar'])) {
    faceShape = 'round';
    hasFace = true;
  } else if (matchesAny(combined, ['مربع', 'فك عريض', 'carre', 'square', 'cuadrado', 'mraba', 'mraba3'])) {
    faceShape = 'square';
    hasFace = true;
  } else if (matchesAny(combined, ['طويل', 'مستطيل', 'allonge', 'oblong', 'alargado', 'twil'])) {
    faceShape = 'oblong';
    hasFace = true;
  } else if (matchesAny(combined, ['مثلث', 'قلب', 'جبهه عريضه', 'triangulaire', 'coeur', 'heart', 'diamond', 'corazon'])) {
    faceShape = 'heart';
    hasFace = true;
  } else if (matchesAny(combined, ['بيضاوي', 'ovale', 'oval', 'ovalado'])) {
    faceShape = 'oval';
    hasFace = true;
  }

  let hairType: StyleHairTypeId = 'wavy';
  let hasHair = false;
  if (matchesAny(combined, ['قصير حاليا', 'قصير بزاف', 'court actuellement', 'currently short', 'short sides', 'corto ahora'])) {
    hairType = 'short_sides';
    hasHair = true;
  } else if (matchesAny(combined, ['مجعد', 'كيرلي', 'curly', 'frise', 'mja3d', 'mjad', 'rizado'])) {
    hairType = 'curly';
    hasHair = true;
  } else if (matchesAny(combined, ['خشن', 'كثيف', 'epais', 'crepu', 'coarse', 'thick', 'khachin', 'grueso'])) {
    hairType = 'coarse';
    hasHair = true;
  } else if (matchesAny(combined, ['خفيف', 'رقيق', 'clairseme', 'fine', 'thin', 'khfif', 'fino'])) {
    hairType = 'fine';
    hasHair = true;
  } else if (matchesAny(combined, ['متموج', 'بوكلي', 'ondule', 'wavy', 'boucle', 'ondulado'])) {
    hairType = 'wavy';
    hasHair = true;
  } else if (matchesAny(combined, ['املس', 'رطب', 'lisse', 'straight', 'liso', 'rtab'])) {
    hairType = 'straight';
    hasHair = true;
  }

  let beardPref: StyleBeardPrefId = 'light_stubble';
  let hasBeard = false;
  if (matchesAny(combined, ['حلق كامل', 'بدون لحيه', 'rase de pres', 'clean shaven', 'afeitado total', 'bla lhya'])) {
    beardPref = 'none';
    hasBeard = true;
  } else if (matchesAny(combined, ['كثيفه ومنسقه', 'لحيه طويله', 'لحيه كامله', 'barbe longue', 'full groomed', 'barba completa'])) {
    beardPref = 'full_groomed';
    hasBeard = true;
  } else if (matchesAny(combined, ['متوسطه محدده', 'لحيه متوسطه', 'barbe structuree', 'structured medium', 'barba definida'])) {
    beardPref = 'boxed_trimmed';
    hasBeard = true;
  } else if (matchesAny(combined, ['لحيه خفيفه', 'طراساج', 'تراساج', '3 jours', 'stubble', 'trasaj', 'barba corta'])) {
    beardPref = 'light_stubble';
    hasBeard = true;
  }

  let lookGoal: StyleLookGoalId = 'modern_fade';
  let hasGoal = false;
  if (matchesAny(combined, ['مناسبه خاصه', 'عرس', 'مناسبه', 'فرح', 'mariage', 'evenement', 'occasion', 'vip', 'evento'])) {
    lookGoal = 'vip_occasion';
    hasGoal = true;
  } else if (matchesAny(combined, ['كلاسيكي', 'للعمل', 'للدراسه', 'للمكتب', 'classique', 'executive', 'clasico'])) {
    lookGoal = 'classic_clean';
    hasGoal = true;
  } else if (matchesAny(combined, ['عملي وسهل', 'سهل التصفيف', 'يوميا', 'facile a coiffer', 'low maintenance', 'facil de peinar'])) {
    lookGoal = 'low_maintenance';
    hasGoal = true;
  } else if (matchesAny(combined, ['تدريج عصري', 'تدرج عصري', 'تيبر', 'تايبر', 'فيد', 'degrade moderne', 'taper', 'fade'])) {
    lookGoal = 'modern_fade';
    hasGoal = true;
  }

  let extractedNote = '';
  const noteMatch = rawMessage.match(/(?:ملاحظه|ملاحظة|note|nota)\s*:\s*([^.؟?\n]+)/i);
  if (noteMatch && noteMatch[1]) {
    extractedNote = noteMatch[1].trim();
  } else if (!rawMessage.includes('(')) {
    const cues = analyzeBarberingNote(rawMessage);
    if (
      cues.keepTopLength ||
      cues.softSidesNoZero ||
      cues.foreheadOrReceding ||
      cues.sensitiveSkin ||
      cues.crownCowlick ||
      cues.highSkinContrast
    ) {
      extractedNote = rawMessage.trim();
    }
  }

  return {
    selection: {
      faceShape,
      hairType,
      beardPref,
      lookGoal,
      extraNote: extractedNote,
    },
    hasSpecificCues: hasFace || hasHair || hasBeard || hasGoal || Boolean(extractedNote) || rawMessage.includes('('),
  };
}

function resolveServiceRecommendations(
  selection: StyleSelectionInput,
  note: NoteAnalysis,
  ctx: StyleContextInfo,
  lang: Language
): string {
  const findSrv = (hints: string[]) =>
    ctx.services.find((s) => hints.some((h) => normSimple(s.name).includes(normSimple(h))));

  const haircutSrv = findSrv(['حسانه', 'حلاقه', 'coupe', 'haircut', 'corte', 'ⵜⴰⴽⵔⴹⴰ']);
  const beardSrv = findSrv(['لحيه', 'طراساج', 'تراساج', 'barbe', 'beard', 'barba', 'ⵜⴰⵎⴰⵔⵜ']);
  const maskSrv = findSrv(['ماسك', 'mask', 'masque', 'ⴰⵎⴰⵙⴽ']);
  const scrubSrv = findSrv(['تقشير', 'بخار', 'gommage', 'scrub', 'تنظيف', 'ⴰⴱⵅⴰⵔ']);
  const proteinSrv = findSrv(['بروتين', 'كيراتين', 'proteine', 'protein', 'keratin', 'ⴰⴱⵔⵓⵜⵉⵏ', 'ⵜⴰⵔⵟⵉⴱⴰ']);
  const washSrv = findSrv(['غسل', 'غسيل', 'lavage', 'wash', 'ⴰⵙⵉⵔⵉⴷ']);

  const picked: StyleServiceInfo[] = [];
  if (haircutSrv) picked.push(haircutSrv);
  if (selection.beardPref !== 'none' && beardSrv) picked.push(beardSrv);
  if (
    (selection.hairType === 'curly' || selection.hairType === 'coarse') &&
    proteinSrv &&
    !picked.includes(proteinSrv)
  ) {
    picked.push(proteinSrv);
  }
  if ((selection.lookGoal === 'vip_occasion' || note.sensitiveSkin) && scrubSrv && !picked.includes(scrubSrv)) {
    picked.push(scrubSrv);
  }
  if (selection.lookGoal === 'vip_occasion' && maskSrv && !picked.includes(maskSrv)) {
    picked.push(maskSrv);
  }
  if (washSrv && picked.length < 3 && !picked.includes(washSrv)) {
    picked.push(washSrv);
  }

  const matchingBundle =
    selection.beardPref !== 'none'
      ? ctx.bundles.find((b) => {
          const bn = normSimple(b.label);
          return (
            (bn.includes('حسان') || bn.includes('coupe') || bn.includes('hair')) &&
            (bn.includes('لحي') || bn.includes('طراس') || bn.includes('barb') || bn.includes('beard'))
          );
        }) || ctx.bundles[0]
      : null;

  const srvStr = picked.map((s) => `${s.name} (${s.priceMAD} MAD)`).join(' • ');
  const bundleStr = matchingBundle ? `${matchingBundle.label} (${matchingBundle.priceMAD} MAD)` : '';

  if (lang === 'fr') {
    return [
      srvStr ? `💈 Prestations recommandées : ${srvStr}` : '',
      bundleStr ? `🎁 Pack avantageux : ${bundleStr}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (lang === 'en') {
    return [
      srvStr ? `💈 Recommended salon services: ${srvStr}` : '',
      bundleStr ? `🎁 Value bundle: ${bundleStr}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (lang === 'es') {
    return [
      srvStr ? `💈 Servicios recomendados: ${srvStr}` : '',
      bundleStr ? `🎁 Pack recomendado: ${bundleStr}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (lang === 'amz') {
    return [
      srvStr ? `💈 ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⵉⴼⵓⵍⴽⵉⵏ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ: ${srvStr}` : '',
      bundleStr ? `🎁 ⵜⴰⴳⵔⵓⵎⵎⴰ ⵜⴰⴼⵓⵍⴽⵉⵜ: ${bundleStr}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    srvStr ? `💈 الخدمات المناسبة لك فصالون بومليك: ${srvStr}` : '',
    bundleStr ? `🎁 الباقة الاقتصادية المقترحة: ${bundleStr}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function getArabicBalanceDiagnosis(sel: StyleSelectionInput, note: NoteAnalysis): string[] {
  const lines: string[] = [];

  const faceRule: Record<StyleFaceShapeId, string> = {
    oval: '• توازن الوجه البيضاوي: ملامحك متناسقة طبيعياً، فالهدف هنا هو تدريج نظيف في الجناب بدون إفراط في الارتفاع الفوق باش يبان الفك والوجنتين بشكل متوازن.',
    round: '• توازن الوجه الدائري: القاعدة في الحلاقة هنا هي جمع الجناب بتدريج محكوم وإعطاء ارتفاع واضح وخفيف في أعلى الرأس لشدّ الوجه عمودياً وإبراز الزوايا.',
    square: '• توازن الوجه المربع: الفك القوي كيعطي حضور رجولي، لذلك كنحافظو على زوايا نظيفة حول الصدغين بدون تنفيخ الجناب وبطراساج متقن.',
    oblong: '• توازن الوجه الطويل: القاعدة الأساسية هي تفادي رفع الشعر بزاف للأعلى أو تخفيف الجناب للزيرو العالي؛ كنخليو شوية ديال الامتلاء فالجناب مع خصلة/غرة خفيفة للأمام لتقصير الطول بصرياً.',
    heart: '• توازن الجبهة العريضة/المثلث: كنخفّفو اتساع الجبهة بتدريج منخفض وملمس متدرج نحو الأمام، ومع وجود اللحية كنزيدو شوية فحجم الذقن باش يتوازن الجزء السفلي مع الجبهة.',
    unsure: '• توازن متكامل (غير محدد): اختارينا لك تدريجاً متوسطاً آمناً يلائم أغلب أشكال الوجوه، والحلاق ديالك كيحدد في 10 ثواني فوق الكرسي واش يطلع التدريج أو يميله حسب بروز الوجنتين والفك.',
  };
  lines.push(faceRule[sel.faceShape]);

  const hairRule: Record<StyleHairTypeId, string> = {
    straight: '• الشعر الأملس: يحتاج قصاً بالمقص بطريقة مسنّنة (Point-Cut) الفوق باش يتحرك طبيعياً وما يبقاش واقف فـالجناب إذا قصّرتيه بلا تدريج صحيح.',
    wavy: '• الشعر المتموج: أحسن نوع للتدرج الطبقي؛ كنخليو فيه الطول كافي (4–6 سم) باش الموجة الطبيعية تعطي حجماً بدون مجهود كبير.',
    curly: '• الشعر المجعد (Curly): الحلاق كيخلي هامش طول مناسب الفوق لحساب انكماش الكيرلي بعد الجفاف، مع تنظيف الجناب باش ما يتنفخش مع الجوانب.',
    coarse: '• الشعر الخشن/الكثيف: ضروري تخفيف الكتلة بمقص التشفيق بشكل مدروس أو اعتماد طول محكوم مع تدريج نقي باش القصة تحافظ على شكلها أسبوعين وأكثر.',
    fine: '• الشعر الخفيف: يُمنع فيه التخفيف المبالغ بمقص التشفيق أو الكريمات الدهنية؛ القصة القصيرة المتدرجة بطبقات هي لي كتعطيه أكبر كثافة بصرية.',
    short_sides: '• الشعر القصير حالياً: نعطيوك دابا شكلاً نظيفاً وحاداً وفـنفس الوقت خطة تطويل للجزء العلوي (3–4 أسابيع) مع تنظيف العنق والجناب فقط فـالزيارة الجاية.',
  };
  lines.push(hairRule[sel.hairType]);

  if (note.rawNote) {
    const noteEffects: string[] = [];
    if (note.keepTopLength) {
      noteEffects.push('الاحتفاظ بالطول الفوق عبر القص بالمقص فقط (تعديل الأطراف والكتلة بدون طوندوز الفوق)');
    }
    if (note.softSidesNoZero) {
      noteEffects.push('اعتماد تدريج ناعم في الجناب (Low Taper أو رقم #1.5–#2 أو المقص) بدون زيرو قاسٍ لكي ينبت الشعر بنعومة');
    }
    if (note.foreheadOrReceding) {
      noteEffects.push('توجيه الجزء الأمامي نحو الأمام بنمط Textured Crop/Fringe لتخفيف بروز الجبهة والفراغات بدل إرجاعه للخلف');
    }
    if (note.sensitiveSkin) {
      noteEffects.push('تفادي الحلاقة الجافة القاسية بالموس على الرقبة واستعمال الماكينة الدقيقة أو فوطة دافئة ومهدئ للبشرة الحساسة');
    }
    if (note.crownCowlick) {
      noteEffects.push('التعامل مع الدوّارة (شعر التاج الواقف) بترك طول كافٍ ينام بثقله أو قصّه قصيراً متناسقاً لتفادي وقوف الخصلات');
    }
    if (note.highSkinContrast) {
      noteEffects.push('رفع التباين بتدريج نظيف قريب من البشرة مع الحاجة لإعادة ضبط الجناب كل 10–14 يوماً');
    }
    const detailTxt =
      noteEffects.length > 0
        ? noteEffects.join(' + ')
        : 'مراعاة هذا الطلب أثناء تحديد درجة الطوندوز في الجناب وطول الشعر الفوق فوق الكرسي';
    lines.push(`• حسب ملاحظتك («${note.rawNote}»): ${detailTxt}.`);
  }

  return lines;
}

function getArabicCutOptions(sel: StyleSelectionInput, note: NoteAnalysis): CutOption[] {
  const softSides = note.softSidesNoZero || sel.lookGoal === 'classic_clean' || sel.faceShape === 'oblong';
  const sideLabel = note.softSidesNoZero
    ? 'تدريج منخفض ناعم (#1.5–#2 أو بالمقص بدون زيرو)'
    : sel.faceShape === 'oblong'
    ? 'تيبر منخفض (Low Taper) مع إبقاء امتلاء متوازن في الجناب'
    : sel.lookGoal === 'modern_fade' && !softSides
    ? 'Mid Drop Fade نظيف مع تحديد الصدغين'
    : 'Low Taper Fade متدرج بنعومة';

  const topInstruction = note.keepTopLength
    ? 'الحفاظ على الطول الفوق (4–7 سم) مع ترتيب الأطراف بالمقص المسنّن فقط'
    : sel.hairType === 'short_sides'
    ? 'تهذيب متساوي الفوق + تحديد واضح للجبين أو خط خفيف طبيعي'
    : sel.hairType === 'curly'
    ? 'إبقاء الكيرلي بطول متوازن الفوق مع تحديد التموجات'
    : sel.hairType === 'fine'
    ? 'طبقات قصيرة-متوسطة بالمقص لزيادة الإيحاء بالكثافة'
    : 'طول متوسط متدرج بالمقص (3.5–5 سم) سهل التوجيه';

  const beardNoteShort =
    sel.beardPref === 'none'
      ? 'تنظيف السوالف بتدريج متلاشي'
      : sel.beardPref === 'light_stubble'
      ? 'ربط السوالف بتدريج خفيف مع لحية 2–4 ملم'
      : sel.beardPref === 'boxed_trimmed'
      ? 'دمج الصدغين مع لحية محددة مربعة الزوايا'
      : 'تدريج الصدغين داخل اللحية الكثيفة بدون فصل حاد';

  // Primary option tailored by (faceShape + hairType + goal + notes)
  let opt1: CutOption;
  let opt2: CutOption;
  let opt3: CutOption;

  if (note.foreheadOrReceding || sel.faceShape === 'heart' || sel.hairType === 'fine') {
    opt1 = {
      title: '1) فرونش كروب متدرج (Textured French Crop + Taper)',
      specs: `${sideLabel} + ${note.keepTopLength ? 'طول متوسط-طويل للأمام بملمس خفيف' : 'غرة قصيرة متقطعة تغطي الجبهة بنعومة'} + ${beardNoteShort}`,
      reason:
        sel.hairType === 'fine'
          ? 'يضاعف الإيحاء بالكثافة في مقدمة الرأس بدون إظهار فروة الرأس.'
          : 'يكسر اتساع الجبهة ويوجّه التركيز نحو العينين والفك.',
      effort: '~1–2 دقيقة يومياً (رشة بودرة مطفية أو مسحة خفيفة)',
    };
    opt2 = {
      title: '2) كويف خفيف متدرج (Soft Textured Quiff)',
      specs: `${sideLabel} + ${topInstruction} مرفوع قليلاً عند الأمام بدون شدّ كامل للخلف`,
      reason: 'يعطي حركة عصرية طبيعية مع مرونة كاملة إذا بغيتي تبدّل التسريحة في المناسبات.',
      effort: '~3 دقائق بالمجفف البارد/الدافئ وكمية قليلة من الواكس المطفي',
    };
    opt3 = {
      title: '3) قصة كلاسيكية جانبية ناعمة (Relaxed Side Part)',
      specs: `جناب بالمقص أو Low Taper (#2) + فرق جانبي طبيعي غير حاد + ${beardNoteShort}`,
      reason: 'مرتبة للعمل والدراسة وتنمو بشكل متناسق دون أن تتشوه بعد أسبوعين.',
      effort: '~2 دقيقة بالمشط اليدوي',
    };
  } else if (sel.faceShape === 'round') {
    opt1 = {
      title: '1) كويف عصري بتدريج متوسط (Mid Fade Textured Quiff)',
      specs: `${note.softSidesNoZero ? 'Low/Mid Taper محكوم بدون زيرو' : 'Mid Fade يشد الجناب للأعلى'} + ${note.keepTopLength ? 'طول محافظ عليه الفوق مرفوع بخفة للأعلى' : 'ارتفاع متوازن الفوق (4–5 سم)'} + ${beardNoteShort}`,
      reason: 'يشد الوجه الدائري عمودياً ويقلّل العرض الجانبي فيبدو الوجه أطول وأكثر تحديداً.',
      effort: '~3–4 دقائق (تجفيف سريع للأعلى + واكس غير لامع)',
    };
    opt2 = {
      title: '2) فرونش كروب بزاوية مرفوعة (Angular Crop + High/Mid Taper)',
      specs: `${sideLabel} + ملمس متقطع للأمام مع رفع بسيط من الطرف الأمامي لإبراز الفك`,
      reason: 'خيار عملي أكثر من الكويف ويعطي زوايا واضحة لملامح الوجه الدائري.',
      effort: '~2 دقيقة يومياً',
    };
    opt3 = {
      title: '3) بومبادور خفيف أو كرو كات مرتب (Clean Crew Cut Fade)',
      specs: `${note.softSidesNoZero ? 'Low Taper #1.5' : 'High Taper Fade'} + فوق أقصر في الخلف وأطول تدريجياً نحو المقدمة`,
      reason: 'يعطي نفس التوازن الطولي بأقل وقت تصفيف في الصباح.',
      effort: '~1 دقيقة فقط (غسل وتنشيف)',
    };
  } else if (sel.faceShape === 'oblong') {
    opt1 = {
      title: '1) تيبر منخفض مع كروب ناعم (Low Taper + Soft Fringe Crop)',
      specs: `جناب ممتلئة نسبياً (Low Taper #2–#3 أو بالمقص) + خصلات أمامية ناعمة على الجبهة (${note.keepTopLength ? 'مع الحفاظ على الطول الموجود بشكل أفقي/مائل' : '3–4.5 سم'}) + ${beardNoteShort}`,
      reason: 'توازن الجناب مع الغرة الخفيفة يقلّص الإحساس بطول الوجه ويجعل الأبعاد متناسقة.',
      effort: '~2 دقيقة باليدين',
    };
    opt2 = {
      title: '2) قصة بالمقص متوازنة (Layered Scissor Flow)',
      specs: 'تخفيف خفيف حول الأذنين والرقبة فقط بالمقص + طبقات جانبية ناعمة غير مرفوعة عمودياً',
      reason: 'تحافظ على عرض مناسب عند الصدغين وهو السر المهني للوجه الطويل.',
      effort: '~3 دقائق بكريم ترطيب خفيف',
    };
    opt3 = {
      title: '3) فرق جانبي كلاسيكي منخفض (Natural Side Sweep)',
      specs: 'Low Taper حول الرقبة + تمشيط مائل للجنب بدون نفخ التاج للأعلى',
      reason: 'إطلالة رسمية أنيقة ومناسبة جداً للعمل والمناسبات العائلية.',
      effort: '~2–3 دقائق',
    };
  } else if (sel.faceShape === 'square') {
    opt1 = {
      title: '1) تدريج أنيق مع فرق جانبي أو سليك خفيف (Taper Fade + Textured Side Part)',
      specs: `${sideLabel} + زوايا صدغ نظيفة (Line-up) + ${topInstruction} + ${beardNoteShort}`,
      reason: 'يبرز خط الفك القوي بنظافة احترافية دون إخفاء بنية الوجه المربعة.',
      effort: '~3 دقائق يومياً',
    };
    opt2 = {
      title: '2) كرو كات عصري / باز فيد دقيق (Precision Crew or Buzz Fade)',
      specs: `${note.softSidesNoZero ? 'Low Taper #1.5' : 'Mid Skin/Drop Fade'} + فوق متدرج من التاج للأمام (أو #4–#6 موحد حسب الرغبة)`,
      reason: 'الوجه المربع من أكثر الوجوه التي تليق بها القصات الحادة القصيرة والعملية.',
      effort: '~1 دقيقة (أو بدون تصفيف)',
    };
    opt3 = {
      title: '3) كويف كلاسيكي متوسط (Balanced Executive Quiff)',
      specs: 'جناب بالمقص أو Low Taper + حركة طبيعية متدرجة الفوق مع طراساج حاد في السوالف',
      reason: 'يجمع بين الهيبة الكلاسيكية واللمسة العصرية للمناسبات والعمل.',
      effort: '~4 دقائق',
    };
  } else {
    // Oval or Unsure (universal high-precision balance)
    opt1 = {
      title:
        sel.hairType === 'curly'
          ? '1) تدريج منخفض/متوسط مع كيرلي محدد (Curly Top + Drop Taper Fade)'
          : sel.lookGoal === 'classic_clean'
          ? '1) قصة كلاسيكية بالمقص + تيبر نظيف (Executive Scissor Taper)'
          : '1) تيبر فيد متناسق مع فوق متدرج (Clean Taper Fade + Textured Top)',
      specs: `${sideLabel} + ${topInstruction} + ${beardNoteShort}`,
      reason:
        sel.faceShape === 'unsure'
          ? 'تمنح توازناً آمناً ومتناسقاً لأغلب الوجوه، وكيضبط الحلاق ارتفاع التدريج في المحل حسب شكل الفك.'
          : 'تحترم التناسق الطبيعي للوجه البيضاوي وتجمع بين النظافة الفورية وطول العمر بعد الحلاقة.',
      effort: sel.lookGoal === 'low_maintenance' ? '~1–2 دقيقة' : '~3 دقائق يومياً',
    };
    opt2 = {
      title:
        sel.hairType === 'short_sides'
          ? '2) باز كات بتدريج ناعم + خطة التطويل (Clean Buzz Taper + Grow-out Plan)'
          : '2) فرونش كروب عصري (Textured French Crop)',
      specs:
        sel.hairType === 'short_sides'
          ? `${sideLabel} + توحيد نظيف للفوق مع تركه ينمو لـ 3 أسابيع قادمة للوصول لقصة أطول`
          : `${sideLabel} + نسيج خفيف للأمام مع تحديد الصدغين بدون مبالغة`,
      reason:
        sel.hairType === 'short_sides'
          ? 'تطلع أنيق من اليوم الأول دون انتظار نمو الشعر.'
          : 'ستايل عملي حديث يبقى مرتباً في الجو الحار والعمل اليومي.',
      effort: '~1–2 دقيقة يومياً',
    };
    opt3 = {
      title: '3) كويف/انسياب متوسط بالمقص (Natural Flow / Light Quiff)',
      specs: 'تخفيف هادئ حول الأذنين + حركة طبيعية الفوق تناسب الشعر المتموج والأملس',
      reason: 'خيار راقٍ إذا بغيتي مظهر طبيعي غير مقصوص جداً بالماكينة.',
      effort: '~3–4 دقائق',
    };
  }

  return [opt1, opt2, opt3];
}

function getArabicBeardAndCareBlock(sel: StyleSelectionInput, note: NoteAnalysis): string[] {
  const beardTips: Record<StyleBeardPrefId, string> = {
    none: '• تنسيق اللحية (حلق كامل): تلاشي نظيف في السوالف عند مستوى منتصف الأذن لربط القصة مع الجلد بنعومة.',
    light_stubble:
      '• تنسيق اللحية الخفيفة (2–4 ملم): طراساج واضح للخدين من أعلى السالفة نحو زاوية الفم، وترك خط العنق فوق تفاحة آدم بإصبع إلى إصبعين باش ما تبانش مقطوعة بزاف.',
    boxed_trimmed:
      sel.faceShape === 'round' || sel.faceShape === 'heart'
        ? '• اللحية المتوسطة المحددة: خفّف الخدين لـ 3–4 ملم وخلي الذقن أثقل شوية (6–8 ملم) بزاوية محددة لإطالة وتقوية خط الفك.'
        : '• اللحية المتوسطة المحددة: توحيد الطول مع طراساج هندسي متناظر للخدين وتدريج السوالف داخل اللحية.',
    full_groomed:
      sel.faceShape === 'oblong'
        ? '• اللحية الكثيفة المنسقة: دوّر الحافة السفلية للذقن بلطف (بدون تطويل زائد للأسفل) مع دمج السوالف بتدريج متواصل.'
        : '• اللحية الكثيفة المنسقة: تهذيب الوبر المتطاير بالمقص، دمج الصدغين داخل اللحية، وترطيب يومي بزيت أو بلسم اللحية.',
  };

  const careByHair: Record<StyleHairTypeId, string> = {
    straight: '• العناية اليومية فالدار: استعمل واكس مطفي (Matte Clay) أو كريم خفيف بعد التنشيف لثبات طبيعي، مع غسل الشعر بماء دافئ مائل للبرودة لتفادي تزييت الجذور.',
    wavy: '• العناية اليومية فالدار: رشة Sea-Salt Spray أو كريم مرطب خفيف والشعر رطب كتبرز الموجات الطبيعية بلا تطاير؛ نشّف بالضغط بالفوطة بدل الفرك القوي.',
    curly: '• العناية اليومية فالدار: تفادى تمشيط الكيرلي وهو ناشف؛ بلّل الشعر خفيفاً واستعمل Leave-in أو كريم مرطب مع تنشيف بالمنشفة القطنية. (وإذا بغيتي ترطيب أملس وأطول مدة متوفر عندنا البروتين/الترطيبة).',
    coarse: '• العناية اليومية فالدار: شامبو مرطب + بلسم مرتين في الأسبوع، وكريم تنعيم خفيف والتمشيط فـاتجاه القصة باش ما يبقاش واقف.',
    fine: '• العناية اليومية فالدار: استعمل بودرة تكثيف (Texture Powder) أو كلاي جاف، وتفادى الزيوت الثقيلة والجل لأنها كتبيّن الفراغات.',
    short_sides: '• خطة المتابعة والعناية: غسل منتظم مرتين–3 فالأسبوع مع ترطيب خفيف، وبعد 2–3 أسابيع ارجع لضبط الجناب والعنق (Taper) وخلي الفوق يكبر حتى يوصل للطول لي بغيتي.',
  };

  const maintenanceInterval =
    note.highSkinContrast || sel.lookGoal === 'modern_fade'
      ? '• الحفاظ على القصة فالدار: تدريج السكين/الفيد كيبقى حاد 10–14 يوم؛ فهاد المدة نظّف حول الأذنين بالفرشاة الناعمة وتجنّب غسل الشعر بالماء السخون بزاف.'
      : '• الحفاظ على القصة فالدار: هاد الستايل كيصمد مزيان 2–3 أسابيع؛ استعمل كمية صغيرة من المنتج (قد حبة حمص) على شعر شبه جاف وما تنعسش والشعر فازك.';

  const blocks = [beardTips[sel.beardPref], careByHair[sel.hairType], maintenanceInterval];

  if (sel.lookGoal === 'vip_occasion') {
    blocks.push(
      '• نصيحة المناسبة الخاصة/العرس: من الأفضل حجز القصة + العناية (تقشير البخار + الماسك الأسود + غسل وتجفيف) قبل المناسبة بيوم واحد أو في نفس الصباح ليكون الوجه نضراً وبلا أي احمرار.'
    );
  }
  if (note.sensitiveSkin) {
    blocks.push(
      '• للبشرة الحساسة: اطلب من الحلاق تحديد العنق بماكينة التحديد الدقيقة والفوطة الدافئة أو لوشن مهدئ بدل الموس الجاف، واستعمل مرطب خالٍ من الكحول فالدار لتفادي الحبوب والاحمرار.'
    );
  }

  return blocks;
}

function buildInternationalStyleAdvice(
  sel: StyleSelectionInput,
  note: NoteAnalysis,
  ctx: StyleContextInfo,
  lang: Language,
  recentAssistantTexts: string[],
  rawMessage: string
): string {
  const serviceBlock = resolveServiceRecommendations(sel, note, ctx, lang);

  if (lang === 'fr') {
    const faceMap: Record<StyleFaceShapeId, string> = {
      oval: 'Visage ovale équilibré : vos proportions naturelles acceptent presque toutes les hauteurs de dégradé ; gardez un dessus structuré sans excès de hauteur.',
      round: 'Visage rond : misez sur des côtés plus serrés (Mid/Drop Fade) et un peu de volume vertical sur le dessus pour allonger et affiner les traits.',
      square: 'Visage carré : valorisez la mâchoire nette avec des contours francs aux tempes sans élargir les côtés.',
      oblong: 'Visage allongé : conservez de la matière sur les côtés (Low Taper #2–#3 ou ciseaux) et une légère frange vers l’avant ; évitez les coupes trop hautes.',
      heart: 'Front large / triangulaire : une texture souple vers l’avant (French Crop / frange légère) adoucit le front et équilibre le bas du visage.',
      unsure: 'Profil polyvalent : un Taper Fade bas à moyen reste la valeur sûre ; votre barbier vérifie l’alignement mâchoire/pommettes sur place en quelques secondes.',
    };
    const hairMap: Record<StyleHairTypeId, string> = {
      straight: 'Cheveux lisses : privilégiez le piquetage aux ciseaux (point-cut) sur le dessus et évitez les côtés mi-courts qui rebiquent.',
      wavy: 'Cheveux ondulés : gardez 4–6 cm de longueur en dégradé pour laisser le mouvement naturel travailler.',
      curly: 'Cheveux bouclés : prévoyez une marge pour le rétrécissement au séchage et dégradez proprement les tempes (soin Protéine disponible si vous souhaitez détendre).',
      coarse: 'Cheveux épais/crépus : un désépaississement maîtrisé aux ciseaux sculpteurs ou un Crop structuré évite l’effet gonflé après 10 jours.',
      fine: 'Cheveux fins : évitez les ciseaux à effiler et les gels mouillés ; préférez un Crop court texturé + argile mate pour maximiser la densité.',
      short_sides: 'Cheveux courts actuellement : rafraîchissement net dès aujourd’hui tout en laissant pousser le dessus 3–4 semaines pour débloquer plus de volume.',
    };
    const beardMap: Record<StyleBeardPrefId, string> = {
      none: 'Barbe : pattes fondues proprement à mi-oreille pour un rendu net.',
      light_stubble: 'Barbe courte (2–4 mm) : ligne des joues nette et ligne du cou 1 à 2 doigts au-dessus de la pomme d’Adam.',
      boxed_trimmed: 'Barbe structurée : joues légèrement plus courtes (3–4 mm) et menton plus dense (6–8 mm) pour dessiner la mâchoire.',
      full_groomed: 'Barbe longue : jonction dégradée au niveau des tempes et bas arrondi ou légèrement carré selon votre visage.',
    };

    const opt1 =
      sel.faceShape === 'oblong' || note.foreheadOrReceding
        ? '1) Principal : Low Taper + French Crop texturé (léger mouvement vers l’avant) — ~2 min le matin.'
        : sel.faceShape === 'round'
        ? '1) Principal : Mid Fade + Quiff texturé léger (volume maîtrisé au sommet) — ~3–4 min.'
        : '1) Principal : Taper Fade propre (bas/moyen) + Dessus texturé aux ciseaux — ~2–3 min.';
    const opt2 =
      note.softSidesNoZero || sel.lookGoal === 'classic_clean'
        ? '2) Alternative élégante : Coupe classique aux ciseaux (côtés souples #2) + Raie naturelle — ~2 min.'
        : '2) Alternative nette : Low Drop Fade + Crew Cut ou Crop structuré — ~1–2 min.';
    const opt3 =
      sel.lookGoal === 'vip_occasion'
        ? '3) Option Événement : Coupe de précision + Barbe sculptée + Soin Gommage/Masque Noir 24h avant.'
        : '3) Option pratique : Buzz / Crop court dégradé + Contours nets au rasoir — ~1 min.';

    return [
      pickVariedTemplate(
        [
          '✂️ Diagnostic & Propositions — Conseiller Coupe Salon Boumlik :',
          '💈 Analyse de votre profil coiffure & barbe :',
        ],
        rawMessage,
        recentAssistantTexts
      ),
      `🎯 Équilibre visagisme :`,
      `• ${faceMap[sel.faceShape]}`,
      `• ${hairMap[sel.hairType]}`,
      note.rawNote ? `• Votre note (« ${note.rawNote} ») est intégrée directement dans la hauteur du dégradé et le travail aux ciseaux.` : '',
      '',
      '🏆 3 Options adaptées pour vous :',
      opt1,
      opt2,
      opt3,
      '',
      `🧔 ${beardMap[sel.beardPref]}`,
      '🧴 Entretien à la maison : lavez 2–3×/semaine à l’eau tiède, tamponnez à la serviette sans frotter, puis appliquez une noisette de cire mate ou crème hydratante; rafraîchissez le dégradé toutes les 2 semaines.',
      note.sensitiveSkin ? '✨ Peau sensible : privilégiez la tondeuse de finition + serviette chaude/lotion apaisante sans alcool sur le cou.' : '',
      serviceBlock,
      '📌 Rappel : votre barbier ajuste toujours les longueurs exactes et le sens d’implantation au fauteuil.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang === 'en') {
    const faceMap: Record<StyleFaceShapeId, string> = {
      oval: 'Oval balance: naturally symmetrical—a clean Low/Mid Taper Fade with textured scissor top maintains ideal proportions.',
      round: 'Round balance: tighten the sides with a Mid/Drop Fade and add controlled height at the front/crown to elongate the face.',
      square: 'Square balance: crisp temple framing and a Side Part, Crew Fade, or Buzz Taper showcase your strong jawline cleanly.',
      oblong: 'Long/Oblong balance: avoid tall top height or ultra-high skin fades; keep side fullness (#2–#3 Low Taper) with a soft forward fringe.',
      heart: 'Broad forehead / Heart balance: forward textured fringe (French Crop) softens the upper third while structured jaw stubble adds lower balance.',
      unsure: 'Versatile balance: a Medium-Low Taper is the safest tailored cut—your barber checks cheekbone-to-jaw proportions in 10 seconds in the chair.',
    };
    const hairMap: Record<StyleHairTypeId, string> = {
      straight: 'Straight hair: point-cut scissor texture on top prevents flatness and avoids spiky side length.',
      wavy: 'Wavy hair: keep 4–6 cm of layered movement on top so natural waves frame effortlessly.',
      curly: 'Curly hair: cut with shrinkage margin on top and clean tapered sides (Protein/Relaxing care is available if smoother elongation is desired).',
      coarse: 'Thick/Coarse hair: controlled debulking shears or a shorter structured Crop keep bulk from puffing out after 10 days.',
      fine: 'Fine hair: skip heavy thinning shears and wet gels; short layered Textured Crop + matte powder/clay maximizes visual fullness.',
      short_sides: 'Currently short: sharp perimeter clean-up today paired with a 3–4 week crown grow-out strategy.',
    };

    const opt1 =
      sel.faceShape === 'oblong' || note.foreheadOrReceding
        ? '1) Best Match: Low Taper + Textured French Crop (soft forward fringe) — ~2 min daily.'
        : sel.faceShape === 'round'
        ? '1) Best Match: Mid Drop Fade + Light Textured Quiff (controlled vertical lift) — ~3–4 min.'
        : '1) Best Match: Clean Taper Fade + Scissor-Textured Top — ~2–3 min daily.';
    const opt2 =
      note.softSidesNoZero || sel.lookGoal === 'classic_clean'
        ? '2) Classic Alternative: Scissor-Over-Comb / #2 Low Taper + Natural Side Part — ~2 min.'
        : '2) Bold Alternative: Mid/Low Drop Fade + Crew Cut or Textured Crop — ~1–2 min.';
    const opt3 =
      sel.lookGoal === 'vip_occasion'
        ? '3) Event Package Option: Precision Cut + Sculpted Beard + Steam Scrub / Black Mask (ideally 1 day before event).'
        : '3) Effortless Option: Precision Buzz/Short Crop Taper + Crisp Razor Line-up — ~1 min.';

    return [
      '✂️ Tailored Men’s Grooming Plan — Salon Boumlik:',
      `🎯 Proportions & Texture:`,
      `• ${faceMap[sel.faceShape]}`,
      `• ${hairMap[sel.hairType]}`,
      note.rawNote ? `• Custom note ("${note.rawNote}") factored directly into top length & side taper selection.` : '',
      '',
      '🏆 3 Recommended Options:',
      opt1,
      opt2,
      opt3,
      '',
      `🧔 Beard framing: ${
        sel.beardPref === 'none'
          ? 'Clean ear-level sideburn fade into smooth skin.'
          : sel.beardPref === 'light_stubble'
          ? '2–4 mm stubble with crisp cheek line and neck line 1–2 fingers above Adam’s apple.'
          : sel.beardPref === 'boxed_trimmed'
          ? 'Boxed jawline (5–8 mm chin/jaw with 3–4 mm tapered cheeks) blended seamlessly into temples.'
          : 'Full groomed beard trimmed to balance face length with blended sideburns + conditioning oil.'
      }`,
      '🧴 Home aftercare: wash 2–3× weekly with lukewarm water, pat dry gently, use a pea-sized matte clay/cream on damp-to-dry hair, and refresh fade lines every 10–14 days.',
      serviceBlock,
      '📌 Note: your barber calibrates exact clipper guards and growth patterns in person.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  // Spanish clean tailored plan
  const esFaceMap: Record<StyleFaceShapeId, string> = {
    oval: 'Rostro ovalado: proporciones naturalmente equilibradas; un Taper Fade limpio (bajo o medio) mantiene la armonía sin exagerar altura.',
    round: 'Rostro redondo: laterales más recogidos (Mid/Drop Fade) y volumen ligero arriba para estilizar y alargar visualmente las facciones.',
    square: 'Rostro cuadrado: contornos limpios en sienes con Side Part, Crew Fade o Buzz degradado para resaltar la mandíbula firme.',
    oblong: 'Rostro alargado: evita degradados muy altos o exceso de volumen vertical; conserva algo de densidad lateral (#2–#3) y flequillo suave.',
    heart: 'Frente ancha / triángulo: textura ligera hacia delante (French Crop) para suavizar la frente y equilibrar la zona inferior.',
    unsure: 'Perfil versátil: un Taper Fade medio-bajo es la apuesta más segura; tu barbero ajusta la altura exacta frente al espejo en segundos.',
  };
  const esHairMap: Record<StyleHairTypeId, string> = {
    straight: 'Cabello liso: texturizado a tijera (point-cut) arriba para dar movimiento natural sin efecto rígido.',
    wavy: 'Cabello ondulado: conserva 4–6 cm en capas para aprovechar la onda natural con mínimo esfuerzo.',
    curly: 'Cabello rizado: deja margen para el encogimiento en seco y limpia sienes con degradado progresivo (disponemos de tratamiento Proteína si deseas alisar).',
    coarse: 'Cabello grueso: entresacado controlado con tijera o Crop estructurado para que mantenga la forma más de 2 semanas.',
    fine: 'Cabello fino: evita geles húmedos; un French Crop corto con polvo texturizador o cera mate aporta máxima densidad visual.',
    short_sides: 'Corto actualmente: limpieza nítida hoy más plan de crecimiento controlado de 3–4 semanas en la parte superior.',
  };
  const esBeardMap: Record<StyleBeardPrefId, string> = {
    none: 'Barba: patillas fundidas limpiamente a media oreja sobre piel suave.',
    light_stubble: 'Barba corta (2–4 mm): perfilado limpio en mejillas y línea de cuello 1–2 dedos por encima de la nuez.',
    boxed_trimmed: 'Barba definida: mejillas algo más rebajadas (3–4 mm) y mentón estructurado (6–8 mm) unido al degradado.',
    full_groomed: 'Barba completa cuidada: conexión progresiva en patillas y contorno inferior equilibrado con aceite hidratante.',
  };
  const esOpt1 =
    sel.faceShape === 'oblong' || note.foreheadOrReceding
      ? '1) Principal: Low Taper + French Crop texturizado (flequillo suave hacia delante) — ~2 min diarios.'
      : sel.faceShape === 'round'
      ? '1) Principal: Mid Drop Fade + Quiff ligero texturizado (elevación controlada) — ~3–4 min.'
      : '1) Principal: Taper Fade limpio + Textura superior a tijera — ~2–3 min diarios.';
  const esOpt2 =
    note.softSidesNoZero || sel.lookGoal === 'classic_clean'
      ? '2) Alternativa clásica: Corte a tijera / Low Taper #2 + Raya lateral natural — ~2 min.'
      : '2) Alternativa moderna: Low/Mid Drop Fade + Crew Cut o Crop estructurado — ~1–2 min.';
  const esOpt3 =
    sel.lookGoal === 'vip_occasion'
      ? '3) Opción evento especial: Corte de precisión + Barba perfilada + Exfoliación/Mascarilla Negra 24h antes.'
      : '3) Opción práctica: Buzz o Crop corto degradado + Contorno nítido — ~1 min.';

  return [
    '✂️ Asesoría personalizada de corte y barba — Salon Boumlik:',
    '🎯 Equilibrio rostro y cabello:',
    `• ${esFaceMap[sel.faceShape]}`,
    `• ${esHairMap[sel.hairType]}`,
    note.rawNote ? `• Nota aplicada ("${note.rawNote}"): ajustaremos el degradado y el largo superior según tu petición.` : '',
    '',
    '🏆 3 Opciones recomendadas:',
    esOpt1,
    esOpt2,
    esOpt3,
    '',
    `🧔 ${esBeardMap[sel.beardPref]}`,
    '🧴 Cuidado en casa: lava 2–3 veces por semana con agua tibia, aplica poca cera mate y repasa el degradado cada 10–14 días.',
    note.sensitiveSkin ? '✨ Piel sensible: pide perfilado con máquina de detalle y toalla templada o loción calmante sin alcohol.' : '',
    serviceBlock,
    '📌 Nota: tu barbero confirma los milímetros finales en persona antes de cortar.',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildStructuredBarberingAdvice(params: {
  rawMessage: string;
  norm: string;
  aNorm: string;
  lang: Language;
  ctx: StyleContextInfo;
  recentAssistantTexts: string[];
  styleSelection?: StyleSelectionInput;
}): string {
  const { rawMessage, norm, aNorm, lang, ctx, recentAssistantTexts, styleSelection } = params;
  const inferred = inferStyleSelectionFromText(rawMessage, norm, aNorm);
  const sel = styleSelection || inferred.selection;
  const note = analyzeBarberingNote(styleSelection?.extraNote ?? sel.extraNote ?? '');

  if (lang === 'fr' || lang === 'en' || lang === 'es') {
    return buildInternationalStyleAdvice(sel, note, ctx, lang, recentAssistantTexts, rawMessage);
  }

  const intro = pickVariedTemplate(
    [
      '✂️ خطة الحلاقة والتنسيق الأنسب لملامحك في صالون بومليك:',
      '💈 تحليل ستايل الحلاقة واللحية على مقاس وجهك وشعرك:',
    ],
    `${rawMessage}-${sel.faceShape}-${sel.hairType}`,
    recentAssistantTexts
  );

  const diagnosisLines = getArabicBalanceDiagnosis(sel, note);
  const cutOptions = getArabicCutOptions(sel, note);
  const careLines = getArabicBeardAndCareBlock(sel, note);
  const serviceBlock = resolveServiceRecommendations(sel, note, ctx, lang);

  const formattedOptions = cutOptions
    .map((opt) =>
      [
        `✨ ${opt.title}`,
        `   • المواصفات للحلاق: ${opt.specs}`,
        `   • علاش مناسبك: ${opt.reason}`,
        `   • وقت التصفيف: ${opt.effort}`,
      ].join('\n')
    )
    .join('\n\n');

  return [
    intro,
    '',
    '🎯 قواعد التوازن والشكل:',
    ...diagnosisLines,
    '',
    '🏆 اختيارات متعددة ومناسبة لك:',
    formattedOptions,
    '',
    '🧔 اللحية والعناية اليومية:',
    ...careLines,
    serviceBlock ? `\n${serviceBlock}` : '',
    '',
    '📌 تذكير: هاد الخطة كتعاونك تختار الستايل الأقرب ليك، والحلاق ديالك في الصالون كيضبط الدرجات الدقيقة (المقاس والشكل النهائي) بعد معاينة اتجاه نمو الشعر مباشرة.',
  ]
    .filter(Boolean)
    .join('\n');
}
