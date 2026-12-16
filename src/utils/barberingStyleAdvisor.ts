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

  const haircutSrv = findSrv([
    'حسانه',
    'حلاقه',
    'coupe',
    'haircut',
    'corte',
    'ⵜⴰⴽⵔⴹⴰ',
    '剪发',
    'cabelo',
    'haarschnitt',
    'हेयरकट',
  ]);
  const beardSrv = findSrv([
    'لحيه',
    'طراساج',
    'تراساج',
    'barbe',
    'beard',
    'barba',
    'ⵜⴰⵎⴰⵔⵜ',
    '胡须',
    'bart',
    'दाढ़ी',
  ]);
  const maskSrv = findSrv(['ماسك', 'mask', 'masque', 'mascara', 'ⴰⵎⴰⵙⴽ', '面膜', 'मास्क']);
  const scrubSrv = findSrv([
    'تقشير',
    'بخار',
    'gommage',
    'scrub',
    'exfolia',
    'تنظيف',
    'ⴰⴱⵅⴰⵔ',
    '磨砂',
    'peeling',
    'स्क्रब',
  ]);
  const proteinSrv = findSrv([
    'بروتين',
    'كيراتين',
    'proteine',
    'protein',
    'keratin',
    'queratina',
    'ⴰⴱⵔⵓⵜⵉⵏ',
    'ⵜⴰⵔⵟⵉⴱⴰ',
    '蛋白',
    'प्रोटीन',
  ]);
  const washSrv = findSrv([
    'غسل',
    'غسيل',
    'lavage',
    'wash',
    'lavado',
    'lavagem',
    'haarwasche',
    'ⴰⵙⵉⵔⵉⴷ',
    '洗发',
    'वॉश',
  ]);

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
            (bn.includes('حسان') ||
              bn.includes('coupe') ||
              bn.includes('hair') ||
              bn.includes('corte') ||
              bn.includes('schnitt') ||
              bn.includes('剪') ||
              bn.includes('हेयर')) &&
            (bn.includes('لحي') ||
              bn.includes('طراس') ||
              bn.includes('barb') ||
              bn.includes('beard') ||
              bn.includes('bart') ||
              bn.includes('须') ||
              bn.includes('दाढ़'))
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
  if (lang === 'zh') {
    return [
      srvStr ? `💈 推荐搭配项目：${srvStr}` : '',
      bundleStr ? `🎁 优惠套餐推荐：${bundleStr}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (lang === 'pt') {
    return [
      srvStr ? `💈 Serviços recomendados no salão: ${srvStr}` : '',
      bundleStr ? `🎁 Pack económico sugerido: ${bundleStr}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (lang === 'de') {
    return [
      srvStr ? `💈 Empfohlene Salon-Leistungen: ${srvStr}` : '',
      bundleStr ? `🎁 Vorteils-Paket: ${bundleStr}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (lang === 'hi') {
    return [
      srvStr ? `💈 सैलून की अनुशंसित सेवाएं: ${srvStr}` : '',
      bundleStr ? `🎁 किफ़ायती कॉम्बो पैक: ${bundleStr}` : '',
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

  if (lang === 'es') {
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

  if (lang === 'zh') {
    const faceMap: Record<StyleFaceShapeId, string> = {
      oval: '椭圆脸（均衡脸型）：整体比例协调，低/中 Taper Fade 搭配顶部层次修剪最为耐看。',
      round: '圆脸：两侧建议收紧做 Mid/Drop Fade，顶部保留适度向上高度以拉长面部线条。',
      square: '方脸：太阳穴线条干净利落，Side Part、Crew Fade 或寸头渐变能凸显硬朗下颌线。',
      oblong: '长脸：避免顶部过高或剃得过高的渐变；两侧保留一定厚度（Low Taper #2–#3）并做轻薄前垂刘海平衡比例。',
      heart: '宽额头 / 倒三角：推荐轻质感向前微垂（French Crop）柔和额头宽度，配合下颌胡须更协调。',
      unsure: '百搭方案：中低位置 Taper Fade 最稳妥，理发师会在椅子上10秒内按颧骨和下颌现场微调。',
    };
    const hairMap: Record<StyleHairTypeId, string> = {
      straight: '直发：顶部使用点剪打薄增加自然蓬松动感，避免两侧半短不服帖翘起。',
      wavy: '微卷发：顶部保留 4–6 cm 分层长度，让自然弧度轻松成型。',
      curly: '卷发：顶部预留干后回缩空间并清理鬓角渐变（如需顺滑延长效果也可搭配蛋白柔顺护理）。',
      coarse: '粗硬发质：顶部适度剪刀去量或选择短质感 Crop，保持两周以上不炸毛。',
      fine: '细软发质：避免过度打薄和湿感啫喱；短层次 Textured Crop + 哑光蓬松粉最显发量。',
      short_sides: '目前偏短：今天先修整清晰轮廓线条，配合 3–4 周顶部蓄长计划。',
    };
    const opt1 =
      sel.faceShape === 'oblong' || note.foreheadOrReceding
        ? '1) 首选方案：Low Taper + 质感法式前刺短发（French Crop）— 每天约 2 分钟。'
        : sel.faceShape === 'round'
        ? '1) 首选方案：Mid Drop Fade + 轻盈质感 Quiff（适度顶高拉长脸型）— 约 3–4 分钟。'
        : '1) 首选方案：利落 Taper Fade + 剪刀精修质感顶部 — 每天约 2–3 分钟。';
    const opt2 =
      note.softSidesNoZero || sel.lookGoal === 'classic_clean'
        ? '2) 经典备选：全剪刀精修 / #2 柔和渐变 + 自然侧分 — 约 2 分钟。'
        : '2) 利落备选：低/中 Drop Fade + 寸头或结构感短发 — 约 1–2 分钟。';
    const opt3 =
      sel.lookGoal === 'vip_occasion'
        ? '3) 重要场合推荐：精修剪发 + 精致胡须 + 提前1天蒸汽去角质与黑面膜护理。'
        : '3) 省心推荐：短寸/短 Crop 渐变 + 剃刀精准修边 — 约 1 分钟。';
    return [
      '✂️ Salon Boumlik 个性化男士发型与胡须方案：',
      '🎯 脸型与发质分析：',
      `• ${faceMap[sel.faceShape]}`,
      `• ${hairMap[sel.hairType]}`,
      note.rawNote ? `• 已结合您的备注（「${note.rawNote}」）调整渐变高度与顶部长度。` : '',
      '',
      '🏆 3 套推荐造型：',
      opt1,
      opt2,
      opt3,
      '',
      `🧔 胡须衔接：${
        sel.beardPref === 'none'
          ? '耳中位置干净渐变过渡，光洁利落。'
          : sel.beardPref === 'light_stubble'
          ? '2–4 mm 精致短胡茬，面颊线清晰，颈线保持在喉结上方 1–2 指。'
          : sel.beardPref === 'boxed_trimmed'
          ? '方正下颌塑形（脸颊 3–4 mm、下巴 6–8 mm），鬓角自然融合渐变。'
          : '丰满络腮胡精修去杂毛，鬓角无缝衔接并搭配滋养护须油。'
      }`,
      '🧴 日常打理建议：每周用温水洗发 2–3 次，毛巾轻压吸干，取豌豆大小哑光发泥造型；每 10–14 天回店修整轮廓。',
      note.sensitiveSkin ? '✨ 敏感肌提示：建议颈部使用精修推剪配合热毛巾及无酒精舒缓乳。' : '',
      serviceBlock,
      '📌 温馨提示：到店后理发师会根据您的发流和头骨现场微调最终毫米数。',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang === 'pt') {
    const faceMap: Record<StyleFaceShapeId, string> = {
      oval: 'Rosto oval: proporções naturalmente equilibradas; um Taper Fade limpo (baixo ou médio) mantém a harmonia ideal.',
      round: 'Rosto redondo: laterais mais baixas (Mid/Drop Fade) e volume controlado no topo para alongar visualmente o rosto.',
      square: 'Rosto quadrado: contornos nítidos nas têmporas com Side Part, Crew Fade ou Buzz degradê valorizam o maxilar firme.',
      oblong: 'Rosto alongado: evite topo muito alto ou degradê alto demais; mantenha volume lateral (#2–#3 Low Taper) e franja suave.',
      heart: 'Testa larga / triângulo: textura para a frente (French Crop) suaviza a testa e equilibra a parte inferior.',
      unsure: 'Perfil versátil: um Taper Fade médio-baixo é a escolha mais segura; o barbeiro ajusta o alinhamento na hora.',
    };
    const hairMap: Record<StyleHairTypeId, string> = {
      straight: 'Cabelo liso: desfiado à tesoura (point-cut) no topo para dar movimento natural sem armar nas laterais.',
      wavy: 'Cabelo ondulado: mantenha 4–6 cm em camadas para valorizar as ondas naturais.',
      curly: 'Cabelo encaracolado: deixe margem para o encolhimento após secar e limpe as têmporas com degradê progressivo.',
      coarse: 'Cabelo grosso: desbaste controlado ou Crop estruturado para manter a forma por mais de 2 semanas.',
      fine: 'Cabelo fino: evite géis molhados; prefira um French Crop curto com pó texturizador ou cera mate.',
      short_sides: 'Curto atualmente: contorno limpo hoje com plano de crescimento de 3–4 semanas no topo.',
    };
    const opt1 =
      sel.faceShape === 'oblong' || note.foreheadOrReceding
        ? '1) Principal: Low Taper + French Crop texturizado — ~2 min/dia.'
        : sel.faceShape === 'round'
        ? '1) Principal: Mid Drop Fade + Quiff leve texturizado — ~3–4 min.'
        : '1) Principal: Taper Fade limpo + Topo texturizado à tesoura — ~2–3 min.';
    const opt2 =
      note.softSidesNoZero || sel.lookGoal === 'classic_clean'
        ? '2) Clássica: Corte à tesoura / Low Taper #2 + Risca natural — ~2 min.'
        : '2) Moderna: Low/Mid Drop Fade + Crew Cut ou Crop estruturado — ~1–2 min.';
    const opt3 =
      sel.lookGoal === 'vip_occasion'
        ? '3) Ocasião Especial: Corte de precisão + Barba esculpida + Esfoliação a Vapor / Máscara Negra 24h antes.'
        : '3) Prática: Buzz ou Crop curto com degradê + Contorno à navalha — ~1 min.';
    return [
      '✂️ Plano Personalizado de Corte e Barba — Salon Boumlik:',
      '🎯 Equilíbrio do rosto e cabelo:',
      `• ${faceMap[sel.faceShape]}`,
      `• ${hairMap[sel.hairType]}`,
      note.rawNote ? `• Nota aplicada ("${note.rawNote}"): adaptada diretamente à altura do degradê e comprimento superior.` : '',
      '',
      '🏆 3 Opções recomendadas:',
      opt1,
      opt2,
      opt3,
      '',
      `🧔 Barba: ${
        sel.beardPref === 'none'
          ? 'Patilhas disfarçadas suavemente ao nível da orelha.'
          : sel.beardPref === 'light_stubble'
          ? 'Barba curta (2–4 mm) com linha da face nítida e pescoço 1–2 dedos acima da maçã-de-adão.'
          : sel.beardPref === 'boxed_trimmed'
          ? 'Barba definida (3–4 mm nas bochechas e 6–8 mm no queixo) ligada ao degradê.'
          : 'Barba cheia aparada com ligação progressiva e óleo hidratante.'
      }`,
      '🧴 Cuidados em casa: lave 2–3× por semana com água morna, use pouca cera mate e renove o contorno a cada 10–14 dias.',
      serviceBlock,
      '📌 Nota: o seu barbeiro confirma os milímetros exatos na cadeira antes de cortar.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang === 'de') {
    const faceMap: Record<StyleFaceShapeId, string> = {
      oval: 'Ovales Gesicht: ausgewogene Proportionen — ein sauberer Low/Mid Taper Fade mit texturiertem Deckhaar passt perfekt.',
      round: 'Rundes Gesicht: schmalere Seiten (Mid/Drop Fade) und etwas Höhe oben strecken die Kontur optisch.',
      square: 'Markantes/eckiges Gesicht: klare Schläfenkonturen mit Side Part, Crew Fade oder Buzz Taper betonen die Kinnlinie.',
      oblong: 'Längliches Gesicht: oben nicht zu hoch stylen; seitlich etwas Fülle belassen (#2–#3 Low Taper) plus leichter Pony.',
      heart: 'Breite Stirn: nach vorne gestylte Textur (French Crop) gleicht die Stirnpartie harmonisch aus.',
      unsure: 'Vielseitig: ein mittlerer bis tiefer Taper Fade ist die sicherste Wahl — Ihr Barbier stimmt die Details direkt vor Ort ab.',
    };
    const hairMap: Record<StyleHairTypeId, string> = {
      straight: 'Glattes Haar: Point-Cut mit der Schere oben sorgt für natürliche Bewegung ohne steifes Abstehen.',
      wavy: 'Welliges Haar: 4–6 cm gestufte Länge oben bringt natürliche Wellen mühelos zur Geltung.',
      curly: 'Lockiges Haar: oben Längenreserve für das Trocknen lassen und Schläfen sauber faden (Protein-Glättung optional möglich).',
      coarse: 'Kräftiges Haar: gezieltes Ausdünnen oder strukturierter Crop für über 2 Wochen Formhalt.',
      fine: 'Feines Haar: auf feuchtes Gel verzichten; kurzer Textured Crop mit mattem Volumenpuder wirkt deutlich voller.',
      short_sides: 'Aktuell kurz: heute scharfe Konturen + 3–4 Wochen Wachstumsplan für das Deckhaar.',
    };
    const opt1 =
      sel.faceShape === 'oblong' || note.foreheadOrReceding
        ? '1) Top-Empfehlung: Low Taper + Textured French Crop — ~2 Min. täglich.'
        : sel.faceShape === 'round'
        ? '1) Top-Empfehlung: Mid Drop Fade + leichter Textured Quiff — ~3–4 Min.'
        : '1) Top-Empfehlung: Sauberer Taper Fade + Scherenschnitt oben — ~2–3 Min.';
    const opt2 =
      note.softSidesNoZero || sel.lookGoal === 'classic_clean'
        ? '2) Klassiker: Scherenschnitt / Low Taper #2 + natürlicher Seitenscheitel — ~2 Min.'
        : '2) Modern: Low/Mid Drop Fade + Crew Cut oder strukturierter Crop — ~1–2 Min.';
    const opt3 =
      sel.lookGoal === 'vip_occasion'
        ? '3) Event-Paket: Präzisionsschnitt + Bartkontur + Dampf-Peeling / Schwarze Maske 1 Tag vorher.'
        : '3) Pflegeleicht: Buzz oder kurzer Crop Fade + Rasiermesser-Kontur — ~1 Min.';
    return [
      '✂️ Persönlicher Schnitt- & Bart-Plan — Salon Boumlik:',
      '🎯 Proportionen & Haarstruktur:',
      `• ${faceMap[sel.faceShape]}`,
      `• ${hairMap[sel.hairType]}`,
      note.rawNote ? `• Ihr Hinweis („${note.rawNote}“) fließt direkt in Fade-Höhe und Deckhaarlänge ein.` : '',
      '',
      '🏆 3 Empfohlene Optionen:',
      opt1,
      opt2,
      opt3,
      '',
      `🧔 Bart-Styling: ${
        sel.beardPref === 'none'
          ? 'Koteletten sauber auf halber Ohrhöhe ausgeblendet.'
          : sel.beardPref === 'light_stubble'
          ? '2–4 mm Kurz-Bart mit klarer Wangenlinie und Halslinie 1–2 Finger über dem Kehlkopf.'
          : sel.beardPref === 'boxed_trimmed'
          ? 'Markante Kontur (Wangen 3–4 mm, Kinn 6–8 mm) nahtlos in die Schläfen verblendet.'
          : 'Gepflegter Vollbart mit sauberem Übergang und Bartöl.'
      }`,
      '🧴 Pflege zu Hause: 2–3× pro Woche lauwarm waschen, sparsam matte Paste verwenden und alle 10–14 Tage Konturen auffrischen.',
      serviceBlock,
      '📌 Hinweis: Ihr Barbier stimmt die genauen Aufsatzlängen direkt am Stuhl auf Ihre Wuchsrichtung ab.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  // Hindi (hi)
  const faceMap: Record<StyleFaceShapeId, string> = {
    oval: 'अंडाकार चेहरा: स्वाभाविक संतुलन — साफ Low/Mid Taper Fade और ऊपर टेक्सचर्ड कट सबसे बेहतरीन दिखता है।',
    round: 'गोल चेहरा: साइड्स को टाइट (Mid/Drop Fade) रखें और ऊपर हल्का वॉल्यूम दें ताकि चेहरा लंबा और शार्प दिखे।',
    square: 'चौकोर चेहरा: साइड पार्ट, क्रू फेड या बज़ टेपर के साथ शार्प टेम्पल लाइन आपकी मज़बूत जॉलाइन को उभारती है।',
    oblong: 'लंबा चेहरा: ऊपर बहुत ऊंचा वॉल्यूम या बहुत हाई फेड से बचें; साइड में हल्की लंबाई (#2–#3 Low Taper) और आगे सॉफ्ट फ्रिंज रखें।',
    heart: 'चौड़ा माथा: आगे की ओर टेक्सचर्ड फ्रेंच क्रॉप माथे को संतुलित करता है।',
    unsure: 'संतुलित विकल्प: मीडियम-लो टेपर सबसे सुरक्षित स्टाइल है; आपका नाई कुर्सी पर कुछ सेकंड में सटीक फ़िट तय कर देगा।',
  };
  const hairMap: Record<StyleHairTypeId, string> = {
    straight: 'सीधे बाल: ऊपर कैंची से पॉइंट-कट टेक्सचर प्राकृतिक मूवमेंट देता है।',
    wavy: 'लहराते बाल: ऊपर 4–6 सेमी लेयर रखने से प्राकृतिक वेव आसानी से सेट रहती हैं।',
    curly: 'घुंघराले बाल: सूखने के बाद सिकुड़न का मार्जिन छोड़कर साइड्स में साफ टेपर करें (स्मूदनेस के लिए प्रोटीन केयर भी उपलब्ध है)।',
    coarse: 'घने/कड़े बाल: नियंत्रित थिनिंग या स्ट्रक्चर्ड क्रॉप 2+ हफ़्तों तक शेप बनाए रखता है।',
    fine: 'पतले बाल: गीले जेल से बचें; छोटे लेयर्ड क्रॉप + मैट वॉल्यूम पाउडर से बाल घने दिखते हैं।',
    short_sides: 'अभी छोटे बाल: आज शार्प पेरिमीटर क्लीन-अप और ऊपर 3–4 हफ़्तों का ग्रो-आउट प्लान।',
  };
  const opt1 =
    sel.faceShape === 'oblong' || note.foreheadOrReceding
      ? '1) बेस्ट मैच: Low Taper + Textured French Crop — रोज़ ~2 मिनट।'
      : sel.faceShape === 'round'
      ? '1) बेस्ट मैच: Mid Drop Fade + हल्का Textured Quiff — ~3–4 मिनट।'
      : '1) बेस्ट मैच: क्लीन Taper Fade + कैंची टेक्सचर्ड टॉप — रोज़ ~2–3 मिनट।';
  const opt2 =
    note.softSidesNoZero || sel.lookGoal === 'classic_clean'
      ? '2) क्लासिक विकल्प: सिज़र कट / #2 लो टेपर + नेचुरल साइड पार्ट — ~2 मिनट।'
      : '2) मॉडर्न विकल्प: Low/Mid Drop Fade + Crew Cut या Crop — ~1–2 मिनट।';
  const opt3 =
    sel.lookGoal === 'vip_occasion'
      ? '3) ख़ास अवसर पैकेज: प्रिसिजन कट + दाढ़ी शेपिंग + इवेंट से 1 दिन पहले स्टीम स्क्रब/ब्लैक मास्क।'
      : '3) आसान विकल्प: शॉर्ट बज़/क्रॉप फेड + रेज़र लाइन-अप — ~1 मिनट।';
  return [
    '✂️ पर्सनलाइज़्ड हेयरकट और दाढ़ी प्लान — Salon Boumlik:',
    '🎯 चेहरा और बाल संतुलन:',
    `• ${faceMap[sel.faceShape]}`,
    `• ${hairMap[sel.hairType]}`,
    note.rawNote ? `• आपका नोट ("${note.rawNote}") फेड की ऊंचाई और ऊपर की लंबाई में शामिल कर लिया गया है।` : '',
    '',
    '🏆 3 अनुशंसित विकल्प:',
    opt1,
    opt2,
    opt3,
    '',
    `🧔 दाढ़ी: ${
      sel.beardPref === 'none'
        ? 'कान के बीच तक साफ मर्ज साइडबर्न।'
        : sel.beardPref === 'light_stubble'
        ? '2–4 मिमी स्टबल, साफ गाल रेखा और गले की लाइन सही अनुपात में।'
        : sel.beardPref === 'boxed_trimmed'
        ? 'शार्प जॉलाइन शेप (गाल 3–4 मिमी, ठुड्डी 6–8 मिमी) साइड फेड से जुड़ी हुई।'
        : 'पूरी सेट दाढ़ी, कंडीशनिंग ऑयल के साथ संतुलित ट्रिम।'
    }`,
    '🧴 घर पर देखभाल: सप्ताह में 2–3 बार गुनगुने पानी से धोएं, हल्का मैट वैक्स लगाएं और हर 10–14 दिन में किनारों को रीफ्रेश कराएं।',
    serviceBlock,
    '📌 नोट: आपका नाई कटिंग से पहले कुर्सी पर बालों की दिशा देखकर सटीक नंबर तय करेगा।',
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

  if (
    lang === 'fr' ||
    lang === 'en' ||
    lang === 'es' ||
    lang === 'zh' ||
    lang === 'pt' ||
    lang === 'de' ||
    lang === 'hi'
  ) {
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
