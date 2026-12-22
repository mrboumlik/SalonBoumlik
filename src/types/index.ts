export type Language = 'fr' | 'ar' | 'en' | 'amz' | 'es' | 'zh' | 'pt' | 'de' | 'hi';

export interface LocalizedTextMap {
  fr: string;
  ar: string;
  en: string;
  amz: string;
  es?: string;
  zh?: string;
  pt?: string;
  de?: string;
  hi?: string;
}

export interface LocalizedListMap {
  fr: string[];
  ar: string[];
  en: string[];
  amz: string[];
  es?: string[];
  zh?: string[];
  pt?: string[];
  de?: string[];
  hi?: string[];
}

export type AppTheme = 'luxury_gold' | 'charcoal' | 'minimal_light';

export type DrinkPreference = 'coffee' | 'tea' | 'none';

export type BookingStatus =
  | 'pending'
  | 'pending_quote'
  | 'flexible_pending'
  | 'confirmed'
  | 'rescheduled'
  | 'completed'
  | 'no_show'
  | 'rejected'
  | 'cancelled';

export interface BarberService {
  id: string;
  name: LocalizedTextMap;
  category: 'haircut' | 'beard' | 'wash' | 'protein' | 'relaxing' | 'facial' | 'color';
  basePrice?: number;
  description: LocalizedTextMap;
  durationMinutes: number;
  popular?: boolean;
  includes?: LocalizedListMap;
  badge?: LocalizedTextMap;
}

export interface BarberStaff {
  id: string;
  name: LocalizedTextMap;
  role?: LocalizedTextMap;
  experience?: LocalizedTextMap;
  specialty?: LocalizedTextMap;
  bio?: LocalizedTextMap;
  phone?: string;
  whatsappNumber?: string;
  instagram?: string;
  instagramHandle?: string;
  avatar: string;
  rating: number;
  isOwner?: boolean;
  themeColor?: string; // e.g. '#D97706' (Hassan Gold), '#2563EB' (Anouar Blue), '#059669' (Lahcen Emerald), '#7C3AED' (Mounir Purple)
  colorName?: string;
}

export interface GalleryItem {
  id: string;
  title: LocalizedTextMap;
  category: 'fades' | 'beards' | 'skincare' | 'vip';
  barberName: string;
  imageUrl: string;
  date?: string;
  likes?: number;
}

export interface CustomerReview {
  id: string;
  author: string;
  city: string | LocalizedTextMap;
  serviceName: string | LocalizedTextMap;
  rating: number; // 1 to 5
  date: string | LocalizedTextMap;
  comment: string | LocalizedTextMap;
  tags?: string[] | LocalizedListMap;
  barberId?: string;
  barberName?: string;
  barberIds?: string[];
  barberNames?: string[];
  allBarbers?: boolean;
  isAnonymous?: boolean;
  bookingId?: string;
  createdAt?: string;
  verified?: boolean;
}

export interface HairColorConfig {
  tone: 'grey_white' | 'brown_blonde' | 'blue_red';
  coverage: 'full' | 'highlights';
}

export interface SelectedCartItem {
  serviceId: string;
  name: string;
  category: string;
  originalPrice: number;
  finalPrice: number;
  discountApplied?: string;
  colorConfig?: HairColorConfig;
  proteinOption?: string;
  isComplimentaryGift?: boolean;
  isLockedNoWaitFee?: boolean;
}

export interface NoWaitSummary {
  applied: boolean;
  locked: boolean;
  canClientToggle: boolean;
  serviceId?: string;
  feeMAD: number;
  autoDiscountMAD: number;
  promoFinalPriceMAD?: number;
  labelAr: string;
  labelFr: string;
  labelEn: string;
}

export interface PricingEngineResult {
  items: SelectedCartItem[];
  originalSubtotal: number;
  finalTotal: number;
  totalSavings: number;
  comboApplied?: string;
  overridesApplied: string[];
  discountsBreakdown: { title: string; savedMAD: number }[];
  noWaitSummary?: NoWaitSummary;
}

export interface AppointmentBooking {
  id: string;
  ticketNumber: string; // e.g. #SB-1024
  services: BarberService[];
  cartItemsSummary?: SelectedCartItem[];
  barberId: string;
  barberName: string;
  barberColor?: string; // hex color e.g. #D97706, #2563EB, #059669, #7C3AED
  date: string; // YYYY-MM-DD
  timeSlot: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  clientNotes?: string;
  notes?: string;
  originalTotalMAD?: number;
  finalTotalMAD?: number;
  totalSavingsMAD?: number;
  noWaitApplied?: boolean;
  noWaitLocked?: boolean;
  noWaitFeeMAD?: number;
  bookingMethod?: 'site' | 'whatsapp';
  drinkPreference?: DrinkPreference;
  totalDurationMinutes?: number;
  status: BookingStatus;
  isFlexibleTime?: boolean;
  preferredTimeHint?: string;
  rescheduledTo?: { date: string; time: string };
  clientLanguage?: Language;
  adminNotes?: string;
  cihReceiptName?: string;
  cihReceiptPreview?: string;
  cihReceiptUploadedAt?: string;
  loyaltyRewardApplied?: string;
  attendanceConfirmedAt?: string;
  checkInToken?: string;
  checkedInAt?: string;
  caisseLoggedAt?: string;
  caisseEntryId?: string;
  advancePaidMAD?: number;
  advancePaidAt?: string;
  advanceCaisseEntryId?: string;
  deviceFingerprint?: string;
  clientIpHash?: string;
  isAdminWalkIn?: boolean;
  whatsappVerificationCode?: string;
  whatsappConfirmedAt?: string;
  otpVerifiedAt?: string;
  accessVerificationMethod?: 'ticket_phone' | 'otp' | 'whatsapp_code' | 'staff';
  createdAt: string;
  firestoreServerCreatedAt?: string;
  /** Client-only UI flag indicating Firestore snapshot still has pending serverTimestamp estimation (never stored in Firestore) */
  serverTimestampPending?: boolean;
}

export interface BookingAccessProof {
  phone?: string;
  ticketCode?: string;
  checkInToken?: string;
  otpVerifiedPhone?: string;
  bypassForStaff?: boolean;
}

export type CaisseBarberId = string;

export type StaffRole = 'master' | 'barber' | 'caisse';

export type BarberColorKey =
  | 'amber'
  | 'blue'
  | 'emerald'
  | 'violet'
  | 'teal'
  | 'indigo'
  | 'slate'
  | 'stone'
  | 'rose';

export type CaisseEntryType =
  | 'income'
  | 'expense'
  | 'float_adjustment'
  | 'float_return'
  | 'credit_repayment'
  | 'barber_adjustment'
  | 'barber_balance_return'
  | 'client_deposit';

export type CaisseCreditStatus = 'none' | 'open' | 'partial' | 'paid';

export type PaymentMethod = 'cash' | 'online_bank';

export interface CaisseEntry {
  id: string;
  barberId: CaisseBarberId;
  barberName: string;
  type: CaisseEntryType;
  paymentMethod?: PaymentMethod;
  adjustmentDirection?: 'credit' | 'debit';
  date: string; // YYYY-MM-DD
  serviceIds?: string[];
  serviceNames?: string[];
  expectedAmountMAD: number;
  amountPaidMAD: number;
  creditAmountMAD: number;
  creditRemainingMAD: number;
  creditStatus?: CaisseCreditStatus;
  clientName?: string;
  clientPhone?: string;
  expectedRepaymentDate?: string; // YYYY-MM-DD
  repaidDate?: string; // YYYY-MM-DD
  repaidAmountMAD?: number;
  parentCreditEntryId?: string;
  sourceBookingId?: string;
  sourceTicketNumber?: string;
  note?: string;
  createdByRole: StaffRole;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  // Device & Trusted-Time Origin Metadata (optional for legacy backward-compatibility)
  deviceKind?: 'pc' | 'phone';
  deviceId?: string;
  deviceLabel?: string;
  devicePlatform?: string;
  deviceBrowser?: string;
  timeSource?: 'server_api' | 'firestore_server' | 'cached_offset' | 'device_clock';
  serverClockOffsetMs?: number;
  deviceClockISO?: string;
  offlineCreated?: boolean;
  effectiveDate?: string; // Server-validated Africa/Casablanca calendar date (YYYY-MM-DD)
  clockSkewed?: boolean; // True when client/raw date differed (>24h or year < 2025) from server time
  firestoreServerCreatedAt?: string;
  firestoreServerUpdatedAt?: string;
  /** Client-only UI flag indicating entry is queued locally awaiting internet sync (never stored in Firestore) */
  offlinePending?: boolean;
  /** Client-only UI flag indicating Firestore snapshot still has pending serverTimestamp estimation (never stored in Firestore) */
  serverTimestampPending?: boolean;
  /** Client-only hydrated metadata parsed from note tag (never stored as top-level Firestore field to keep firestore.rules intact) */
  loyaltyPointsRedeemed?: number;
  loyaltyDiscountMAD?: number;
  loyaltyRewardLabel?: string;
}

export interface CommissionPeriodOverride {
  id: string;
  label?: string;
  scope: 'month' | 'date_range';
  month?: string; // YYYY-MM
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  commissionPercent: number; // 0..100
}

export interface CaisseBarberSetting {
  id: string;
  barberId: CaisseBarberId;
  commissionPercent: number; // default 50
  periodOverrides?: CommissionPeriodOverride[];
  updatedBy: string;
  updatedAt: string;
}

export interface CaisseDailySettlement {
  id: string; // `${barberId}_${date}`
  barberId: CaisseBarberId;
  barberName: string;
  date: string; // YYYY-MM-DD
  collected: boolean;
  collectedAmountMAD: number;
  barberShareMAD: number;
  shopShareMAD: number;
  floatMAD: number;
  expensesMAD: number;
  carryOverOwedMAD: number;
  resetCount: number;
  intakeClosed?: boolean;
  grossIntakeClosedMAD?: number;
  onlineBankIncomeMAD?: number;
  cashIncomeMAD?: number;
  settlementMode?: 'daily_intake' | 'daily_share';
  note?: string;
  confirmedBy: string;
  confirmedAt: string;
  updatedAt: string;
  effectiveDate?: string;
  clockSkewed?: boolean;
  firestoreServerCreatedAt?: string;
}

export interface BarberBreakRange {
  id: string;
  start: string; // HH:MM
  end: string; // HH:MM
}

export interface BarberScheduleConfig {
  id: string; // equals barberId
  barberId: string;
  offWeekdays: number[]; // 0=Sunday, 1=Monday, ..., 6=Saturday
  offDates: string[]; // 'YYYY-MM-DD'
  breakSlots: string[]; // recurring daily break slots e.g. ['12:00']
  breakRanges?: BarberBreakRange[]; // start-to-end daily break windows e.g. 12:00 -> 13:30
  dateSlotBlocks: string[]; // specific 'YYYY-MM-DD@HH:MM' unavailable/blocked slots
  dateSlotBreaks?: string[]; // specific 'YYYY-MM-DD@HH:MM' break slots
  customWeekdayHours?: Record<string, string[]>; // optional per-weekday custom hours keyed '0'..'6'
  customDateHours?: Record<string, string[]>; // optional per-date custom hours keyed 'YYYY-MM-DD'
  bookingHorizonDays?: number; // optional barber-specific booking horizon (1..60); omitted/0 uses salon default
  updatedAt: string;
}

export interface CrmClientProfile {
  id: string; // 'c_<normalizedPhoneDigits>'
  normalizedPhone: string;
  phoneDisplay: string;
  clientName: string;
  isVip: boolean;
  noShowCount: number;
  isBanned: boolean;
  banReason?: string;
  freeWashesRedeemed: number;
  customDiscountMAD: number;
  verifiedVisits?: number;
  loyaltyPoints?: number;
  pointsEarnedTotal?: number;
  pointsRedeemedTotal?: number;
  rewardNote?: string;
  updatedAt: string;
}

export type WaitlistStatus = 'waiting' | 'notified' | 'converted' | 'cancelled';

export interface WaitlistEntry {
  id: string;
  barberId: string;
  barberName: string;
  date: string;
  preferredTime: string;
  clientName: string;
  clientPhone: string;
  servicesSummary: string;
  status: WaitlistStatus;
  createdAt: string;
}

export interface SalonProfileSettings {
  googleMapsUrl: string;
  googleReviewUrl: string;
  salonPhone?: string;
  salonWhatsapp?: string;
  additionalPhones?: string[];
  bookingHorizonDays?: number; // Default 5 days ahead
  whatsappBookingConfirmEnabled?: boolean; // Master Admin toggle for client 3-step WhatsApp confirmation
  updatedAt: string;
}

export interface ContactMessage {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  createdAt: string;
}

export type ShiftRequestType =
  | 'day_off'
  | 'day_open'
  | 'slot_block'
  | 'slot_open'
  | 'shift_swap';

export type ShiftRequestStatus = 'pending' | 'approved' | 'rejected';

export interface ShiftRequest {
  id: string;
  barberId: string;
  barberName: string;
  requestType: ShiftRequestType;
  targetDate: string; // YYYY-MM-DD
  targetSlots?: string[]; // specific HH:MM slots for slot_block / partial swap
  swapWithBarberId?: string;
  swapWithBarberName?: string;
  swapDate?: string; // optional return/exchange date YYYY-MM-DD
  reason?: string;
  status: ShiftRequestStatus;
  reviewerNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BarberCustomService {
  id: string;
  nameAr: string;
  nameFr?: string;
  nameEn?: string;
  priceMAD: number;
  durationMinutes: number;
  active: boolean;
}

export interface BarberCustomServiceOverride {
  enabled: boolean;
  priceMAD: number;
  durationMinutes?: number;
}

export type ColorTierPricesMap = Partial<Record<'grey_white' | 'blue_red' | 'brown_blonde', number>>;

export interface BarberProfileOverride {
  id: CaisseBarberId;
  barberId: CaisseBarberId;
  avatar?: string;
  phone?: string;
  whatsappNumber?: string;
  instagramHandle?: string;
  bioAr?: string;
  bioFr?: string;
  bioEn?: string;
  useCustomServices: boolean;
  customServices: BarberCustomService[];
  customServiceOverrides?: Record<string, BarberCustomServiceOverride>;
  customHiddenServiceIds?: string[];
  customBundles?: ServiceBundleRule[];
  customColorTierPrices?: ColorTierPricesMap;
  enableNoWaitOption?: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface SpecialDayPricingRule {
  id: string;
  label: string;
  active: boolean;
  scope: 'weekday' | 'date_range';
  weekdays?: number[]; // 0=Sun..6=Sat
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  mode: 'fixed_prices' | 'delta_mad';
  servicePrices?: Record<string, number>;
  barberServicePrices?: Record<string, Record<string, number>>;
  deltaMAD?: number;
  targetServiceIds?: string[];
}

export interface ServiceBundleRule {
  id: string;
  labelAr: string;
  labelFr?: string;
  labelEn?: string;
  labelAmz?: string;
  labelEs?: string;
  labelZh?: string;
  labelPt?: string;
  labelDe?: string;
  labelHi?: string;
  serviceIds: string[];
  bundlePriceMAD: number;
  active: boolean;
}

export interface StandaloneNoWaitRule {
  serviceId: string;
  enabled: boolean;
  lockWhenStandalone: boolean;
  standaloneBasePriceMAD?: number;
  noWaitFeeMAD: number;
  promoFinalPriceMAD?: number | null;
}

export interface ShopUpsellConfig {
  haircutBeardUpsellEnabled: boolean;
  proteinFreeHaircutEnabled: boolean;
  proteinGiftSwapServiceIds?: string[];
}

export interface ShopPricingConfig {
  id: string; // 'default'
  servicePriceOverrides: Record<string, number>;
  colorTierPrices?: ColorTierPricesMap;
  hiddenServiceIds?: string[];
  serviceBundles?: ServiceBundleRule[];
  specialRules: SpecialDayPricingRule[];
  enableNoWaitOption?: boolean;
  standaloneNoWaitRules?: StandaloneNoWaitRule[];
  upsellConfig?: ShopUpsellConfig;
  giftWithHaircutBeardServiceId?: string;
  updatedBy: string;
  updatedAt: string;
}

export interface RosterMemberAccount {
  id: string;
  nameAr: string;
  nameFr: string;
  nameEn?: string;
  role: StaffRole;
  status: 'active' | 'archived';
  pin: string;
  colorKey: BarberColorKey;
  sortOrder: number;
  isOwner?: boolean;
  defaultAvatar?: string;
  defaultPhone?: string;
  defaultWhatsapp?: string;
  defaultInstagram?: string;
  replacesBarberId?: string;
  replacedById?: string;
  updatedBy: string;
  updatedAt: string;
}

export interface CaisseCycleSettlement {
  id: string; // `${barberId}_${timestamp}`
  barberId: CaisseBarberId;
  barberName: string;
  settledThroughIso: string;
  settledThroughDate: string;
  settlementPeriodScope?: 'full_open' | 'month' | 'custom_range';
  periodStartDate?: string;
  periodEndDate?: string;
  totalCollectedMAD: number;
  onlineBankIncomeMAD?: number;
  cashIncomeMAD?: number;
  barberSharePaidMAD: number;
  shopShareMAD: number;
  expensesMAD: number;
  floatMAD: number;
  creditsIssuedMAD: number;
  entryCount: number;
  carryForwardBalanceMAD?: number;
  negativeResolution?: 'cleared' | 'carried_forward';
  note?: string;
  confirmedBy: string;
  confirmedAt: string;
  effectiveDate?: string;
  clockSkewed?: boolean;
  firestoreServerCreatedAt?: string;
}

export type CaissePeriodReportType = 'monthly' | 'annual';

export type CaissePeriodBalanceResolution = 'none' | 'cleared' | 'carried_forward';

export interface CaissePeriodReportBarberRow {
  barberId: CaisseBarberId;
  barberName: string;
  arName: string;
  commissionPercent: number;
  incomeMAD: number;
  onlineBankIncomeMAD?: number;
  cashIncomeMAD?: number;
  expensesMAD: number;
  creditsIssuedMAD: number;
  openCreditsMAD: number;
  barberNetShareMAD: number;
  shopShareMAD: number;
  carryForwardInMAD: number;
  paidMAD: number;
  carryForwardOutMAD: number;
  balanceResolution: CaissePeriodBalanceResolution;
  entryCount: number;
}

export interface CaissePeriodReport {
  id: string;
  reportType: CaissePeriodReportType;
  periodLabel: string;
  periodStartIso: string;
  settledThroughIso: string;
  periodStartDate: string;
  periodEndDate: string;
  settledThroughDate: string;
  totalShopIncomeMAD: number;
  totalOnlineBankIncomeMAD?: number;
  totalCashIncomeMAD?: number;
  totalShopShareMAD: number;
  totalBarberSharesMAD: number;
  totalExpensesMAD: number;
  totalCreditsIssuedMAD: number;
  totalOpenCreditsSnapshotMAD: number;
  totalPaidToBarbersMAD: number;
  totalCarryForwardOutMAD: number;
  entryCount: number;
  barberBreakdowns: CaissePeriodReportBarberRow[];
  note?: string;
  confirmedBy: string;
  confirmedAt: string;
}

export interface CaisseDailyArchive {
  id: string; // `${barberId}_${YYYY-MM-DD}`
  barberId: CaisseBarberId;
  barberName: string;
  date: string; // YYYY-MM-DD
  incomeMAD: number;
  repaymentIncomeMAD: number;
  expensesMAD: number;
  floatMAD: number;
  creditsIssuedMAD: number;
  clientDepositMAD?: number;
  entryCount: number;
  entriesSummary: {
    id: string;
    type: CaisseEntryType;
    amountPaidMAD: number;
    creditAmountMAD: number;
    label: string;
    createdAt: string;
  }[];
  archivedAt: string;
}

export type ManualCreditStatus = 'open' | 'partial' | 'paid';

export type ClientCreditTransactionType = 'add' | 'payment' | 'clear' | 'edit' | 'deposit';

export interface ClientCreditTransaction {
  id: string;
  type: ClientCreditTransactionType;
  amountMAD: number;
  balanceAfterMAD?: number;
  barberId: CaisseBarberId;
  barberName: string;
  date: string;
  note?: string;
  paymentMethod?: PaymentMethod;
  source?: 'manual' | 'caisse' | 'settlement_request';
  sourceId?: string;
  createdAt: string;
  createdBy: string;
}

export interface ClientCreditRecord {
  id: string;
  clientName: string;
  clientPhone: string;
  normalizedPhone: string;
  additionalPhones?: string[];
  normalizedAdditionalPhones?: string[];
  barberId?: CaisseBarberId;
  barberName?: string;
  barberBalances?: Record<string, number>;
  transactions?: ClientCreditTransaction[];
  amountOwedMAD: number;
  originalAmountMAD: number;
  status: ManualCreditStatus;
  creditDate?: string;
  lastPaymentMethod?: PaymentMethod;
  onlineBankPaidMAD?: number;
  lastPaidAt?: string;
  lastPaidBy?: string;
  note?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  effectiveDate?: string;
  clockSkewed?: boolean;
  firestoreServerCreatedAt?: string;
  firestoreServerPaidAt?: string;
  serverTimestampPending?: boolean;
}

export type CreditSettlementActionType = 'pay' | 'clear';
export type CreditSettlementRequestStatus = 'pending' | 'confirmed' | 'rejected';
export type CreditSettlementSourceType = 'caisse' | 'manual' | 'aggregate';

export interface CreditSettlementRequest {
  id: string;
  sourceType: CreditSettlementSourceType;
  sourceId?: string;
  barberId?: string;
  barberName?: string;
  clientName: string;
  clientPhone: string;
  normalizedPhone: string;
  actionType: CreditSettlementActionType;
  paymentMethod?: PaymentMethod;
  originalRemainingMAD: number;
  requestedAmountMAD: number;
  approvedAmountMAD?: number;
  status: CreditSettlementRequestStatus;
  note?: string;
  submittedBy: string;
  submittedRole: 'client' | 'barber' | 'caisse' | 'master';
  reviewerNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
  firestoreServerCreatedAt?: string;
}

export type CreditDisputeStatus = 'open' | 'reviewed' | 'resolved';

export interface CreditDisputeRecord {
  id: string;
  clientName: string;
  clientPhone: string;
  normalizedPhone: string;
  totalOwedSnapshotMAD: number;
  creditorSummary: string;
  message: string;
  targetBarberId?: string;
  status: CreditDisputeStatus;
  staffNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BarberDailyNote {
  id: string; // `${barberId}_${YYYY-MM-DD}`
  barberId: CaisseBarberId;
  barberName: string;
  date: string; // YYYY-MM-DD
  masterNote: string;
  masterUpdatedBy: string;
  masterUpdatedAt: string;
  barberReply?: string;
  barberRepliedBy?: string;
  barberRepliedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type CaisseEntryRequestKind = 'edit' | 'delete';
export type CaisseEntryRequestStatus = 'pending' | 'approved' | 'rejected';

export interface CaisseEntryChangeRequest {
  id: string;
  entryId: string;
  requestKind: CaisseEntryRequestKind;
  barberId: CaisseBarberId;
  barberName: string;
  entryDate: string;
  originalAmountMAD: number;
  originalType: CaisseEntryType;
  originalNote?: string;
  proposedAmountMAD?: number;
  proposedNote?: string;
  proposedBarberId?: CaisseBarberId;
  proposedBarberName?: string;
  proposedType?: CaisseEntryType;
  proposedPaymentMethod?: PaymentMethod;
  reason?: string;
  status: CaisseEntryRequestStatus;
  requestedByRole: StaffRole;
  requestedByName: string;
  reviewerNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
  firestoreServerCreatedAt?: string;
}

