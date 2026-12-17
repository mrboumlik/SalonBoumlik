import React, { useState } from 'react';
import { Gift, Coins, CheckCircle2, Award } from 'lucide-react';
import { CrmClientProfile, Language } from '../types';
import {
  ClientLoyaltyPointsSummary,
  LoyaltyProgressState,
} from '../utils/loyaltyEngine';
import { pickLang } from '../utils/i18n';

interface LoyaltyProgressCardProps {
  clientName?: string;
  crmProfile?: CrmClientProfile | null;
  loyaltyProgress: LoyaltyProgressState;
  pointsSummary: ClientLoyaltyPointsSummary;
  lang: Language;
}

type RingTargetMode = 'free_service' | 'discount_reward';

export const LoyaltyProgressCard: React.FC<LoyaltyProgressCardProps> = ({
  clientName,
  crmProfile,
  loyaltyProgress,
  pointsSummary,
  lang,
}) => {
  const [ringMode, setRingMode] = useState<RingTargetMode>('free_service');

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
  const rewardCost = nextRewardTier?.pointsCost || 35;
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
    <div className="p-4 sm:p-5 rounded-2xl bg-stone-50 dark:bg-gradient-to-br dark:from-zinc-900 dark:via-zinc-950 dark:to-black border border-amber-300 dark:border-amber-500/35 space-y-4">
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
          <p className="text-[11px] text-stone-600 dark:text-zinc-400 mt-0.5 truncate">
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
                      ar: 'لديك نقاط كافية لفتح أعلى خصم (\u200E-10 MAD\u200E VIP)! يمكنك الاستبدال الآن.',
                      fr: 'Tous les paliers débloqués ! Échangez votre remise VIP (-10 MAD) ci-dessous.',
                      amz: 'ⵜⵉⵙⵎⵖⵓⵔⵉⵏ ⴰⴽⴽⵯ ⵕⵥⵎⵏⵜ (-10 MAD VIP)!',
                      en: 'All reward tiers unlocked! Redeem your -10 MAD VIP discount below.',
                      es: '¡Todos los premios desbloqueados! Canjea -10 MAD VIP abajo.',
                      zh: '已解锁全部积分等级！可在下方兑换 -10 MAD VIP 折扣。',
                      pt: 'Todos os níveis desbloqueados! Resgate o desconto VIP -10 MAD abaixo.',
                      de: 'Alle Stufen freigeschaltet! -10 MAD VIP-Rabatt unten einlösen.',
                      hi: 'सभी रिवॉर्ड स्तर अनलॉक! नीचे -10 MAD VIP छूट रिडीम करें।',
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

              <div className="text-[11px] text-stone-600 dark:text-zinc-400">
                {pickLang(lang, {
                  ar: 'تُحتسب النقاط حسب الخدمة المختارة (+3 إلى +22 نقطة/زيارة) فور تأكيد الحضور.',
                  fr: 'Points calculés selon vos services (+3 à +22 pts/visite) dès validation de présence.',
                  amz: 'ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵙ ⵜⵡⵓⵔⵉ (+3–22 pts/ⵜⵉⵔⵣⵉ) ⴷⴼⴼⵉⵔ ⵓⵙⵏⵜⵎ.',
                  en: 'Points are earned per chosen service (+3 to +22 pts/visit) upon confirmed check-in.',
                  es: 'Los puntos se calculan según el servicio (+3 a +22 pts/visita) al confirmar asistencia.',
                  zh: '确认到店后，将按所选项目发放积分（每次 +3 至 +22 分）。',
                  pt: 'Os pontos são atribuídos por serviço (+3 a +22 pts/visita) após confirmar presença.',
                  de: 'Punkte werden je Service (+3 bis +22 Pkt./Besuch) nach bestätigtem Besuch gutgeschrieben.',
                  hi: 'उपस्थिति की पुष्टि होने पर चुनी गई सेवा के अनुसार (+3 से +22 अंक/विज़िट) अंक मिलते हैं।',
                })}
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
    </div>
  );
};
