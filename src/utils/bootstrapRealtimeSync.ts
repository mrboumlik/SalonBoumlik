import { subscribeToBarberProfiles } from './barberProfileStore';
import { subscribeToBarberRoster } from './barberRosterStore';
import { subscribeToBarberSchedules } from './barberScheduleStore';
import { subscribeToBookings } from './bookingStore';
import {
  subscribeToBarberDailyNotes,
  subscribeToCaisseCycles,
  subscribeToCaisseEntries,
  subscribeToCaissePeriodReports,
  subscribeToCaisseSettings,
  subscribeToCaisseSettlements,
} from './caisseStore';
import {
  subscribeToCreditDisputes,
  subscribeToCreditSettlementRequests,
  subscribeToManualClientCredits,
} from './creditRegistryStore';
import { subscribeToBookingAndTrackingConfig } from './bookingTrackingStore';
import { subscribeToCrmClients } from './crmStore';
import { subscribeToLoyaltyConfig } from './loyaltyConfigStore';
import { subscribeToSalonRulesConfig } from './salonRulesConfig';
import { subscribeToSalonProfileSettings } from './salonSettingsStore';
import { subscribeToShiftRequests } from './shiftPlannerStore';
import { subscribeToShopPricingConfig } from './shopPricingStore';
import { subscribeToSiteBrandConfig } from './siteBrandStore';
import { subscribeToWaitlist } from './waitlistStore';

const noop = () => {};

/**
 * Keeps only public storefront configuration streams warm at the app root
 * (salon profile, pricing, barber roster, barber profiles, schedules, brand studio,
 * salon rules, loyalty config, and booking/tracking config),
 * avoiding eager client/financial ledger subscriptions on public page loads.
 */
export function bootstrapPublicRealtimeSync(): () => void {
  const unsubs: (() => void)[] = [
    subscribeToSalonProfileSettings(noop),
    subscribeToShopPricingConfig(noop),
    subscribeToBarberRoster(noop),
    subscribeToBarberProfiles(noop),
    subscribeToBarberSchedules(noop),
    subscribeToSiteBrandConfig(noop),
    subscribeToSalonRulesConfig(noop),
    subscribeToLoyaltyConfig(noop),
    subscribeToBookingAndTrackingConfig(noop),
  ];

  return () => {
    unsubs.forEach((unsub) => {
      try {
        unsub();
      } catch {
        // Ignore cleanup errors
      }
    });
  };
}

/**
 * Keeps staff/management operational & financial streams warm strictly after
 * an authenticated staff session is active in AdminDashboard.
 */
export function bootstrapStaffRealtimeSync(): () => void {
  const unsubs: (() => void)[] = [
    subscribeToBookings(noop),
    subscribeToCrmClients(noop),
    subscribeToCaisseEntries(noop),
    subscribeToCaisseSettings(noop),
    subscribeToCaisseSettlements(noop),
    subscribeToCaisseCycles(noop),
    subscribeToCaissePeriodReports(noop),
    subscribeToBarberDailyNotes(noop),
    subscribeToManualClientCredits(noop),
    subscribeToCreditDisputes(noop),
    subscribeToCreditSettlementRequests(noop),
    subscribeToWaitlist(noop),
    subscribeToShiftRequests(noop),
  ];

  return () => {
    unsubs.forEach((unsub) => {
      try {
        unsub();
      } catch {
        // Ignore cleanup errors
      }
    });
  };
}

export function bootstrapRealtimeSync(): () => void {
  const unsubPublic = bootstrapPublicRealtimeSync();
  const unsubStaff = bootstrapStaffRealtimeSync();
  return () => {
    unsubPublic();
    unsubStaff();
  };
}
