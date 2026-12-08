import type { BeforeSendEvent } from '@vercel/analytics/react';
import { safeMatchMedia } from './safeBrowser';
import { Language } from '../types';

export const GTM_CONTAINER_ID = 'GTM-MM52NBXL';
export const DEFAULT_GA4_MEASUREMENT_ID = 'G-PPCC1MLHKN';

const PRIVATE_PATH_REGEX =
  /^\/(?:admin|private|internal|staff|barber|caisse|security|pin|biometric)(?:\/|$)/i;

const COMPLETE_GA4_ID_REGEX = /^G-[A-Z0-9]{10}$/i;

let gaScriptInjected = false;

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown> | IArguments | unknown[]>;
    gtag?: (...args: unknown[]) => void;
  }
}

export function isPrivateAnalyticsPath(pathname: string): boolean {
  const cleanPath = (pathname || '/').trim() || '/';
  return PRIVATE_PATH_REGEX.test(cleanPath);
}

export function getConfiguredGaMeasurementId(): string | null {
  try {
    const raw = (import.meta.env.VITE_GA_MEASUREMENT_ID || DEFAULT_GA4_MEASUREMENT_ID || '').trim();
    if (!raw || !COMPLETE_GA4_ID_REGEX.test(raw)) {
      return null;
    }
    return raw.toUpperCase();
  } catch {
    return DEFAULT_GA4_MEASUREMENT_ID;
  }
}

export function ensureAnalyticsBootstrapped(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      window.dataLayer = window.dataLayer || [];
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer.push(arguments);
    };
  }

  const gaId = getConfiguredGaMeasurementId();
  if (!gaId || gaScriptInjected) {
    return;
  }

  gaScriptInjected = true;
  if (!document.querySelector(`script[src*="googletagmanager.com/gtag/js?id=${gaId}"]`)) {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${gaId}`;
    document.head.appendChild(script);
  }
  window.gtag('js', new Date());
  window.gtag('config', gaId, { send_page_view: false });
}

function resolveTrafficSourceLabel(): string {
  if (typeof window === 'undefined') return 'direct';
  try {
    const params = new URLSearchParams(window.location.search || '');
    const utmSource = (params.get('utm_source') || '').trim();
    if (utmSource) return utmSource;

    const qrParam = (params.get('source') || params.get('src') || '').trim();
    if (qrParam) return qrParam;

    const ref = typeof document !== 'undefined' ? (document.referrer || '').toLowerCase() : '';
    if (!ref) return 'direct';
    if (ref.includes('whatsapp.com') || ref.includes('wa.me')) return 'whatsapp';
    if (ref.includes('instagram.com')) return 'instagram';
    if (ref.includes('facebook.com') || ref.includes('fb.com')) return 'facebook';
    if (ref.includes('google.')) return 'google_search';
    return 'referral';
  } catch {
    return 'direct';
  }
}

export function trackSpaPageView(params: {
  pathname: string;
  title: string;
  lang: Language;
  viewName?: string;
}): void {
  if (typeof window === 'undefined') return;
  if (isPrivateAnalyticsPath(params.pathname)) {
    return;
  }

  ensureAnalyticsBootstrapped();

  const isStandaloneApp =
    safeMatchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  const search = window.location.search || '';
  const sanitizedSearch = search.length > 240 ? '' : search;
  const pagePath = `${params.pathname || '/'}${sanitizedSearch}`;
  const pageLocation = `${window.location.origin}${pagePath}`;
  const trafficSource = resolveTrafficSourceLabel();

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: 'page_view',
    page_path: pagePath,
    page_title: params.title,
    page_location: pageLocation,
    app_language: params.lang,
    app_view: params.viewName || 'storefront',
    traffic_source_hint: trafficSource,
    is_standalone_pwa: isStandaloneApp,
    gtm_container_id: GTM_CONTAINER_ID,
  });

  const gaId = getConfiguredGaMeasurementId();
  if (gaId && typeof window.gtag === 'function') {
    window.gtag('event', 'page_view', {
      page_title: params.title,
      page_location: pageLocation,
      page_path: pagePath,
      app_language: params.lang,
      is_standalone_pwa: isStandaloneApp,
    });
  }
}

export function shouldSendVercelAnalyticsEvent(
  event: BeforeSendEvent
): BeforeSendEvent | null {
  try {
    const parsed = new URL(event.url, 'https://www.salonboumlik.com');
    if (isPrivateAnalyticsPath(parsed.pathname)) {
      return null;
    }
    if ((parsed.hash || '').toLowerCase().includes('admin')) {
      return null;
    }
  } catch {
    if (String(event.url || '').toLowerCase().includes('/admin')) {
      return null;
    }
  }
  return event;
}
