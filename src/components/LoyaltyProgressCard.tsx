import React, { useState } from 'react';
import { Gift, Coins, CheckCircle2, Award, BookmarkCheck, Loader2 } from 'lucide-react';
import { CrmClientProfile, Language } from '../types';
import {
  ClientLoyaltyPointsSummary,
  LoyaltyProgressState,
} from '../utils/loyaltyEngine';
import {
  formatMADValue,
  useLoyaltyConfig,
  computePointsCashValueMAD,
} from '../utils/loyaltyConfigStore';
import { parseClientRewardDecision, recordClientRewardChoice } from '../utils/crmStore';
import { sendDualAlert } from '../utils/notifications';
import { pickLang } from '../utils/i18n';
import { formatDateDMY } from '../utils/dateFormat';
import { BidiToken } from './BidiToken';

interface LoyaltyProgressCardProps {
  clientName?: string;
  clientPhone?: string;
  crmProfile?: CrmClientProfile | null;
  loyaltyProgress: LoyaltyProgressState;
  pointsSummary: ClientLoyaltyPointsSummary;
  lang: Language;
  onRewardChoiceSaved?: (updated: CrmClientProfile) => void;
}

type RingTargetMode = 'free_service' | 'discount_reward';

export const LoyaltyProgressCard: React.FC<LoyaltyProgressCardProps> = ({
  clientName,
  clientPhone,
  crmProfile,
  loyaltyProgress,
  pointsSummary,
  lang,
  onRewardChoiceSaved,
}) => {
  const loyaltyConfig = useLoyaltyConfig();
  const [ringMode, setRingMode] = useState<RingTargetMode>('free_service');
  const [choiceBusy, setChoiceBusy] = useState<'redeem' | 'keep' | null>(null);
  const [localDecisionOverride, setLocalDecisionOverride] = useState<{
    rewardNote?: string;
    customDiscountMAD?: number;
  } | null>(null);

  // Free Service / Visit Milestone Target math (5 confirmed visits per progressive bracket)
  const visitTierTarget = loyaltyProgress.tierSize; // 5 visits
  const visitsInCurrentCycle = loyaltyProgress.justUnlockedMilestone
    ? visitTierTarget
    : loyaltyProgress.stepsInCurrentBracket;
  const visitsRemainingToMilestone = loyaltyProgress.justUnlockedMilestone
    ? 0
    : Math.max(0, loyaltyProgress.visitsRemaining);
  const freeServicePct = loyaltyProgress.justUnlockedMilestone
    ? 100
    : Math.min(100, Math.round((visitsInCurrentCycle / visitTierTarget) * 100));

  // Points Reward Target math from live Firebase points balance
  const nextRewardTier = pointsSummary.nextTier;
  const rewardCost = nextRewardTier?.pointsCost || 50;
  const rewardBalance = pointsSummary.pointsBalance;
  const pointsToNextDiscount = pointsSummary.pointsRemainingForNextTier;
  const discountRewardPct = pointsSummary.progressToNextTierPct;
  const allDiscountTiersUnlocked = nextRewardTier ? rewardBalance >= nextRewardTier.pointsCost : false;

  // Active circular ring metrics based on toggle
  const isFreeServiceMode = ringMode === 'free_service';
  const ringPct = isFreeServiceMode ? freeServicePct : discountRewardPct;
  const ringCurrent = isFreeServiceMode ? visitsInCurrentCycle : rewardBalance;
  const ringTarget = isFreeServiceMode ? visitTierTarget : rewardCost;
  const remainingCount = isFreeServiceMode ? visitsRemainingToMilestone : pointsToNextDiscount;
  const isGoalReached = remainingCount === 0;

  // SVG Circle geometry (crisp 124x124 viewBox)
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (Math.min(100, Math.max(0, ringPct)) / 100) * circumference;

  const targetRewardTitle = isFreeServiceMode
    ? loyaltyProgress.justUnlockedMilestone
      ? loyaltyProgress.justUnlockedRewardTitle || loyaltyProgress.nextRewardTitle
      : loyaltyProgress.nextRewardTitle
    : nextRewardTier
    ? nextRewardTier.discountMAD > 0
      ? `${pickLang(lang, nextRewardTier.label)} (\u200E-${nextRewardTier.discountMAD} MAD\u200E)`
      : pickLang(lang, nextRewardTier.label)
    : '';

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      lang={lang}
      className="p-4 sm:p-5 rounded-2xl bg-stone-50 dark:bg-gradient-to-br dark:from-zinc-900 dark:via-zinc-950 dark:to-black border border-amber-300 dark:border-amber-500/35 space-y-4"
    >
      {/* Header + Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-stone-200 dark:border-zinc-800/90 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
            <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
              {pickLang(lang, {
                ar: 'تقدم الولاء • Loyalty Progress',
                fr: 'Progression Fidélité',
                amz: 'ⴰⵙⴰⵍⴰⵢ ⵏ ⵜⵏⴼⵍⵓⵙⵜ',
                en: 'Loyalty Progress',
                es: 'Progreso de Fidelidad',
                zh: '积分与会员进度',
                pt: 'Progresso de Fidelidade',
                de: 'Treue-Fortschritt',
                hi: 'लॉयल्टी प्रगति',
              })}
            </h4>
          </div>
          <p className="text-[11px] text-stone-600 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-1.5">
            <span>
              {clientName ? `${clientName} · ` : ''}
              {crmProfile?.isVip ? 'VIP · ' : ''}
              {pickLang(lang, {
                ar: `الرصيد الحالي: ${pointsSummary.pointsBalance} نقطة`,
                fr: `Solde actuel : ${pointsSummary.pointsBalance} pts`,
                amz: `ⵜⵉⵏⵇⵇⵉⴹⵉⵏ : ${pointsSummary.pointsBalance} pts`,
                en: `Current Balance: ${pointsSummary.pointsBalance} pts`,
                es: `Saldo actual: ${pointsSummary.pointsBalance} pts`,
                zh: `当前积分余额：${pointsSummary.pointsBalance} 分`,
                pt: `Saldo atual: ${pointsSummary.pointsBalance} pts`,
                de: `Aktuelles Guthaben: ${pointsSummary.pointsBalance} Pkt.`,
                hi: `वर्तमान बैलेंस: ${pointsSummary.pointsBalance} अंक`,
              })}
            </span>
            <BidiToken className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-mono font-bold text-[10px]">
              {`= ${formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD`}
            </BidiToken>
          </p>
        </div>

        {/* Interactive Toggle: Visit Milestone vs Points Reward */}
        <div className="inline-flex rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 p-0.5 text-[11px] font-bold self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setRingMode('free_service')}
            className={`px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
              isFreeServiceMode
                ? 'bg-amber-500 text-black shadow-xs'
                : 'text-stone-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Gift className="w-3.5 h-3.5 flex-shrink-0" />
            <span>
              {pickLang(lang, {
                ar: 'مكافأة الزيارات',
                fr: 'Paliers Visites',
                amz: 'ⵜⵉⵔⵣⵉⵡⵉⵏ',
                en: 'Visit Milestones',
                es: 'Premios Visitas',
                zh: '到店里程碑',
                pt: 'Marcos de Visitas',
                de: 'Besuchs-Meilensteine',
                hi: 'विज़िट माइलस्टोन',
              })}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setRingMode('discount_reward')}
            className={`px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
              !isFreeServiceMode
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-stone-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Coins className="w-3.5 h-3.5 flex-shrink-0" />
            <span>
              {pickLang(lang, {
                ar: 'مكافآت النقاط',
                fr: 'Remise Points',
                amz: 'ⴰⵙⵉⴷⵔ ⵙ ⵜⵏⵇⵇⵉⴹⵉⵏ',
                en: 'Points Rewards',
                es: 'Premios Puntos',
                zh: '积分奖励',
                pt: 'Prémios de Pontos',
                de: 'Punkte-Prämien',
                hi: 'पॉइंट्स रिवॉर्ड',
              })}
            </span>
          </button>
        </div>
      </div>

      {/* Clear separation & stacking policy notice between Visit Milestones and Points Cash Rewards */}
      <div className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800 text-[11px] text-stone-600 dark:text-zinc-400 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span>{pickLang(lang, { ar: 'قيمة النقط:', fr: 'Valeur :', en: 'Value:' })}</span>
          <BidiToken className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
            {`${loyaltyConfig.pointsPerMad} pts = 1 MAD`}
          </BidiToken>
          <span aria-hidden="true">·</span>
          <span>{pickLang(lang, { ar: 'كسب:', fr: 'Gain :', en: 'Earn:' })}</span>
          <BidiToken className="font-mono font-bold text-amber-700 dark:text-amber-300">
            {`1 pt / ${loyaltyConfig.madPerPoint} MAD`}
          </BidiToken>
        </div>
        <span className="font-bold text-amber-700 dark:text-amber-300">
          {loyaltyConfig.allowStackingMilestoneAndPoints
            ? pickLang(lang, {
                ar: 'يمكن الجمع بين هدية الزيارات وخصم النقط',
                fr: 'Cumul autorisé (visites + points)',
                en: 'Visit gift + points discount can stack',
              })
            : pickLang(lang, {
                ar: 'مكافأة الزيارات وخصم النقط منفصلان (واحدة لكل حجز)',
                fr: 'Paliers visites et points séparés (1 par RDV)',
                en: 'Visit gifts & points discounts separate (1 per booking)',
              })}
        </span>
      </div>

      {/* Circular Progress Bar + Next Reward Details */}
      <div className="flex flex-col sm:flex-row items-center gap-5">
        {/* SVG Circular Progress Ring */}
        <div className="relative w-32 h-32 flex-shrink-0 flex items-center justify-center">
          <svg
            className="w-full h-full -rotate-90"
            viewBox="0 0 124 124"
            role="img"
            aria-label={`${ringPct}% loyalty progress toward ${targetRewardTitle}`}
          >
            <defs>
              <linearGradient id="loyaltyRingGradAmber" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#10B981" />
              </linearGradient>
              <linearGradient id="loyaltyRingGradEmerald" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#10B981" />
                <stop offset="100%" stopColor="#34D399" />
              </linearGradient>
            </defs>

            {/* Track Circle */}
            <circle
              cx="62"
              cy="62"
              r={radius}
              fill="none"
              className="stroke-stone-200 dark:stroke-zinc-800"
              strokeWidth="10"
            />

            {/* Progress Arc */}
            <circle
              cx="62"
              cy="62"
              r={radius}
              fill="none"
              stroke={
                isGoalReached || !isFreeServiceMode
                  ? 'url(#loyaltyRingGradEmerald)'
                  : 'url(#loyaltyRingGradAmber)'
              }
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-700 ease-out"
            />
          </svg>

          {/* Center Numeric Metric inside Ring */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className="font-mono font-black text-xl text-slate-900 dark:text-white tabular-nums leading-none">
              {ringPct}%
            </span>
            <span className="font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300 tabular-nums mt-1" dir="ltr">
              {ringCurrent} / {ringTarget}
            </span>
            <span className="text-[9px] text-stone-500 dark:text-zinc-400 font-semibold uppercase tracking-wider">
              {isFreeServiceMode
                ? pickLang(lang, {
                    ar: 'زيارات',
                    fr: 'visites',
                    amz: 'ⵜⵉⵔⵣⴰ',
                    en: 'visits',
                    es: 'visitas',
                    zh: '次',
                    pt: 'visitas',
                    de: 'Besuche',
                    hi: 'विज़िट',
                  })
                : pickLang(lang, {
                    ar: 'نقطة',
                    fr: 'pts',
                    amz: 'ⵜⵉⵏⵇⵇⵉⴹⵉⵏ',
                    en: 'pts',
                    es: 'pts',
                    zh: '分',
                    pt: 'pts',
                    de: 'Pkt.',
                    hi: 'अंक',
                  })}
            </span>
          </div>
        </div>

        {/* Remaining Visits / Points & Next Reward Explanation */}
        <div className="flex-1 min-w-0 text-center sm:text-start space-y-2.5">
          <div>
            <span className="text-[11px] font-bold text-stone-500 dark:text-zinc-400 block">
              {isFreeServiceMode
                ? pickLang(lang, {
                    ar: `المكافأة التالية (الزيارة ${loyaltyProgress.nextMilestone}):`,
                    fr: `Prochain palier (${loyaltyProgress.nextMilestone} visites) :`,
                    amz: `ⵜⴰⵙⵎⵖⵓⵔⵜ ⵉⴷⴷⴰⵏ (ⵜⵉⵔⵣⵉ ${loyaltyProgress.nextMilestone}) :`,
                    en: `Next Visit Milestone (#${loyaltyProgress.nextMilestone}):`,
                    es: `Próximo premio (Visita #${loyaltyProgress.nextMilestone}):`,
                    zh: `下一个到店礼遇（第 ${loyaltyProgress.nextMilestone} 次）：`,
                    pt: `Próximo marco (Visita #${loyaltyProgress.nextMilestone}):`,
                    de: `Nächster Besuchs-Meilenstein (#${loyaltyProgress.nextMilestone}):`,
                    hi: `अगला विज़िट माइलस्टोन (#${loyaltyProgress.nextMilestone}):`,
                  })
                : pickLang(lang, {
                    ar: 'المكافأة القادمة لاستبدال النقاط:',
                    fr: 'Prochaine récompense échangeable :',
                    amz: 'ⵜⴰⵙⵎⵖⵓⵔⵜ ⵉⴷⴷⴰⵏ :',
                    en: 'Next Redeemable Reward Tier:',
                    es: 'Próxima recompensa canjeable:',
                    zh: '下一个可兑换积分等级：',
                    pt: 'Próxima recompensa resgatável:',
                    de: 'Nächste einlösbare Prämienstufe:',
                    hi: 'अगला रिडीम करने योग्य रिवॉर्ड स्तर:',
                  })}
            </span>

            <div className="text-sm sm:text-base font-black text-amber-700 dark:text-amber-300 mt-0.5 break-words">
              {targetRewardTitle}
            </div>
          </div>

          {isGoalReached ? (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center justify-center sm:justify-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              <span>
                {isFreeServiceMode
                  ? pickLang(lang, {
                      ar: 'مبروك! مكافأتك جاهزة للمطالبة في الصالون الآن.',
                      fr: 'Félicitations ! Votre récompense est débloquée au salon !',
                      amz: 'ⵜⴰⵙⵎⵖⵓⵔⵜ ⵏⵏⴽ ⵜⵡⵊⴷ ⵖⵉⵍⴰⴷ!',
                      en: 'Congrats! Your milestone reward is unlocked and ready!',
                      es: '¡Felicidades! Tu premio está listo para reclamar.',
                      zh: '恭喜！您的到店礼遇已解锁，可在店使用。',
                      pt: 'Parabéns! A sua recompensa foi desbloqueada no salão.',
                      de: 'Glückwunsch! Ihre Meilenstein-Prämie ist bereit.',
                      hi: 'बधाई हो! आपका माइलस्टोन रिवॉर्ड तैयार है।',
                    })
                  : allDiscountTiersUnlocked
                  ? pickLang(lang, {
                      ar: 'لديك نقاط كافية لفتح أعلى خصم متاح! يمكنك الاستبدال الآن.',
                      fr: 'Tous les paliers débloqués ! Échangez votre récompense ci-dessous.',
                      amz: 'ⵜⵉⵙⵎⵖⵓⵔⵉⵏ ⴰⴽⴽⵯ ⵕⵥⵎⵏⵜ!',
                      en: 'All reward tiers unlocked! Redeem your top reward below.',
                      es: '¡Todos los premios desbloqueados! Canjea abajo.',
                      zh: '已解锁全部积分等级！可在下方兑换最高奖励。',
                      pt: 'Todos os níveis desbloqueados! Resgate abaixo.',
                      de: 'Alle Stufen freigeschaltet! Unten einlösen.',
                      hi: 'सभी रिवॉर्ड स्तर अनलॉक! नीचे रिडीम करें।',
                    })
                  : pickLang(lang, {
                      ar: 'وصلت للهدف! يمكنك استبدال نقاطك الآن.',
                      fr: 'Objectif atteint ! Prêt à échanger.',
                      amz: 'ⵜⵓⵡⴹⴷ ⴰⵡⵜⵜⴰⵙ! ⵜⵥⴹⴰⵕⴷ ⴰⴷ ⵜⵙⵏⴼⵍⴷ ⵖⵉⵍⴰⴷ.',
                      en: 'Goal reached! Ready to redeem.',
                      es: '¡Meta alcanzada! Listo para canjear.',
                      zh: '已达成目标！立即兑换奖励。',
                      pt: 'Objetivo atingido! Pronto para resgatar.',
                      de: 'Ziel erreicht! Bereit zum Einlösen.',
                      hi: 'लक्ष्य पूरा हुआ! रिडीम करने के लिए तैयार।',
                    })}
              </span>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-white dark:bg-zinc-900/90 border border-stone-200 dark:border-zinc-800 space-y-1">
              <div className="text-xs font-black text-slate-900 dark:text-white tabular-nums">
                {isFreeServiceMode
                  ? pickLang(lang, {
                      ar: `متبقي ${remainingCount} ${remainingCount === 1 ? 'زيارة مؤكدة' : 'زيارات مؤكدة'} للحصول على المكافأة`,
                      fr: `Plus que ${remainingCount} visite${remainingCount > 1 ? 's' : ''} confirmée${remainingCount > 1 ? 's' : ''}`,
                      amz: `ⵉⵖⴰⵎⴰ ${remainingCount} ⵏ ⵜⵉⵔⵣⴰ ⵉ ⵜⵙⵎⵖⵓⵔⵜ`,
                      en: `${remainingCount} verified visit${remainingCount === 1 ? '' : 's'} left until reward`,
                      es: `Faltan ${remainingCount} visita${remainingCount === 1 ? '' : 's'} verificada${remainingCount === 1 ? '' : 's'}`,
                      zh: `再确认到店 ${remainingCount} 次即可获得礼遇`,
                      pt: `Falta(m) ${remainingCount} visita(s) confirmada(s) para o prémio`,
                      de: `Noch ${remainingCount} bestätigte(r) Besuch(e) bis zur Prämie`,
                      hi: `रिवॉर्ड के लिए ${remainingCount} सत्यापित विज़िट शेष`,
                    })
                  : (
                    <>
                      {pickLang(lang, {
                        ar: `متبقي ${remainingCount} نقطة للحصول على المكافأة`,
                        amz: `ⵉⵖⴰⵎⴰ ${remainingCount} pts ⵉ ⵜⵙⵎⵖⵓⵔⵜ`,
                        en: `${remainingCount} points until your next reward`,
                        es: `Faltan ${remainingCount} puntos para tu próxima recompensa`,
                        fr: `Plus que ${remainingCount} points avant votre récompense`,
                        zh: `还差 ${remainingCount} 积分即可解锁下一奖励`,
                        pt: `Faltam ${remainingCount} pontos para a próxima recompensa`,
                        de: `Noch ${remainingCount} Punkte bis zur nächsten Prämie`,
                        hi: `अगले रिवॉर्ड के लिए ${remainingCount} अंक शेष`,
                      })}
                    </>
                  )}
              </div>

              <div className="text-[11px] text-stone-600 dark:text-zinc-400 flex flex-wrap items-center gap-1.5">
                <span>
                  {pickLang(lang, {
                    ar: 'تكسب فور تأكيد الحضور:',
                    fr: 'Dès validation :',
                    en: 'On check-in:',
                  })}
                </span>
                <BidiToken className="font-mono font-bold text-amber-700 dark:text-amber-300">
                  {`1 pt / ${loyaltyConfig.madPerPoint} MAD`}
                </BidiToken>
                <span aria-hidden="true">·</span>
                <BidiToken className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  {`${loyaltyConfig.pointsPerMad} pts = 1 MAD`}
                </BidiToken>
              </div>
            </div>
          )}

          {/* Clean unboxed Firebase telemetry metadata */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-[10px] text-stone-500 dark:text-zinc-500 tabular-nums">
            <span>
              {pickLang(lang, {
                ar: `إجمالي المكتسب: ${pointsSummary.pointsEarnedTotal} نقطة`,
                fr: `Gagné : ${pointsSummary.pointsEarnedTotal} pts`,
                amz: `ⴰⴽⴽⵯ : ${pointsSummary.pointsEarnedTotal} pts`,
                en: `Earned: ${pointsSummary.pointsEarnedTotal} pts`,
                es: `Ganado: ${pointsSummary.pointsEarnedTotal} pts`,
                zh: `累计获得：${pointsSummary.pointsEarnedTotal} 分`,
                pt: `Ganho: ${pointsSummary.pointsEarnedTotal} pts`,
                de: `Gesammelt: ${pointsSummary.pointsEarnedTotal} Pkt.`,
                hi: `कुल अर्जित: ${pointsSummary.pointsEarnedTotal} अंक`,
              })}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {pickLang(lang, {
                ar: `زيارات مؤكدة: ${loyaltyProgress.verifiedVisits}`,
                fr: `Visites vérifiées : ${loyaltyProgress.verifiedVisits}`,
                amz: `ⵜⵉⵔⵣⵉⵡⵉⵏ : ${loyaltyProgress.verifiedVisits}`,
                en: `Verified visits: ${loyaltyProgress.verifiedVisits}`,
                es: `Visitas verificadas: ${loyaltyProgress.verifiedVisits}`,
                zh: `已确认到店：${loyaltyProgress.verifiedVisits} 次`,
                pt: `Visitas confirmadas: ${loyaltyProgress.verifiedVisits}`,
                de: `Bestätigte Besuche: ${loyaltyProgress.verifiedVisits}`,
                hi: `सत्यापित विज़िट: ${loyaltyProgress.verifiedVisits}`,
              })}
            </span>
            {pointsSummary.activeDiscountMAD > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                  <span dir="ltr">-{pointsSummary.activeDiscountMAD} MAD</span>{' '}
                  {pickLang(lang, {
                    ar: 'نشط',
                    fr: 'Actif',
                    amz: 'ⵉⵔⵎ',
                    en: 'Active',
                    es: 'Activo',
                    zh: '已激活',
                    pt: 'Ativo',
                    de: 'Aktiv',
                    hi: 'सक्रिय',
                  })}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Reward Threshold Choice: Claim Gift vs. Keep Points */}
      {(() => {
        const effectivePhone = (clientPhone || crmProfile?.phoneDisplay || crmProfile?.normalizedPhone || '').trim();
        const thresholdReached =
          loyaltyProgress.justUnlockedMilestone !== null ||
          loyaltyProgress.unlockedCount > 0 ||
          pointsSummary.canRedeemAny;
        const effectiveNote = localDecisionOverride?.rewardNote ?? crmProfile?.rewardNote;
        const effectiveDiscount =
          localDecisionOverride?.customDiscountMAD ?? pointsSummary.activeDiscountMAD;
        const decision = parseClientRewardDecision(effectiveNote, {
          customDiscountMAD: effectiveDiscount,
          thresholdReached,
        });

        if (!thresholdReached && decision.status === 'none') return null;

        const tierPool = pointsSummary.tiers || [];
        const eligibleTier =
          [...tierPool].reverse().find((t) => pointsSummary.pointsBalance >= t.pointsCost) ||
          tierPool[0];
        if (!eligibleTier) return null;

        const handleChoice = async (choice: 'redeem' | 'keep') => {
          if (!effectivePhone || choiceBusy) return;
          setChoiceBusy(choice);
          try {
            const tierLabel =
              pointsSummary.canRedeemAny
                ? pickLang(lang, eligibleTier.label)
                : loyaltyProgress.justUnlockedRewardTitle || loyaltyProgress.nextRewardTitle;
            const updated = await recordClientRewardChoice({
              phone: effectivePhone,
              clientName: clientName || crmProfile?.clientName || 'Client',
              choice,
              rewardKind: eligibleTier.rewardKind,
              pointsCost: eligibleTier.pointsCost,
              discountMAD: pointsSummary.canRedeemAny ? eligibleTier.discountMAD : 0,
              tierLabel,
              verifiedVisits: loyaltyProgress.verifiedVisits,
            });
            setLocalDecisionOverride({
              rewardNote: updated.rewardNote,
              customDiscountMAD: updated.customDiscountMAD,
            });
            onRewardChoiceSaved?.(updated);
            sendDualAlert(
              choice === 'redeem'
                ? pickLang(lang, {
                    ar: '🎁 تم تسجيل طلب الاستفادة من الهدية!',
                    fr: '🎁 Cadeau activé avec succès !',
                    amz: '🎁 ⵜⴰⵙⵎⵖⵓⵔⵜ ⵜⴻⵜⵜⵓⵙⵎⵔⵙ!',
                    en: '🎁 Reward claim recorded!',
                    es: '🎁 ¡Regalo activado!',
                    zh: '🎁 已记录领取礼品！',
                    pt: '🎁 Prémio ativado!',
                    de: '🎁 Prämie aktiviert!',
                    hi: '🎁 पुरस्कार दावा दर्ज किया गया!',
                  })
                : pickLang(lang, {
                    ar: '💰 تم تأكيد الاحتفاظ بالنقط كاملة!',
                    fr: '💰 Points conservés pour vos prochaines visites !',
                    amz: '💰 ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵏⵏⴽ ⵜⵜⵓⵃⴹⴰⵏⵜ!',
                    en: '💰 Points kept safely for future visits!',
                    es: '💰 ¡Puntos guardados para futuras visitas!',
                    zh: '💰 积分已全部保留供下次使用！',
                    pt: '💰 Pontos guardados para futuras visitas!',
                    de: '💰 Punkte für zukünftige Besuche gespeichert!',
                    hi: '💰 अंक भविष्य की विज़िट के लिए सुरक्षित रखे गए!',
                  }),
              {
                body: updated.rewardNote || '',
                type: 'success',
              }
            );
          } catch (err) {
            console.error('Reward choice error:', err);
            sendDualAlert(
              pickLang(lang, {
                ar: 'تعذر حفظ الاختيار حالياً. حاول مرة أخرى.',
                fr: 'Impossible d’enregistrer votre choix pour le moment.',
                amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵃⴹⵓ ⴰⴼⵔⴰⵏ.',
                en: 'Could not save your choice right now. Please try again.',
                es: 'No se pudo guardar tu elección ahora.',
                zh: '暂时无法保存选择，请重试。',
                pt: 'Não foi possível guardar a escolha agora.',
                de: 'Auswahl konnte nicht gespeichert werden.',
                hi: 'अभी आपकी पसंद सहेजी नहीं जा सकी।',
              }),
              { type: 'warning', skipSound: true }
            );
          } finally {
            setChoiceBusy(null);
          }
        };

        return (
          <div className="pt-3 border-t border-amber-200 dark:border-amber-500/30 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-amber-800 dark:text-amber-300">
                <Gift className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  {pickLang(lang, {
                    ar: 'اختيارك للمكافأة عند بلوغ العتبة',
                    fr: 'Votre choix de récompense',
                    amz: 'ⴰⴼⵔⴰⵏ ⵏ ⵜⵙⵎⵖⵓⵔⵜ ⵏⵏⴽ',
                    en: 'Reward Threshold Choice',
                    es: 'Tu elección de recompensa',
                    zh: '奖励使用选择',
                    pt: 'Escolha da recompensa',
                    de: 'Ihre Prämienwahl',
                    hi: 'रिवॉर्ड सीमा चयन',
                  })}
                </span>
              </div>

              {decision.status !== 'none' && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    decision.status === 'redeemed'
                      ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
                      : decision.status === 'deferred'
                      ? 'bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-500/40'
                      : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                  }`}
                >
                  {decision.label}
                  {decision.date ? ` (${formatDateDMY(decision.date)})` : ''}
                </span>
              )}
            </div>

            {effectivePhone ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={Boolean(choiceBusy)}
                  onClick={() => void handleChoice('redeem')}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  {choiceBusy === 'redeem' ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Gift className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {pickLang(lang, {
                      ar: 'الاستفادة من الهدية',
                      fr: 'Profiter du cadeau',
                      amz: 'ⴰⵙⵙⵎⵔⵙ ⵏ ⵜⵙⵎⵖⵓⵔⵜ',
                      en: 'Claim Gift',
                      es: 'Usar regalo',
                      zh: '领取礼品',
                      pt: 'Usar prémio',
                      de: 'Geschenk einlösen',
                      hi: 'उपहार का लाभ लें',
                    })}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(choiceBusy)}
                  onClick={() => void handleChoice('keep')}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-amber-50 dark:hover:bg-zinc-800 border border-amber-400 dark:border-amber-500/50 text-amber-900 dark:text-amber-300 font-black text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {choiceBusy === 'keep' ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <BookmarkCheck className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {pickLang(lang, {
                      ar: 'الاحتفاظ بالنقط',
                      fr: 'Garder mes points',
                      amz: 'ⵃⴹⵓ ⵜⵉⵏⵇⵇⵉⴹⵉⵏ',
                      en: 'Keep Points',
                      es: 'Conservar puntos',
                      zh: '保留积分',
                      pt: 'Guardar pontos',
                      de: 'Punkte behalten',
                      hi: 'अंक सुरक्षित रखें',
                    })}
                  </span>
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-stone-600 dark:text-zinc-400">
                {pickLang(lang, {
                  ar: 'اختر «الاستفادة من الهدية» أو «الاحتفاظ بالنقط» عند تتبع تذكرتك أو مباشرة لدى الكيس.',
                  fr: 'Choisissez « Profiter du cadeau » ou « Garder mes points » dans le suivi ou à la caisse.',
                  amz: 'ⴼⵔⵏ ⵜⴰⵙⵎⵖⵓⵔⵜ ⵏⵖ ⵃⴹⵓ ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⴳ ⵓⴹⴼⴰⵕ.',
                  en: 'Choose Claim Gift or Keep Points in your booking tracker or directly at Caisse.',
                  es: 'Elige usar regalo o conservar puntos en tu seguimiento o en caja.',
                  zh: '请在预约追踪或收银台选择“领取礼品”或“保留积分”。',
                  pt: 'Escolha usar prémio ou guardar pontos no acompanhamento ou na caixa.',
                  de: 'Wählen Sie Geschenk einlösen oder Punkte behalten im Tracking oder an der Kasse.',
                  hi: 'अपनी बुकिंग ट्रैकिंग या कैश काउंटर पर उपहार या अंक सुरक्षित रखने का विकल्प चुनें।',
                })}
              </p>
            )}
          </div>
        );
      })()}
    </div>
  );
};
