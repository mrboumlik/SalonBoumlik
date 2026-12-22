import React, { useMemo, useState } from 'react';
import {
  Award,
  BookmarkCheck,
  Coins,
  Gift,
  Plus,
  Search,
  Sparkles,
  ExternalLink,
  CheckCircle2,
  Ticket,
  Crown,
  Sliders,
} from 'lucide-react';
import { AppointmentBooking, CrmClientProfile } from '../types';
import {
  adjustClientLoyaltyPoints,
  buildCrmClientSummaries,
  grantClientCustomDiscount,
  parseClientRewardDecision,
  recordClientRewardChoice,
  redeemLoyaltyPointsForDiscount,
} from '../utils/crmStore';
import {
  getEffectiveLoyaltyTiers,
  LOYALTY_POINT_TIERS,
  DEFAULT_FALLBACK_POINTS_PER_VISIT,
} from '../utils/loyaltyEngine';
import {
  computePointsCashValueMAD,
  formatMADValue,
  useLoyaltyConfig,
} from '../utils/loyaltyConfigStore';
import { LoyaltyConfigAdminPanel } from './LoyaltyConfigAdminPanel';
import { sendDualAlert } from '../utils/notifications';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { ClearableSearchInput } from './SearchInputBar';
import { matchesClientSearch } from '../utils/searchMatch';
import { formatDateDMY, useTimeFormatMode } from '../utils/dateFormat';
import { resolveEffectiveServicePrices, useShopPricingConfig } from '../utils/shopPricingStore';
import { BidiToken } from './BidiToken';

interface LoyaltyPointsAdminPanelProps {
  bookings: AppointmentBooking[];
  crmMap: Record<string, CrmClientProfile>;
  onOpenClientTracking?: (query: string) => void;
}

export const LoyaltyPointsAdminPanel: React.FC<LoyaltyPointsAdminPanelProps> = ({
  bookings,
  crmMap,
  onOpenClientTracking,
}) => {
  const { lang } = useLanguage();
  useTimeFormatMode();
  const loyaltyConfig = useLoyaltyConfig();
  const shopPricingConfig = useShopPricingConfig();
  const priceMap = useMemo(
    () =>
      resolveEffectiveServicePrices({
        dateStr: new Date().toISOString().slice(0, 10),
        shopConfig: shopPricingConfig,
      }).priceMap,
    [shopPricingConfig]
  );
  const effectiveTiers = useMemo(() => {
    const tiers = getEffectiveLoyaltyTiers(loyaltyConfig, priceMap);
    return tiers.length > 0 ? tiers : LOYALTY_POINT_TIERS;
  }, [loyaltyConfig, priceMap]);
  const [adminSubTab, setAdminSubTab] = useState<'balances' | 'config'>('balances');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'redeemable' | 'active_discount' | 'vip'>('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [adjustTargetClientId, setAdjustTargetClientId] = useState<string | null>(null);
  const [adjustPointsInput, setAdjustPointsInput] = useState<string>('5');

  const allClients = useMemo(
    () =>
      buildCrmClientSummaries(bookings, crmMap).sort((a, b) => {
        if (b.loyaltyPoints !== a.loyaltyPoints) return b.loyaltyPoints - a.loyaltyPoints;
        return b.verifiedVisits - a.verifiedVisits;
      }),
    [bookings, crmMap]
  );

  const kpis = useMemo(() => {
    let totalActivePoints = 0;
    let totalEarnedPoints = 0;
    let totalRedeemedPoints = 0;
    let activeDiscountClients = 0;
    let activeDiscountMAD = 0;

    allClients.forEach((c) => {
      totalActivePoints += c.loyaltyPoints;
      totalEarnedPoints += c.pointsEarnedTotal;
      totalRedeemedPoints += c.pointsRedeemedTotal;
      if (c.customDiscountMAD > 0) {
        activeDiscountClients += 1;
        activeDiscountMAD += c.customDiscountMAD;
      }
    });

    return {
      totalActivePoints,
      totalEarnedPoints,
      totalRedeemedPoints,
      activeDiscountClients,
      activeDiscountMAD,
    };
  }, [allClients]);

  const filteredClients = useMemo(() => {
    const minTierCost = effectiveTiers[0]?.pointsCost ?? 50;
    return allClients.filter((c) => {
      if (filterMode === 'redeemable' && c.loyaltyPoints < minTierCost) {
        return false;
      }
      if (filterMode === 'active_discount' && c.customDiscountMAD <= 0) {
        return false;
      }
      if (filterMode === 'vip' && !c.isVip) {
        return false;
      }
      if (!search.trim()) return true;
      return matchesClientSearch(search, {
        names: [c.clientName, ...c.nameAliases],
        phones: [c.phoneDisplay, c.normalizedPhone],
      });
    });
  }, [allClients, effectiveTiers, filterMode, search]);

  const handleAwardBonusPoints = async (
    c: (typeof allClients)[number],
    delta: number
  ) => {
    setBusyKey(`${c.id}-pts`);
    try {
      await adjustClientLoyaltyPoints({
        phone: c.phoneDisplay,
        clientName: c.clientName,
        pointsDelta: delta,
        verifiedVisits: c.verifiedVisits,
        crmMap,
      });
      sendDualAlert(
        pickLang(lang, {
          ar: `تم تحديث نقاط ${c.clientName} ✓`,
          fr: `Points de ${c.clientName} mis à jour ✓`,
          amz: `ⵜⵜⵓⵙⵎⴰⵢⵏⵓⵏⵜ ⵜⵏⵇⵇⵉⴹⵉⵏ ⵏ ${c.clientName} ✓`,
          en: `Updated points for ${c.clientName} ✓`,
          es: `Puntos de ${c.clientName} actualizados ✓`,
          zh: `已更新 ${c.clientName} 的积分 ✓`,
          pt: `Pontos de ${c.clientName} atualizados ✓`,
          de: `Punkte für ${c.clientName} aktualisiert ✓`,
          hi: `${c.clientName} के अंक अपडेट किए गए ✓`,
        }),
        {
          body:
            delta >= 0
              ? pickLang(lang, {
                  ar: `تمت إضافة +${delta} نقطة ولاء بنجاح.`,
                  fr: `+${delta} points de fidélité ajoutés avec succès.`,
                  amz: `ⵜⵜⵓⵔⵏⴰⵏⵜ +${delta} ⵜⵏⵇⵇⵉⴹⵉⵏ ⵏ ⵜⵏⵎⵎⵉⵔⵜ.`,
                  en: `+${delta} loyalty points added successfully.`,
                  es: `+${delta} puntos de fidelidad añadidos con éxito.`,
                  zh: `已成功添加 +${delta} 忠诚积分。`,
                  pt: `+${delta} pontos de fidelidade adicionados com sucesso.`,
                  de: `+${delta} Treuepunkte erfolgreich hinzugefügt.`,
                  hi: `+${delta} लॉयल्टी अंक सफलतापूर्वक जोड़े गए।`,
                })
              : pickLang(lang, {
                  ar: `تم تعديل الرصيد (${delta} نقطة).`,
                  fr: `Solde ajusté (${delta} pts).`,
                  amz: `ⵉⵜⵜⵓⵙⵏⴼⵍ ⵓⵎⴹⴰⵏ (${delta} pts).`,
                  en: `Balance adjusted (${delta} pts).`,
                  es: `Saldo ajustado (${delta} pts).`,
                  zh: `积分余额已调整（${delta} 分）。`,
                  pt: `Saldo ajustado (${delta} pts).`,
                  de: `Kontostand angepasst (${delta} Pkt.).`,
                  hi: `बैलेंस समायोजित किया गया (${delta} अंक)।`,
                }),
          type: 'success',
          skipSound: true,
        }
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleOpenCustomPointsAdjust = (c: (typeof allClients)[number]) => {
    if (adjustTargetClientId === c.id) {
      setAdjustTargetClientId(null);
      return;
    }
    setAdjustPointsInput('5');
    setAdjustTargetClientId(c.id);
  };

  const handleSubmitCustomPointsAdjust = async (c: (typeof allClients)[number]) => {
    const delta = Number(adjustPointsInput);
    if (!Number.isFinite(delta) || delta === 0) return;
    await handleAwardBonusPoints(c, delta);
    setAdjustTargetClientId(null);
  };

  const handleRedeemTier = async (
    c: (typeof allClients)[number],
    tier: (typeof LOYALTY_POINT_TIERS)[number]
  ) => {
    if (c.loyaltyPoints < tier.pointsCost) return;
    setBusyKey(`${c.id}-${tier.id}`);
    try {
      const tierLabel = pickLang(lang, tier.label);
      await redeemLoyaltyPointsForDiscount({
        phone: c.phoneDisplay,
        clientName: c.clientName,
        pointsCost: tier.pointsCost,
        discountMAD: tier.discountMAD,
        rewardKind: tier.rewardKind,
        verifiedVisits: c.verifiedVisits,
        label: pickLang(lang, {
          ar: `🎟️ استبدال ${tier.pointsCost} نقطة ← ${tierLabel}`,
          fr: `🎟️ Échange ${tier.pointsCost} pts ← ${tierLabel}`,
          amz: `🎟️ ⴰⵙⵏⴼⵍ ${tier.pointsCost} pts ← ${tierLabel}`,
          en: `🎟️ Redeemed ${tier.pointsCost} pts ← ${tierLabel}`,
          es: `🎟️ Canje ${tier.pointsCost} pts ← ${tierLabel}`,
          zh: `🎟️ 兑换 ${tier.pointsCost} 积分 ← ${tierLabel}`,
          pt: `🎟️ Resgate ${tier.pointsCost} pts ← ${tierLabel}`,
          de: `🎟️ Eingelöst ${tier.pointsCost} Pkt. ← ${tierLabel}`,
          hi: `🎟️ ${tier.pointsCost} अंक रिडीम ← ${tierLabel}`,
        }),
        crmMap,
      });
      sendDualAlert(
        pickLang(lang, {
          ar:
            tier.discountMAD > 0
              ? 'تم استبدال نقاط الولاء بخصم فوري 🎁'
              : 'تم استبدال نقاط الولاء بمكافأة مجانية 🎁',
          fr:
            tier.discountMAD > 0
              ? 'Points échangés contre une réduction immédiate 🎁'
              : 'Points échangés contre une prestation offerte 🎁',
          amz: 'ⵜⵜⵓⵙⵏⴼⵍⵏⵜ ⵜⵏⵇⵇⵉⴹⵉⵏ ⵙ ⵜⵙⵎⵖⵓⵔⵜ 🎁',
          en:
            tier.discountMAD > 0
              ? 'Loyalty points redeemed for instant discount 🎁'
              : 'Loyalty points redeemed for free service reward 🎁',
          es:
            tier.discountMAD > 0
              ? 'Puntos canjeados por descuento inmediato 🎁'
              : 'Puntos canjeados por recompensa gratuita 🎁',
          zh:
            tier.discountMAD > 0
              ? '积分已兑换为立减优惠 🎁'
              : '积分已兑换为免费服务奖励 🎁',
          pt:
            tier.discountMAD > 0
              ? 'Pontos trocados por desconto imediato 🎁'
              : 'Pontos trocados por serviço gratuito 🎁',
          de:
            tier.discountMAD > 0
              ? 'Treuepunkte gegen Sofortrabatt eingelöst 🎁'
              : 'Treuepunkte gegen Gratis-Service eingelöst 🎁',
          hi:
            tier.discountMAD > 0
              ? 'तुरंत छूट के लिए लॉयल्टी अंक रिडीम किए गए 🎁'
              : 'मुफ़्त सेवा पुरस्कार के लिए लॉयल्टी अंक रिडीम किए गए 🎁',
        }),
        {
          body:
            tier.discountMAD > 0
              ? pickLang(lang, {
                  ar: `${c.clientName}: \u200E-${tier.pointsCost}\u200E نقطة ← خصم ${tier.discountMAD} MAD جاهز للحجز القادم.`,
                  fr: `${c.clientName} : -${tier.pointsCost} pts ← remise de ${tier.discountMAD} MAD prête pour la prochaine visite.`,
                  amz: `${c.clientName}: -${tier.pointsCost} pts ← ⴰⵙⵏⵇⵙ ${tier.discountMAD} MAD.`,
                  en: `${c.clientName}: -${tier.pointsCost} pts ← ${tier.discountMAD} MAD discount ready for next booking.`,
                  es: `${c.clientName}: -${tier.pointsCost} pts ← descuento de ${tier.discountMAD} MAD listo.`,
                  zh: `${c.clientName}：-${tier.pointsCost} 积分 ← ${tier.discountMAD} MAD 优惠已就绪，可用于下次预约。`,
                  pt: `${c.clientName}: -${tier.pointsCost} pts ← desconto de ${tier.discountMAD} MAD pronto para a próxima marcação.`,
                  de: `${c.clientName}: -${tier.pointsCost} Pkt. ← ${tier.discountMAD} MAD Rabatt für die nächste Buchung bereit.`,
                  hi: `${c.clientName}: -${tier.pointsCost} अंक ← अगली बुकिंग के लिए ${tier.discountMAD} MAD की छूट तैयार है।`,
                })
              : pickLang(lang, {
                  ar: `${c.clientName}: \u200E-${tier.pointsCost}\u200E نقطة ← ${tierLabel} مسجلة في ملف الزبون.`,
                  fr: `${c.clientName} : -${tier.pointsCost} pts ← ${tierLabel} enregistrée sur le profil client.`,
                  amz: `${c.clientName}: -${tier.pointsCost} pts ← ${tierLabel}.`,
                  en: `${c.clientName}: -${tier.pointsCost} pts ← ${tierLabel} recorded on client profile.`,
                  es: `${c.clientName}: -${tier.pointsCost} pts ← ${tierLabel} registrada en el perfil.`,
                  zh: `${c.clientName}：-${tier.pointsCost} 积分 ← ${tierLabel} 已记录到客户档案。`,
                  pt: `${c.clientName}: -${tier.pointsCost} pts ← ${tierLabel} registada no perfil do cliente.`,
                  de: `${c.clientName}: -${tier.pointsCost} Pkt. ← ${tierLabel} im Kundenprofil vermerkt.`,
                  hi: `${c.clientName}: -${tier.pointsCost} अंक ← ग्राहक प्रोफ़ाइल में ${tierLabel} दर्ज किया गया।`,
                }),
          type: 'success',
          skipSound: true,
        }
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetActiveDiscount = async (c: (typeof allClients)[number]) => {
    setBusyKey(`${c.id}-clear-disc`);
    try {
      await grantClientCustomDiscount(
        c.phoneDisplay,
        c.clientName,
        0,
        pickLang(lang, {
          ar: '✓ تم تسوية خصم الولاء من طرف الإدارة',
          fr: '✓ Remise de fidélité soldée par l’administration',
          amz: '✓ ⵉⵜⵜⵓⵙⴼⵔⴰ ⵓⵙⵏⵇⵙ ⵙⴳ ⵜⵎⵙⵙⵓⴳⵓⵔⵜ',
          en: '✓ Loyalty discount settled by management',
          es: '✓ Descuento liquidado por administración',
          zh: '✓ 管理员已结清忠诚折扣',
          pt: '✓ Desconto de fidelidade liquidado pela gerência',
          de: '✓ Treuerabatt von der Verwaltung abgerechnet',
          hi: '✓ प्रबंधन द्वारा लॉयल्टी छूट निपटा दी गई',
        }),
        crmMap
      );
      sendDualAlert(
        pickLang(lang, {
          ar: 'تمت تسوية رصيد الخصم ✓',
          fr: 'Solde de remise réinitialisé ✓',
          amz: 'ⵉⵜⵜⵓⵙⴼⵔⴰ ⵓⵙⵏⵇⵙ ✓',
          en: 'Discount balance cleared ✓',
          es: 'Saldo de descuento liquidado ✓',
          zh: '折扣余额已清零 ✓',
          pt: 'Saldo de desconto limpo ✓',
          de: 'Rabattguthaben gelöscht ✓',
          hi: 'छूट बैलेंस साफ़ किया गया ✓',
        }),
        {
          body: pickLang(lang, {
            ar: `تم تصفير الخصم النشط للزبون ${c.clientName}.`,
            fr: `Remise active réinitialisée pour ${c.clientName}.`,
            amz: `ⵉⵜⵜⵓⵙⴼⵔⴰ ⵓⵙⵏⵇⵙ ⵉ ${c.clientName}.`,
            en: `Active discount cleared for ${c.clientName}.`,
            es: `Descuento activo restablecido para ${c.clientName}.`,
            zh: `已清除 ${c.clientName} 的当前可用折扣。`,
            pt: `Desconto ativo limpo para ${c.clientName}.`,
            de: `Aktiver Rabatt für ${c.clientName} zurückgesetzt.`,
            hi: `${c.clientName} की सक्रिय छूट साफ़ कर दी गई।`,
          }),
          type: 'success',
          skipSound: true,
        }
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} className="space-y-4 text-xs">
      {/* Sub-tab Switcher: Client Balances vs Loyalty Program Config */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setAdminSubTab('balances')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            adminSubTab === 'balances'
              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
              : 'bg-white dark:bg-[#141720] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-amber-400'
          }`}
        >
          <Coins className="w-3.5 h-3.5" />
          <span>
            {pickLang(lang, {
              ar: 'أرصدة الزبناء والمكافآت',
              fr: 'Soldes clients & récompenses',
              en: 'Client Balances & Rewards',
            })}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setAdminSubTab('config')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            adminSubTab === 'config'
              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
              : 'bg-white dark:bg-[#141720] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-amber-400'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>
            {pickLang(lang, {
              ar: 'إعدادات القواعد والتحويل',
              fr: 'Configuration & taux',
              en: 'Rules & Config',
            })}
          </span>
        </button>
      </div>

      {adminSubTab === 'config' ? (
        <LoyaltyConfigAdminPanel />
      ) : (
        <>
      {/* Header & Program Rules */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141720] border border-amber-300 dark:border-amber-500/35 shadow-xs space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>
                {pickLang(lang, {
                  ar: 'نظام نقاط الولاء والمكافآت',
                  fr: 'Programme de Points de Fidélité & Récompenses',
                  amz: 'ⴰⵏⴳⵔⴰⵡ ⵏ ⵜⵏⵇⵇⵉⴹⵉⵏ ⵏ ⵜⵏⵎⵎⵉⵔⵜ',
                  en: 'Loyalty Points & Rewards System',
                  es: 'Sistema de Puntos de Fidelidad y Recompensas',
                  zh: '忠诚积分与奖励系统',
                  pt: 'Sistema de Pontos e Recompensas',
                  de: 'Treuepunkte- & Prämiensystem',
                  hi: 'लॉयल्टी अंक और पुरस्कार प्रणाली',
                })}
              </span>
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-1 flex flex-wrap items-center gap-1.5">
              <span>{pickLang(lang, { ar: 'الكسب:', fr: 'Gain :', en: 'Earn:' })}</span>
              <BidiToken className="font-mono font-bold">{`1 pt / ${loyaltyConfig.madPerPoint} MAD`}</BidiToken>
              <span aria-hidden="true">·</span>
              <BidiToken className="font-mono font-bold">{`${loyaltyConfig.pointsPerMad} pts = 1 MAD`}</BidiToken>
              <span aria-hidden="true">·</span>
              <BidiToken className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                {`50 pts = ${formatMADValue(computePointsCashValueMAD(50, loyaltyConfig))} MAD`}
              </BidiToken>
              <span aria-hidden="true">·</span>
              <span>{pickLang(lang, { ar: 'الحد:', fr: 'Max :', en: 'Max:' })}</span>
              <BidiToken className="font-mono font-bold">{`${loyaltyConfig.maxDiscountPerTicketMAD} MAD`}</BidiToken>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            {effectiveTiers.map((tier) => (
              <span
                key={tier.id}
                className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-zinc-900 border border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 inline-flex items-center gap-1"
              >
                <BidiToken className="font-mono">{`${tier.pointsCost} pts`}</BidiToken>
                <span aria-hidden="true">→</span>
                {tier.discountMAD > 0 ? (
                  <BidiToken className="font-mono">{`-${tier.discountMAD} MAD`}</BidiToken>
                ) : (
                  <span>{pickLang(lang, tier.label)}</span>
                )}
              </span>
            ))}
          </div>
        </div>

        {/* Program KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-xl bg-stone-50 dark:bg-[#191D28] border border-stone-200 dark:border-zinc-800">
            <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
              {pickLang(lang, { ar: 'إجمالي النقاط المتاحة', fr: 'Total points actifs', amz: 'ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵉⵍⵍⴰⵏ', en: 'Total Active Points', es: 'Puntos activos totales', zh: '当前有效总积分', pt: 'Total de pontos ativos', de: 'Aktive Punkte gesamt', hi: 'कुल सक्रिय अंक' })}
            </span>
            <BidiToken className="text-xl font-black text-amber-700 dark:text-amber-400 font-mono block">
              {`${kpis.totalActivePoints.toLocaleString('en-US')} pts`}
            </BidiToken>
            <BidiToken className="block text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
              {`≈ ${formatMADValue(computePointsCashValueMAD(kpis.totalActivePoints, loyaltyConfig))} MAD`}
            </BidiToken>
          </div>

          <div className="p-3 rounded-xl bg-stone-50 dark:bg-[#191D28] border border-stone-200 dark:border-zinc-800">
            <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
              {pickLang(lang, { ar: 'إجمالي النقاط المكتسبة', fr: 'Total points gagnés', amz: 'ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵉⵜⵜⵓⵙⴽⵔⵏ', en: 'Total Earned Points', es: 'Puntos ganados totales', zh: '累计获得积分', pt: 'Total de pontos ganhos', de: 'Verdiente Punkte gesamt', hi: 'कुल अर्जित अंक' })}
            </span>
            <span className="text-xl font-black text-slate-900 dark:text-white font-mono tabular-nums">
              {kpis.totalEarnedPoints.toLocaleString('en-US')} <span className="text-[11px] text-slate-500 dark:text-zinc-400">pts</span>
            </span>
          </div>

          <div className="p-3 rounded-xl bg-stone-50 dark:bg-[#191D28] border border-stone-200 dark:border-zinc-800">
            <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
              {pickLang(lang, { ar: 'النقاط المستبدلة', fr: 'Points échangés', amz: 'ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵉⵜⵜⵓⵙⵏⴼⵍⵏ', en: 'Redeemed Points', es: 'Puntos canjeados', zh: '已兑换积分', pt: 'Pontos resgatados', de: 'Eingelöste Punkte', hi: 'रिडीम किए गए अंक' })}
            </span>
            <span className="text-xl font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
              {kpis.totalRedeemedPoints.toLocaleString('en-US')} <span className="text-[11px]">pts</span>
            </span>
          </div>

          <div className="p-3 rounded-xl bg-stone-50 dark:bg-[#191D28] border border-stone-200 dark:border-zinc-800">
            <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
              {pickLang(lang, { ar: 'خصومات نشطة غير مستخدمة', fr: 'Remises actives non utilisées', amz: 'ⵉⵙⵏⵇⵙⵏ ⵉⵔⵎⵉⴷⵏ', en: 'Unused Active Discounts', es: 'Descuentos activos sin usar', zh: '未使用有效折扣', pt: 'Descontos ativos por usar', de: 'Ungenutzte aktive Rabatte', hi: 'अप्रयुक्त सक्रिय छूट' })}
            </span>
            <span className="text-xl font-black text-cyan-700 dark:text-cyan-300 font-mono tabular-nums">
              {kpis.activeDiscountMAD.toLocaleString('en-US')} <span className="text-[11px]">MAD</span>
            </span>
            <span className="text-[10px] text-slate-500 dark:text-zinc-500 block">
              {pickLang(lang, {
                ar: `لدى ${kpis.activeDiscountClients} زبناء`,
                fr: `Chez ${kpis.activeDiscountClients} clients`,
                amz: `ⵖⵓⵔ ${kpis.activeDiscountClients} ⵉⵎⵙⴰⵖⵏ`,
                en: `Across ${kpis.activeDiscountClients} clients`,
                es: `En ${kpis.activeDiscountClients} clientes`,
                zh: `共 ${kpis.activeDiscountClients} 位客户`,
                pt: `Em ${kpis.activeDiscountClients} clientes`,
                de: `Bei ${kpis.activeDiscountClients} Kunden`,
                hi: `${kpis.activeDiscountClients} ग्राहकों के पास`,
              })}
            </span>
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-2.5">
        <ClearableSearchInput
          value={search}
          onChange={setSearch}
          placeholder={pickLang(lang, {
            ar: 'بحث باسم الزبون أو رقم الهاتف (06 / +212)...',
            fr: 'Rechercher par nom ou téléphone...',
            amz: 'ⴰⵔⵣⵣⵓ ⵙ ⵢⵉⵙⵎ ⵏⵖ ⵓⵟⵟⵓⵏ...',
            en: 'Search by client name or phone...',
            es: 'Buscar por nombre o teléfono...',
            zh: '按客户姓名或手机号搜索...',
            pt: 'Pesquisar por nome ou telefone...',
            de: 'Nach Kundenname oder Telefon suchen...',
            hi: 'ग्राहक के नाम या फ़ोन से खोजें...',
          })}
          className="w-full sm:w-80"
          inputClassName="w-full bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-xl ps-9 pe-9 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
        />

        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
          {[
            { id: 'all', label: pickLang(lang, { ar: `الكل (${allClients.length})`, fr: `Tous (${allClients.length})`, amz: `ⴰⴽⴽʷ (${allClients.length})`, en: `All (${allClients.length})`, es: `Todos (${allClients.length})`, zh: `全部 (${allClients.length})`, pt: `Todos (${allClients.length})`, de: `Alle (${allClients.length})`, hi: `सभी (${allClients.length})` }) },
            { id: 'redeemable', label: pickLang(lang, { ar: `قابل للاستبدال (${effectiveTiers[0]?.pointsCost ?? 50}+ pts)`, fr: `Échangeable (${effectiveTiers[0]?.pointsCost ?? 50}+ pts)`, amz: `ⵉⵜⵜⵓⵙⵏⴼⴰⵍ (${effectiveTiers[0]?.pointsCost ?? 50}+ pts)`, en: `Redeemable (${effectiveTiers[0]?.pointsCost ?? 50}+ pts)`, es: `Canjeable (${effectiveTiers[0]?.pointsCost ?? 50}+ pts)`, zh: `可兑换 (${effectiveTiers[0]?.pointsCost ?? 50}+ pts)`, pt: `Resgatável (${effectiveTiers[0]?.pointsCost ?? 50}+ pts)`, de: `Einlösbar (${effectiveTiers[0]?.pointsCost ?? 50}+ pts)`, hi: `रिडीम योग्य (${effectiveTiers[0]?.pointsCost ?? 50}+ pts)` }) },
            { id: 'active_discount', label: pickLang(lang, { ar: 'خصم نشط', fr: 'Remise active', amz: 'ⴰⵙⵏⵇⵙ ⵉⵔⵎⵉⴷⵏ', en: 'Active Discount', es: 'Descuento activo', zh: '有效折扣', pt: 'Desconto ativo', de: 'Aktiver Rabatt', hi: 'सक्रिय छूट' }) },
            { id: 'vip', label: 'VIP' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id as typeof filterMode)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                filterMode === tab.id
                  ? 'bg-amber-500 text-black'
                  : 'bg-stone-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-stone-200 dark:hover:bg-zinc-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Client Loyalty Points Cards */}
      {filteredClients.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 space-y-2">
          <p>
            {pickLang(lang, {
              ar: 'لا توجد حسابات زبناء مطابقة للبحث في برنامج النقاط.',
              fr: 'Aucun profil client correspondant dans le programme de points.',
              amz: 'ⵓⵔ ⵉⵍⵍⵉ ⵓⵎⵙⴰⵖ ⵉⵎⵙⴰⵙⴰⵏ ⴳ ⵓⵏⴳⵔⴰⵡ ⵏ ⵜⵏⵇⵇⵉⴹⵉⵏ.',
              en: 'No matching client accounts found in the points program.',
              es: 'No hay cuentas de clientes que coincidan en el programa de puntos.',
              zh: '积分计划中未找到匹配的客户账户。',
              pt: 'Nenhuma conta de cliente correspondente encontrada no programa de pontos.',
              de: 'Keine passenden Kundenkonten im Punkteprogramm gefunden.',
              hi: 'अंक कार्यक्रम में कोई मेल खाता ग्राहक खाता नहीं मिला।',
            })}
          </p>
          {search.trim() && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="px-3 py-1 rounded-lg bg-stone-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
            >
              {pickLang(lang, { ar: 'عرض الكل', fr: 'Tout afficher', amz: 'ⵙⴼⵙⵔ ⴰⴽⴽⵯ', en: 'Show All', es: 'Ver todo', zh: '显示全部', pt: 'Mostrar tudo', de: 'Alle anzeigen', hi: 'सभी दिखाएं' })}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredClients.map((c) => {
            const maxTier = effectiveTiers[effectiveTiers.length - 1];
            const nextTier =
              effectiveTiers.find((t) => c.loyaltyPoints < t.pointsCost) || maxTier;
            const progressPct = Math.min(
              100,
              Math.round((c.loyaltyPoints / Math.max(1, nextTier.pointsCost)) * 100)
            );
            const cashValueMAD = computePointsCashValueMAD(c.loyaltyPoints, loyaltyConfig);
            const isBusy = busyKey?.startsWith(c.id);
            const nextTierLabel = pickLang(lang, nextTier.label);

            return (
              <div
                key={c.id}
                className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 hover:border-amber-400 dark:hover:border-amber-500/35 shadow-2xs transition-colors space-y-3"
              >
                {/* Header Row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-slate-900 dark:text-white text-sm truncate">
                        {c.clientName}
                      </span>
                      {c.isVip && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-400/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                          <Crown className="w-2.5 h-2.5" />
                          <span>VIP</span>
                        </span>
                      )}
                    </div>
                    <span dir="ltr" className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 block mt-0.5">
                      {c.phoneDisplay} · {c.verifiedVisits}{' '}
                      {pickLang(lang, { ar: 'زيارة مؤكدة', fr: 'visites confirmées', amz: 'ⵜⵉⵔⵣⴰ', en: 'verified visits', es: 'visitas confirmadas', zh: '次已确认到店', pt: 'visitas confirmadas', de: 'bestätigte Besuche', hi: 'सत्यापित विज़िट' })}
                    </span>
                  </div>

                  <div className="text-end flex-shrink-0">
                    <BidiToken className="text-xl font-black text-amber-700 dark:text-amber-400 font-mono leading-none block">
                      {`${c.loyaltyPoints} pts`}
                    </BidiToken>
                    <BidiToken className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 block">
                      {`= ${formatMADValue(cashValueMAD)} MAD`}
                    </BidiToken>
                    <div className="text-[10px] text-slate-500 dark:text-zinc-500 flex flex-wrap items-center justify-end gap-1 mt-0.5">
                      <BidiToken className="font-mono">{`+${c.pointsEarnedTotal}`}</BidiToken>
                      <span>{pickLang(lang, { ar: 'مكتسبة', fr: 'gagnés', amz: 'ⵉⵜⵜⵓⵙⴽⵔⵏ', en: 'earned', es: 'ganados', zh: '已获', pt: 'ganhos', de: 'verdient', hi: 'अर्जित' })}</span>
                      <span aria-hidden="true">·</span>
                      <BidiToken className="font-mono">{`-${c.pointsRedeemedTotal}`}</BidiToken>
                      <span>{pickLang(lang, { ar: 'مستبدلة', fr: 'échangés', amz: 'ⵉⵜⵜⵓⵙⵏⴼⵍⵏ', en: 'redeemed', es: 'canjeados', zh: '已兑', pt: 'resgatados', de: 'eingelöst', hi: 'रिडीम' })}</span>
                    </div>
                  </div>
                </div>

                {/* Progress Bar toward Next Reward */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-zinc-400 font-mono tabular-nums">
                    <span>
                      {c.loyaltyPoints >= maxTier.pointsCost
                        ? pickLang(lang, {
                            ar: `مؤهل لأعلى مكافأة: ${maxTier.discountMAD > 0 ? `\u200E-${maxTier.discountMAD} MAD\u200E` : pickLang(lang, maxTier.label)}`,
                            fr: `Éligible à la récompense maximale : ${maxTier.discountMAD > 0 ? `-${maxTier.discountMAD} MAD` : pickLang(lang, maxTier.label)}`,
                            amz: `ⵉⵣⵎⵔ ⵉ ⵜⵏⵎⵎⵉⵔⵜ ⵜⴰⵎⵇⵔⴰⵏⵜ: ${maxTier.discountMAD > 0 ? `-${maxTier.discountMAD} MAD` : pickLang(lang, maxTier.label)}`,
                            en: `Eligible for max reward: ${maxTier.discountMAD > 0 ? `-${maxTier.discountMAD} MAD` : pickLang(lang, maxTier.label)}`,
                            es: `Elegible para recompensa máxima: ${maxTier.discountMAD > 0 ? `-${maxTier.discountMAD} MAD` : pickLang(lang, maxTier.label)}`,
                            zh: `已达到最高奖励资格：${maxTier.discountMAD > 0 ? `-${maxTier.discountMAD} MAD` : pickLang(lang, maxTier.label)}`,
                            pt: `Elegível para recompensa máxima: ${maxTier.discountMAD > 0 ? `-${maxTier.discountMAD} MAD` : pickLang(lang, maxTier.label)}`,
                            de: `Berechtigt für höchste Prämie: ${maxTier.discountMAD > 0 ? `-${maxTier.discountMAD} MAD` : pickLang(lang, maxTier.label)}`,
                            hi: `अधिकतम पुरस्कार के लिए योग्य: ${maxTier.discountMAD > 0 ? `-${maxTier.discountMAD} MAD` : pickLang(lang, maxTier.label)}`,
                          })
                        : pickLang(lang, {
                            ar: `الهدف القادم: ${nextTierLabel} (${nextTier.pointsCost} pts)`,
                            fr: `Prochain palier : ${nextTierLabel} (${nextTier.pointsCost} pts)`,
                            amz: `ⴰⵙⵡⵉⵔ ⴷ-ⵉⴷⴷⴰⵏ: ${nextTierLabel} (${nextTier.pointsCost} pts)`,
                            en: `Next goal: ${nextTierLabel} (${nextTier.pointsCost} pts)`,
                            es: `Próxima meta: ${nextTierLabel} (${nextTier.pointsCost} pts)`,
                            zh: `下一目标：${nextTierLabel}（${nextTier.pointsCost} 积分）`,
                            pt: `Próximo objetivo: ${nextTierLabel} (${nextTier.pointsCost} pts)`,
                            de: `Nächstes Ziel: ${nextTierLabel} (${nextTier.pointsCost} Pkt.)`,
                            hi: `अगला लक्ष्य: ${nextTierLabel} (${nextTier.pointsCost} pts)`,
                          })}
                    </span>
                    <span className="text-amber-700 dark:text-amber-300 font-bold">
                      {c.loyaltyPoints} / {nextTier.pointsCost}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-stone-200 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                {/* Reward Choice Status Badge & One-Click Staff Actions */}
                {(() => {
                  const thresholdReached =
                    c.loyaltyPoints >= (effectiveTiers[0]?.pointsCost ?? 50) ||
                    c.verifiedVisits >= loyaltyConfig.visitMilestoneStep;
                  const decision = parseClientRewardDecision(c.rewardNote, {
                    customDiscountMAD: c.customDiscountMAD,
                    thresholdReached,
                  });
                  if (!thresholdReached && decision.status === 'none') return null;

                  const eligibleTier =
                    [...effectiveTiers].reverse().find((t) => c.loyaltyPoints >= t.pointsCost) ||
                    effectiveTiers[0];

                  const handleStaffChoice = async (choice: 'redeem' | 'keep') => {
                    setBusyKey(`${c.id}-choice-${choice}`);
                    try {
                      await recordClientRewardChoice({
                        phone: c.phoneDisplay || c.normalizedPhone,
                        clientName: c.clientName,
                        choice,
                        rewardKind: eligibleTier.rewardKind,
                        pointsCost: eligibleTier.pointsCost,
                        discountMAD: c.loyaltyPoints >= eligibleTier.pointsCost ? eligibleTier.discountMAD : 0,
                        tierLabel: pickLang(lang, eligibleTier.label),
                        verifiedVisits: c.verifiedVisits,
                        crmMap,
                      });
                      sendDualAlert(
                        choice === 'redeem'
                          ? `تم تسجيل الاستفادة من الهدية لـ ${c.clientName} ✓`
                          : `تم تسجيل الاحتفاظ بالنقط لـ ${c.clientName} ✓`,
                        { type: 'success', skipSound: true }
                      );
                    } catch {
                      sendDualAlert('تعذر حفظ قرار المكافأة حالياً.', { type: 'warning', skipSound: true });
                    } finally {
                      setBusyKey(null);
                    }
                  };

                  return (
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900/90 border border-amber-200/80 dark:border-amber-500/30 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                        <span className="font-bold text-slate-700 dark:text-zinc-300">
                          {pickLang(lang, {
                            ar: 'حالة اختيار المكافأة:',
                            fr: 'Statut du choix :',
                            en: 'Reward Choice Status:',
                            es: 'Estado de elección:',
                            amz: 'ⴰⴷⴷⴰⴷ ⵏ ⵜⵙⵎⵖⵓⵔⵜ:',
                            zh: '奖励选择状态：',
                            pt: 'Estado da escolha:',
                            de: 'Prämienstatus:',
                            hi: 'रिवॉर्ड स्थिति:',
                          })}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold border ${
                            decision.status === 'redeemed'
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
                              : decision.status === 'deferred'
                              ? 'bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-500/40'
                              : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                          }`}
                        >
                          {decision.label}
                          {decision.date ? ` · ${formatDateDMY(decision.date)}` : ''}
                        </span>
                      </div>

                      {thresholdReached && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() => void handleStaffChoice('redeem')}
                            className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Gift className="w-3 h-3 shrink-0" />
                            <span>الاستفادة من الهدية</span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() => void handleStaffChoice('keep')}
                            className="py-1.5 px-2 rounded-lg bg-white dark:bg-zinc-950 hover:bg-amber-50 dark:hover:bg-zinc-800 border border-amber-400 dark:border-amber-500/40 text-amber-900 dark:text-amber-300 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <BookmarkCheck className="w-3 h-3 shrink-0" />
                            <span>الاحتفاظ بالنقط</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Active Discount Credit Banner */}
                {c.customDiscountMAD > 0 && (
                  <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-emerald-800 dark:text-emerald-300 font-bold flex items-center gap-1.5">
                      <Ticket className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                      <span>
                        {pickLang(lang, {
                          ar: `خصم جاهز للحجز القادم: \u200E-${c.customDiscountMAD} MAD\u200E`,
                          fr: `Remise prête pour le prochain RDV : -${c.customDiscountMAD} MAD`,
                          amz: `ⴰⵙⵏⵇⵙ ⵉ ⵓⵎⵓⵄⵉⴷ ⴷ-ⵉⴷⴷⴰⵏ: -${c.customDiscountMAD} MAD`,
                          en: `Discount ready for next booking: -${c.customDiscountMAD} MAD`,
                          es: `Descuento listo para próxima cita: -${c.customDiscountMAD} MAD`,
                          zh: `下次预约可用折扣：-${c.customDiscountMAD} MAD`,
                          pt: `Desconto pronto para próxima marcação: -${c.customDiscountMAD} MAD`,
                          de: `Rabatt für nächsten Termin bereit: -${c.customDiscountMAD} MAD`,
                          hi: `अगली बुकिंग के लिए छूट तैयार: -${c.customDiscountMAD} MAD`,
                        })}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={Boolean(isBusy)}
                      onClick={() => handleResetActiveDiscount(c)}
                      className="px-2 py-0.5 rounded-lg bg-white hover:bg-stone-100 dark:bg-black/50 dark:hover:bg-black border border-emerald-300 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {pickLang(lang, { ar: 'تصفير', fr: 'Réinitialiser', amz: 'ⵙⴼⵔ', en: 'Clear', es: 'Limpiar', zh: '清零', pt: 'Limpar', de: 'Löschen', hi: 'साफ़ करें' })}
                    </button>
                  </div>
                )}

                {/* Redeem Tiers Row */}
                <div className="space-y-1.5">
                  <div className="text-[10px] text-slate-600 dark:text-zinc-400 font-bold flex items-center gap-1">
                    <Gift className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                    <span>
                      {pickLang(lang, {
                        ar: 'استبدال النقاط بخصم فوري للزبون:',
                        fr: 'Échanger des points contre une remise immédiate :',
                        amz: 'ⵙⵏⴼⵍ ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵙ ⵓⵙⵏⵇⵙ:',
                        en: 'Redeem points for instant client discount:',
                        es: 'Canjear puntos por descuento inmediato:',
                        zh: '为客户兑换积分立减优惠：',
                        pt: 'Trocar pontos por desconto imediato:',
                        de: 'Punkte gegen Sofortrabatt einlösen:',
                        hi: 'ग्राहक के लिए तुरंत छूट हेतु अंक रिडीम करें:',
                      })}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {effectiveTiers.map((tier) => {
                      const canRedeem = c.loyaltyPoints >= tier.pointsCost;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          disabled={!canRedeem || Boolean(isBusy)}
                          onClick={() => handleRedeemTier(c, tier)}
                          className={`py-1.5 px-2 rounded-xl border text-[10px] font-bold text-center transition-all ${
                            canRedeem
                              ? 'bg-amber-50 hover:bg-amber-500 hover:text-black dark:bg-amber-500/15 dark:hover:bg-amber-500 dark:hover:text-black border-amber-300 dark:border-amber-500/45 text-amber-900 dark:text-amber-200 cursor-pointer'
                              : 'bg-stone-100 dark:bg-zinc-950 border-stone-200 dark:border-zinc-800 text-slate-400 dark:text-zinc-600 cursor-not-allowed'
                          }`}
                        >
                          <div dir="ltr" className="font-mono font-black tabular-nums">{tier.pointsCost} pts</div>
                          <div dir={tier.discountMAD > 0 ? 'ltr' : undefined} className="truncate">
                            {tier.discountMAD > 0 ? `-${tier.discountMAD} MAD` : pickLang(lang, tier.label)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Admin Points Controls */}
                <div className="pt-2 border-t border-stone-200 dark:border-zinc-800/80 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(isBusy)}
                        onClick={() => handleAwardBonusPoints(c, DEFAULT_FALLBACK_POINTS_PER_VISIT)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-600/20 dark:hover:bg-emerald-600/35 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3 h-3" />
                        <span>
                          +{DEFAULT_FALLBACK_POINTS_PER_VISIT}{' '}
                          {pickLang(lang, { ar: 'نقاط', fr: 'pts', amz: 'pts', en: 'pts', es: 'pts', zh: '分', pt: 'pts', de: 'Pkt.', hi: 'अंक' })}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(isBusy)}
                        onClick={() => handleOpenCustomPointsAdjust(c)}
                        className="px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                        <span>
                          {pickLang(lang, { ar: 'تعديل النقاط', fr: 'Ajuster points', amz: 'ⵙⵏⴼⵍ ⵜⵉⵏⵇⵇⵉⴹⵉⵏ', en: 'Adjust Points', es: 'Ajustar puntos', zh: '调整积分', pt: 'Ajustar pontos', de: 'Punkte anpassen', hi: 'अंक समायोजित करें' })}
                        </span>
                      </button>
                    </div>

                    {onOpenClientTracking && (
                      <button
                        type="button"
                        onClick={() => onOpenClientTracking(c.phoneDisplay || c.normalizedPhone || c.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-amber-300 dark:border-zinc-700 text-amber-800 dark:text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>
                          {pickLang(lang, { ar: 'ملف الزبون', fr: 'Profil client', amz: 'ⴰⴼⴰⵢⵍⵓ', en: 'Client Profile', es: 'Perfil cliente', zh: '客户档案', pt: 'Perfil do cliente', de: 'Kundenprofil', hi: 'ग्राहक प्रोफ़ाइल' })}
                        </span>
                      </button>
                    )}
                  </div>

                  {adjustTargetClientId === c.id && (
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center gap-1.5">
                      <input
                        type="number"
                        value={adjustPointsInput}
                        onChange={(e) => setAdjustPointsInput(e.target.value)}
                        dir="ltr"
                        aria-label="Points delta"
                        className="w-20 px-2 py-1 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 text-slate-900 dark:text-white font-mono text-xs"
                      />
                      <button
                        type="button"
                        disabled={Boolean(isBusy) || !Number(adjustPointsInput)}
                        onClick={() => void handleSubmitCustomPointsAdjust(c)}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-[11px] cursor-pointer disabled:opacity-50"
                      >
                        {pickLang(lang, { ar: 'حفظ', fr: 'Valider', amz: 'ⵃⴹⵓ', en: 'Apply', es: 'Aplicar', zh: '应用', pt: 'Aplicar', de: 'Anwenden', hi: 'लागू करें' })}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdjustTargetClientId(null)}
                        className="px-2 py-1 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white text-[11px] cursor-pointer"
                      >
                        {pickLang(lang, { ar: 'إلغاء', fr: 'Annuler', amz: 'ⵙⵔⵓⵙ', en: 'Cancel', es: 'Cancelar', zh: '取消', pt: 'Cancelar', de: 'Abbrechen', hi: 'रद्द करें' })}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer note */}
      <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 text-[11px] text-slate-600 dark:text-zinc-400 flex items-center gap-2">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
        <span>
          {pickLang(lang, {
            ar: 'تُطبق الخصومات المستبدلة تلقائياً على إجمالي الطلب عند إدخال رقم هاتف الزبون في خطوة التأكيد بنموذج الحجز.',
            fr: 'Les remises échangées s’appliquent automatiquement au total dès que le client saisit son numéro lors de la confirmation.',
            amz: 'ⵉⵙⵏⵇⵙⵏ ⵜⵜⵓⵙⵏⴼⴰⵍⵏⵉⵏ ⵜⵜⵓⵙⴽⴰⵔⵏ ⵙ ⵜⵓⵔⵎⵉⵜ ⴳ ⵜⵉⴳⵉⵔⴰ ⵏ ⵓⵎⵓⵄⵉⴷ.',
            en: 'Redeemed discounts apply automatically to the total when the client enters their phone number at confirmation.',
            es: 'Los descuentos canjeados se aplican automáticamente al total al confirmar la reserva.',
            zh: '已兑换的折扣将在顾客确认预约输入手机号时自动应用到总价中。',
            pt: 'Os descontos resgatados aplicam-se automaticamente ao total quando o cliente insere o número na confirmação.',
            de: 'Eingelöste Rabatte werden automatisch auf den Gesamtbetrag angewendet, sobald der Kunde bei der Bestätigung seine Nummer eingibt.',
            hi: 'बुकिंग की पुष्टि के समय फ़ोन नंबर दर्ज करते ही रिडीम की गई छूट कुल राशि पर स्वतः लागू हो जाती है।',
          })}
        </span>
      </div>
        </>
      )}
    </div>
  );
};
