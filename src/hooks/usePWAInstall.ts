import { useState, useEffect, useCallback } from 'react';
import { safeMatchMedia } from '../utils/safeBrowser';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isIOSSafari, setIsIOSSafari] = useState(false);
  const [isIOSInAppBrowser, setIsIOSInAppBrowser] = useState(false);
  const [isIOSNonSafari, setIsIOSNonSafari] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isStandalone =
      safeMatchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent || '';
    const platform = window.navigator.platform || '';
    const maxTouch = window.navigator.maxTouchPoints || 0;
    const isIOSDevice =
      (/iPad|iPhone|iPod/.test(ua) || (platform === 'MacIntel' && maxTouch > 1)) &&
      !(window as unknown as { MSStream?: unknown }).MSStream;
    setIsIOS(isIOSDevice);

    const inAppBrowser =
      isIOSDevice &&
      /Snapchat|Instagram|FBAN|FBAV|WhatsApp|musical_ly|BytedanceWebview|TTWebView|Line|Telegram/i.test(
        ua
      );
    setIsIOSInAppBrowser(inAppBrowser);

    const thirdPartyIOSBrowser =
      isIOSDevice && /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);

    const isSafariBrowser =
      isIOSDevice &&
      /Safari/i.test(ua) &&
      !thirdPartyIOSBrowser &&
      !inAppBrowser;
    setIsIOSSafari(isSafariBrowser);
    setIsIOSNonSafari(isIOSDevice && !isSafariBrowser);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    return outcome === 'accepted';
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isIOSSafari,
    isIOSInAppBrowser,
    isIOSNonSafari,
    promptInstall,
  };
}
