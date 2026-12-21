import QRCode from 'qrcode';
import { AppointmentBooking, Language } from '../types';
import { SALON_INFO, TEAM_MEMBERS } from '../data/barbershopData';
import { getBarberIdentityTokens } from './barberIdentity';
import { buildBookingCheckInQrPayload } from './clientQr';
import { pickLang } from './i18n';
import { formatServerTimestampCasablanca } from './trustedTime';
import { formatDateDMY, formatTimeHM } from './dateFormat';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}...`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}...`;
}

/**
 * Generates a crisp PNG image of the digital appointment ticket via HTML5 <canvas>
 * and triggers a direct download named `Salon_Boumlik_Ticket.png`.
 */
export async function downloadTicketAsPng(
  booking: AppointmentBooking,
  existingQrDataUrl?: string,
  langOverride?: Language
): Promise<void> {
  const lang = langOverride || booking.clientLanguage || 'ar';
  const barberObj = TEAM_MEMBERS.find((b) => b.id === booking.barberId);
  const accentColor =
    booking.barberColor ||
    barberObj?.themeColor ||
    getBarberIdentityTokens(booking.barberId, booking.barberName).accentHex;

  const qrPayload = buildBookingCheckInQrPayload(booking);
  const qrDataUrl =
    existingQrDataUrl ||
    (await QRCode.toDataURL(qrPayload, {
      width: 260,
      margin: 1,
      color: { dark: '#000000', light: '#FFFFFF' },
    }));

  const [officialLogoImg, poleImg, qrImg] = await Promise.all([
    loadImage(SALON_INFO.media.logoClean),
    loadImage(SALON_INFO.media.logoPole),
    loadImage(qrDataUrl),
  ]);
  const logoImg = officialLogoImg || poleImg;

  const srvItems = booking.cartItemsSummary || [];
  // Only show archived queue-avoidance row for legacy tickets whose notes explicitly recorded it
  const hasQueueAvoidance = /تفادي الانتظار|Coupe-File|Queue Avoidance/i.test(
    booking.notes || ''
  );

  const itemsOrigSum = srvItems.reduce(
    (sum, item) => sum + (item.originalPrice ?? item.finalPrice ?? 0),
    0
  );
  const itemsSum = srvItems.reduce((sum, item) => sum + (item.finalPrice || 0), 0);
  const queueFee = hasQueueAvoidance ? 10 : 0;
  const bundleSavings =
    srvItems.length > 0
      ? Math.max(0, (booking.originalTotalMAD ?? itemsOrigSum + queueFee) - queueFee - itemsSum)
      : 0;
  const impliedLoyaltyDiscount =
    srvItems.length > 0
      ? Math.max(0, itemsSum + queueFee - (booking.finalTotalMAD ?? 0))
      : 0;
  const fallbackSavings =
    srvItems.length === 0 ? Math.max(0, booking.totalSavingsMAD ?? 0) : 0;

  interface TicketLineRow {
    label: string;
    amount: string;
    labelColor: string;
    amountColor: string;
  }

  const displayRows: TicketLineRow[] = [];

  if (srvItems.length === 0) {
    displayRows.push({
      label: pickLang(lang, {
        ar: '• حلاقة وعناية — صالون بومليك',
        fr: '• Coiffure & Soins Salon Boumlik',
        amz: '• ⵜⴰⴽⵔⴹⴰ ⴷ ⵓⴼⵓⵍⴽⵉ — ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ',
        en: '• Grooming & Care — Salon Boumlik',
        es: '• Corte y cuidado — Salon Boumlik',
        zh: '• 理发与护理 — Salon Boumlik',
        pt: '• Corte & Cuidados — Salon Boumlik',
        de: '• Haarschnitt & Pflege — Salon Boumlik',
        hi: '• ग्रूमिंग व देखभाल — Salon Boumlik',
      }),
      amount: `${Math.max(0, (booking.finalTotalMAD ?? 0) - queueFee)} MAD`,
      labelColor: '#E4E4E7',
      amountColor: '#FBBF24',
    });
  } else {
    srvItems.forEach((item) => {
      displayRows.push({
        label: `• ${item.name}`,
        amount: `${item.finalPrice} MAD`,
        labelColor: '#F4F4F5',
        amountColor: '#FBBF24',
      });
    });
  }

  if (hasQueueAvoidance) {
    displayRows.push({
      label: pickLang(lang, {
        ar: '⚡ خدمة تفادي الانتظار',
        fr: '⚡ Service Coupe-File',
        amz: '⚡ ⵜⴰⵏⴰⴼⵓⵜ ⵏ ⵓⵣⵔⴰⵢ',
        en: '⚡ Queue Avoidance Service',
        es: '⚡ Servicio Sin Espera',
        zh: '⚡ 免排队优先服务',
        pt: '⚡ Serviço Sem Espera',
        de: '⚡ Ohne-Warten-Service',
        hi: '⚡ बिना प्रतीक्षा प्राथमिकता सेवा',
      }),
      amount: '\u200E+10 MAD',
      labelColor: '#FCD34D',
      amountColor: '#FBBF24',
    });
  }

  if (bundleSavings > 0) {
    displayRows.push({
      label: pickLang(lang, {
        ar: '🎁 تخفيض الباقة المطبقة',
        fr: '🎁 Remise pack appliquée',
        amz: '🎁 ⴰⵙⵙⵏⵇⵙ ⵏ ⵓⵙⵎⵓⵏ',
        en: '🎁 Bundle Discount Applied',
        es: '🎁 Descuento de paquete',
        zh: '🎁 已享套餐组合优惠',
        pt: '🎁 Desconto do pacote aplicado',
        de: '🎁 Paket-Rabatt angewendet',
        hi: '🎁 कॉम्बो पैक छूट लागू',
      }),
      amount: `\u200E-${bundleSavings} MAD`,
      labelColor: '#6EE7B7',
      amountColor: '#34D399',
    });
  }

  if (impliedLoyaltyDiscount > 0) {
    displayRows.push({
      label:
        booking.loyaltyRewardApplied ||
        pickLang(lang, {
          ar: '🎁 تخفيض الولاء / VIP',
          fr: '🎁 Remise Fidélité / VIP',
          amz: '🎁 ⴰⵙⵙⵏⵇⵙ ⵏ ⵜⵖⵓⵏⵉ / VIP',
          en: '🎁 Loyalty / VIP Discount',
          es: '🎁 Descuento Fidelidad / VIP',
          zh: '🎁 会员 / VIP 专享折扣',
          pt: '🎁 Desconto Fidelidade / VIP',
          de: '🎁 Treue- / VIP-Rabatt',
          hi: '🎁 लॉयल्टी / VIP छूट',
        }),
      amount: `\u200E-${impliedLoyaltyDiscount} MAD`,
      labelColor: '#6EE7B7',
      amountColor: '#34D399',
    });
  } else if (fallbackSavings > 0) {
    displayRows.push({
      label: pickLang(lang, {
        ar: '🎁 إجمالي التوفير المطبق',
        fr: '🎁 Économie totale appliquée',
        amz: '🎁 ⵜⵉⵙⵏⴼⴰⵍ ⵎⴰⵕⵕⴰ',
        en: '🎁 Total Savings Applied',
        es: '🎁 Ahorro total aplicado',
        zh: '🎁 累计已省金额',
        pt: '🎁 Economia total aplicada',
        de: '🎁 Gesamtersparnis',
        hi: '🎁 कुल लागू बचत',
      }),
      amount: `\u200E-${fallbackSavings} MAD`,
      labelColor: '#6EE7B7',
      amountColor: '#34D399',
    });
  }

  const rowHeight = 36;
  const srvBoxHeaderH = 66;
  const srvBoxFooterH = 88;
  const srvHeight = srvBoxHeaderH + Math.max(1, displayRows.length) * rowHeight + srvBoxFooterH;

  // Layout vertical anchors computed dynamically so any number of services fits cleanly
  const cardX = 36;
  const cardY = 36;
  const cardW = 900 - 72;
  const headerY = cardY + 42;
  const div1Y = headerY + 124;
  const barberBoxY = div1Y + 24;
  const gridY = barberBoxY + 112;
  const cellH = 98;
  const srvY = gridY + cellH * 2 + 40;
  const cihGap = booking.cihReceiptName ? 70 : 0;
  const bottomAreaY = srvY + srvHeight + 24;
  const qrBoxY = bottomAreaY + cihGap + 10;
  const qrSize = 180;
  const qrPad = 14;
  const neededHeight = qrBoxY + qrSize + qrPad * 2 + 64 + 36;

  const width = 900;
  const height = Math.max(1280, neededHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // Outer backdrop
  ctx.fillStyle = '#07080B';
  ctx.fillRect(0, 0, width, height);

  // Main Ticket Card Shell
  const cardH = height - 72;

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = '#11141B';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = accentColor;
  ctx.stroke();
  ctx.clip();

  // Top Unified Gold Architectural Accent Bar
  const stripeW = cardW / 3;
  ctx.fillStyle = '#B45309';
  ctx.fillRect(cardX, cardY, stripeW, 12);
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(cardX + stripeW, cardY, stripeW, 12);
  ctx.fillStyle = '#D97706';
  ctx.fillRect(cardX + stripeW * 2, cardY, stripeW + 2, 12);

  // Header: Official Salon Boumlik PNG Brand Plaque + Taroudant Signature
  const logoBoxX = cardX + 42;
  const logoBoxW = 210;
  const logoBoxH = 98;
  drawRoundedRect(ctx, logoBoxX, headerY, logoBoxW, logoBoxH, 18);
  ctx.fillStyle = '#FAF9F6';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#D97706';
  ctx.stroke();

  if (logoImg && logoImg.width > 0 && logoImg.height > 0) {
    const padX = 12;
    const padY = 8;
    const availW = logoBoxW - padX * 2;
    const availH = logoBoxH - padY * 2;
    const scale = Math.min(availW / logoImg.width, availH / logoImg.height);
    const drawW = logoImg.width * scale;
    const drawH = logoImg.height * scale;
    const drawX = logoBoxX + (logoBoxW - drawW) / 2;
    const drawY = headerY + (logoBoxH - drawH) / 2;
    ctx.drawImage(logoImg, drawX, drawY, drawW, drawH);
  } else {
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SALON BOUMLIK', logoBoxX + logoBoxW / 2, headerY + 56);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 26px sans-serif';
  ctx.fillText('SALON BOUMLIK', logoBoxX + logoBoxW + 22, headerY + 38);

  ctx.fillStyle = '#FBBF24';
  ctx.font = '700 15px sans-serif';
  ctx.fillText('MORE THAN BARBER SHOP • TAROUDANT', logoBoxX + logoBoxW + 22, headerY + 66);

  const isPendingTicket =
    booking.status === 'pending' ||
    booking.status === 'pending_quote' ||
    booking.status === 'flexible_pending';
  const isRejectedOrCancelled = booking.status === 'rejected' || booking.status === 'cancelled';

  ctx.fillStyle = isPendingTicket ? '#FBBF24' : isRejectedOrCancelled ? '#FB7185' : '#34D399';
  ctx.font = '800 13px sans-serif';
  ctx.fillText(
    isPendingTicket
      ? 'PENDING APPROVAL • EN ATTENTE DE VALIDATION'
      : isRejectedOrCancelled
      ? 'CANCELLED / UNAVAILABLE'
      : 'CONFIRMED APPOINTMENT TICKET',
    logoBoxX + logoBoxW + 22,
    headerY + 88
  );

  // Ticket Number Badge (top right)
  const cleanTicket = booking.ticketNumber.startsWith('#')
    ? booking.ticketNumber
    : `#${booking.ticketNumber}`;
  ctx.font = '900 26px monospace';
  const badgeW = Math.max(180, ctx.measureText(cleanTicket).width + 44);
  const badgeH = 54;
  const badgeX = cardX + cardW - 42 - badgeW;
  const badgeY = headerY + 14;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 16);
  ctx.fillStyle = accentColor;
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(cleanTicket, badgeX + badgeW / 2, badgeY + 36);

  // Divider line
  ctx.strokeStyle = '#27272A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 42, div1Y);
  ctx.lineTo(cardX + cardW - 42, div1Y);
  ctx.stroke();

  // Barber Banner
  drawRoundedRect(ctx, cardX + 42, barberBoxY, cardW - 84, 86, 20);
  ctx.fillStyle = '#181C26';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = accentColor;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cardX + 80, barberBoxY + 43, 12, 0, Math.PI * 2);
  ctx.fillStyle = accentColor;
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '700 15px sans-serif';
  ctx.fillText(
    pickLang(lang, {
      ar: 'الحلاق المعين • BARBIER',
      fr: 'BARBIER ASSIGNÉ',
      amz: 'ⴰⵎⴽⵕⴰⴹ • BARBIER',
      en: 'ASSIGNED BARBER',
      es: 'BARBERO ASIGNADO',
      zh: '指定理发师 • BARBER',
      pt: 'BARBEIRO DESIGNADO',
      de: 'ZUGEWIESENER BARBIER',
      hi: 'निर्धारित नाई • BARBER',
    }),
    cardX + 108,
    barberBoxY + 32
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 26px sans-serif';
  ctx.fillText(
    truncateText(ctx, booking.barberName, cardW - 200),
    cardX + 108,
    barberBoxY + 64
  );

  // Client & Schedule 2x2 Grid
  const colW = (cardW - 104) / 2;

  const cells = [
    {
      x: cardX + 42,
      y: gridY,
      label: pickLang(lang, {
        ar: 'الزبون • CLIENT',
        fr: 'CLIENT',
        amz: 'ⴰⵎⵙⴰⵖ • CLIENT',
        en: 'CLIENT',
        es: 'CLIENTE',
        zh: '客户 • CLIENT',
        pt: 'CLIENTE',
        de: 'KUNDE',
        hi: 'ग्राहक • CLIENT',
      }),
      value: booking.clientName,
      color: '#FFFFFF',
    },
    {
      x: cardX + 62 + colW,
      y: gridY,
      label: pickLang(lang, {
        ar: 'الهاتف • PHONE',
        fr: 'TÉLÉPHONE',
        amz: 'ⵜⵉⵍⵉⴼⵓⵏ • PHONE',
        en: 'PHONE',
        es: 'TELÉFONO',
        zh: '电话 • PHONE',
        pt: 'TELEFONE',
        de: 'TELEFON',
        hi: 'फ़ोन • PHONE',
      }),
      value: booking.clientPhone,
      color: '#34D399',
    },
    {
      x: cardX + 42,
      y: gridY + cellH + 18,
      label: pickLang(lang, {
        ar: 'التاريخ • DATE',
        fr: 'DATE',
        amz: 'ⴰⵙⴰⴽⵓⴷ • DATE',
        en: 'DATE',
        es: 'FECHA',
        zh: '日期 • DATE',
        pt: 'DATA',
        de: 'DATUM',
        hi: 'तारीख • DATE',
      }),
      value: formatDateDMY(booking.date),
      color: '#FBBF24',
    },
    {
      x: cardX + 62 + colW,
      y: gridY + cellH + 18,
      label: pickLang(lang, {
        ar: 'التوقيت • TIME',
        fr: 'HORAIRE',
        amz: 'ⴰⴽⵓⴷ • TIME',
        en: 'TIME',
        es: 'HORARIO',
        zh: '时间 • TIME',
        pt: 'HORÁRIO',
        de: 'UHRZEIT',
        hi: 'समय • TIME',
      }),
      value:
        booking.timeSlot === 'FLEXIBLE'
          ? pickLang(lang, {
              ar: 'يختاره الحلاق (مرن)',
              fr: 'Choix du barbier',
              amz: 'ⴰⴽⵓⴷ ⴰⵍⵡⵡⴰⵖ',
              en: 'Barber Choice',
              es: 'Elige el barbero',
              zh: '理发师灵活安排',
              pt: 'Escolha do barbeiro',
              de: 'Wahl des Barbiers',
              hi: 'नाई की पसंद (लचीला)',
            })
          : formatTimeHM(booking.timeSlot),
      color: '#60A5FA',
    },
  ];

  cells.forEach((cell) => {
    drawRoundedRect(ctx, cell.x, cell.y, colW, cellH, 18);
    ctx.fillStyle = '#0B0D13';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#27272A';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '700 14px sans-serif';
    ctx.fillText(cell.label, cell.x + 20, cell.y + 34);

    ctx.fillStyle = cell.color;
    ctx.font = '800 24px sans-serif';
    ctx.fillText(truncateText(ctx, cell.value, colW - 40), cell.x + 20, cell.y + 72);
  });

  // Services, Discounts & Total Box
  drawRoundedRect(ctx, cardX + 42, srvY, cardW - 84, srvHeight, 22);
  ctx.fillStyle = '#0B0D13';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#27272A';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '700 15px sans-serif';
  ctx.fillText(
    pickLang(lang, {
      ar: 'الخدمات والرسوم • SERVICES & FEES',
      fr: 'PRESTATIONS & FRAIS SÉLECTIONNÉS',
      amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ • SERVICES',
      en: 'SELECTED SERVICES & FEES',
      es: 'SERVICIOS Y TARIFAS',
      zh: '所选服务与费用 • SERVICES',
      pt: 'SERVIÇOS E TAXAS',
      de: 'GEWÄHLTE LEISTUNGEN & GEBÜHREN',
      hi: 'चयनित सेवाएँ व शुल्क • SERVICES',
    }),
    cardX + 66,
    srvY + 34
  );

  let itemCursorY = srvY + 72;
  displayRows.forEach((row) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = row.labelColor;
    ctx.font = '600 19px sans-serif';
    ctx.fillText(
      truncateText(ctx, row.label, cardW - 260),
      cardX + 66,
      itemCursorY
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = row.amountColor;
    ctx.font = '800 20px monospace';
    ctx.fillText(row.amount, cardX + cardW - 66, itemCursorY);
    itemCursorY += rowHeight;
  });

  // Divider inside services box
  const totalDivY = srvY + srvHeight - 84;
  ctx.strokeStyle = '#27272A';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 64, totalDivY);
  ctx.lineTo(cardX + cardW - 64, totalDivY);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#D4D4D8';
  ctx.font = '800 20px sans-serif';
  ctx.fillText(
    pickLang(lang, {
      ar: 'المجموع النهائي (الأداء بالصالون)',
      fr: 'TOTAL FINAL (PAIEMENT AU SALON)',
      amz: 'ⵜⵉⵖⵔⴰⴷ ⵎⴰⵕⵕⴰ (ⴰⵙⴰⵍⵓⵏ)',
      en: 'FINAL TOTAL (PAY AT SALON)',
      es: 'TOTAL FINAL (PAGO EN SALÓN)',
      zh: '最终总计（到店付款）',
      pt: 'TOTAL FINAL (PAGAR NO SALÃO)',
      de: 'GESAMTBETRAG (ZAHLUNG IM SALON)',
      hi: 'अंतिम कुल (सैलून में भुगतान)',
    }),
    cardX + 66,
    totalDivY + 48
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#F59E0B';
  ctx.font = '900 34px monospace';
  ctx.fillText(`${booking.finalTotalMAD ?? 0} MAD`, cardX + cardW - 66, totalDivY + 50);

  // CIH Transfer note badge if attached
  if (booking.cihReceiptName) {
    drawRoundedRect(ctx, cardX + 42, bottomAreaY, cardW - 84, 44, 12);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
    ctx.fill();
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#34D399';
    ctx.font = '700 17px sans-serif';
    ctx.fillText(
      `✓ CIH Deposit Receipt Attached: ${truncateText(ctx, booking.cihReceiptName, 520)}`,
      cardX + cardW / 2,
      bottomAreaY + 28
    );
  }

  // QR Code & Verification Section
  const qrFrameX = cardX + 46;

  drawRoundedRect(ctx, qrFrameX, qrBoxY, qrSize + qrPad * 2, qrSize + qrPad * 2, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  if (qrImg) {
    ctx.drawImage(qrImg, qrFrameX + qrPad, qrBoxY + qrPad, qrSize, qrSize);
  }

  const infoX = qrFrameX + qrSize + qrPad * 2 + 28;
  ctx.textAlign = 'left';
  ctx.fillStyle = isPendingTicket ? '#FBBF24' : isRejectedOrCancelled ? '#FB7185' : '#34D399';
  ctx.font = '800 20px sans-serif';
  ctx.fillText(
    truncateText(
      ctx,
      isPendingTicket
        ? pickLang(lang, {
            ar: 'بانتظار موافقة الحلاق',
            fr: 'EN ATTENTE DU BARBIER',
            amz: 'ⴳ ⵓⵎⵏⵉⴷ ⵏ ⵓⵎⴽⵕⴰⴹ',
            en: 'PENDING BARBER APPROVAL',
            es: 'PENDIENTE DEL BARBERO',
            zh: '等待理发师确认',
            pt: 'AGUARDANDO BARBEIRO',
            de: 'WARTET AUF BARBIER-FREIGABE',
            hi: 'नाई की स्वीकृति लंबित',
          })
        : isRejectedOrCancelled
        ? pickLang(lang, {
            ar: 'موعد ملغى / غير متاح',
            fr: 'RENDEZ-VOUS ANNULÉ',
            amz: 'ⵉⵜⵜⵓⵙⵔ',
            en: 'CANCELLED APPOINTMENT',
            es: 'CITA CANCELADA',
            zh: '预约已取消',
            pt: 'RESERVA CANCELADA',
            de: 'TERMIN STORNIERT',
            hi: 'अपॉइंटमेंट रद्द',
          })
        : pickLang(lang, {
            ar: 'تذكرة حجز مؤكدة ✓',
            fr: 'BILLET CONFIRMÉ OFFICIEL ✓',
            amz: 'ⵜⴰⴼⵔⴽⵉⵜ ⵜⴰⵎⴰⴷⴷⵓⴷⵜ ✓',
            en: 'CONFIRMED DIGITAL TICKET ✓',
            es: 'TICKET DIGITAL CONFIRMADO ✓',
            zh: '官方已确认电子预约券 ✓',
            pt: 'TICKET DIGITAL CONFIRMADO ✓',
            de: 'BESTÄTIGTES DIGITALES TICKET ✓',
            hi: 'पुष्ट डिजिटल टिकट ✓',
          }),
      480
    ),
    infoX,
    qrBoxY + 44
  );

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '500 17px sans-serif';
  ctx.fillText('Rue Bir Anzarane (2e etage)', infoX, qrBoxY + 82);
  ctx.fillText('Au-dessus Boulangerie ITRI • Taroudant', infoX, qrBoxY + 110);

  ctx.fillStyle = '#34D399';
  ctx.font = '800 20px monospace';
  ctx.fillText('Tel / WhatsApp: 06 35 39 25 03', infoX, qrBoxY + 150);

  ctx.fillStyle = '#FBBF24';
  ctx.font = '700 16px sans-serif';
  const rawPhoneDigits = String(booking.clientPhone || '').replace(/\D/g, '');
  const phoneDisplayId =
    rawPhoneDigits.startsWith('212') && rawPhoneDigits.length >= 11
      ? `0${rawPhoneDigits.slice(3)}`
      : rawPhoneDigits.length === 9 && /^[567]/.test(rawPhoneDigits)
      ? `0${rawPhoneDigits}`
      : rawPhoneDigits;
  const qrCheckInLabel =
    phoneDisplayId ||
    (booking.checkInToken && !booking.checkInToken.startsWith('CHK-')
      ? booking.checkInToken
      : '');
  ctx.fillText(
    qrCheckInLabel
      ? `Check-In ID: ${qrCheckInLabel} • Scan at Salon`
      : 'Scan Check-In QR upon arrival',
    infoX,
    qrBoxY + 184
  );

  const serverCreatedFormatted = formatServerTimestampCasablanca(booking.firestoreServerCreatedAt);
  if (serverCreatedFormatted) {
    const bookedAtLabel = pickLang(lang, {
      ar: 'وقت تسجيل الحجز',
      fr: 'Enregistré le',
      amz: 'ⴰⴽⵓⴷ ⵏ ⵓⵣⵎⵎⴻⵎ',
      en: 'Booked at',
      es: 'Registrado el',
      zh: '下单时间',
      pt: 'Registrado em',
      de: 'Gebucht am',
      hi: 'बुक किया गया',
    });
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '600 14px sans-serif';
    ctx.fillText(
      truncateText(ctx, `${bookedAtLabel}: ${serverCreatedFormatted}`, 480),
      infoX,
      qrBoxY + 214
    );
  }

  ctx.restore();

  // Trigger Crisp PNG File Download (compatible with mobile & desktop)
  await new Promise<void>((resolve, reject) => {
    const triggerAnchorDownload = (href: string, revokeAfter?: string) => {
      const a = document.createElement('a');
      a.href = href;
      a.download = 'Salon_Boumlik_Ticket.png';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (revokeAfter) {
        setTimeout(() => URL.revokeObjectURL(revokeAfter), 5000);
      }
      resolve();
    };

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            triggerAnchorDownload(url, url);
          } else {
            try {
              const dataUrl = canvas.toDataURL('image/png');
              triggerAnchorDownload(dataUrl);
            } catch (err) {
              reject(err);
            }
          }
        },
        'image/png',
        1.0
      );
    } else {
      try {
        const dataUrl = canvas.toDataURL('image/png');
        triggerAnchorDownload(dataUrl);
      } catch (err) {
        reject(err);
      }
    }
  });
}
