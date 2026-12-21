import React, { useState } from 'react';
import {
  Globe,
  Instagram,
  Facebook,
  Mail,
  MapPin,
  MessageCircle,
  Music2,
  Phone,
  Send,
  Star,
  Youtube,
  Linkedin,
} from 'lucide-react';
import type { QrPurposeKind } from './liveQrGenerator';

export type SocialPlatformKey =
  | 'instagram'
  | 'facebook'
  | 'whatsapp'
  | 'tiktok'
  | 'youtube'
  | 'snapchat'
  | 'x'
  | 'telegram'
  | 'linkedin'
  | 'threads'
  | 'maps'
  | 'review'
  | 'website'
  | 'phone'
  | 'email'
  | 'custom';

export interface SocialPlatformPreset {
  platform: SocialPlatformKey;
  label: string;
  labelAr: string;
  handlePlaceholder: string;
  urlPlaceholder: string;
  defaultHandle: string;
  defaultUrl: string;
  accentClass: string;
}

export const SOCIAL_PLATFORM_PRESETS: SocialPlatformPreset[] = [
  {
    platform: 'instagram',
    label: 'Instagram',
    labelAr: 'إنستغرام',
    handlePlaceholder: '@SalonBoumlik',
    urlPlaceholder: 'https://instagram.com/SalonBoumlik',
    defaultHandle: '@SalonBoumlik',
    defaultUrl: 'https://instagram.com/SalonBoumlik',
    accentClass: 'text-pink-600 dark:text-pink-400',
  },
  {
    platform: 'facebook',
    label: 'Facebook',
    labelAr: 'فيسبوك',
    handlePlaceholder: 'SalonBoumlik',
    urlPlaceholder: 'https://facebook.com/SalonBoumlik',
    defaultHandle: 'SalonBoumlik',
    defaultUrl: 'https://facebook.com/SalonBoumlik',
    accentClass: 'text-blue-600 dark:text-blue-400',
  },
  {
    platform: 'whatsapp',
    label: 'WhatsApp',
    labelAr: 'واتساب',
    handlePlaceholder: '+212 6 35 39 25 03',
    urlPlaceholder: 'https://wa.me/212635392503',
    defaultHandle: '+212 6 35 39 25 03',
    defaultUrl: 'https://wa.me/212635392503',
    accentClass: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    platform: 'tiktok',
    label: 'TikTok',
    labelAr: 'تيك توك',
    handlePlaceholder: '@SalonBoumlik',
    urlPlaceholder: 'https://www.tiktok.com/@SalonBoumlik',
    defaultHandle: '@SalonBoumlik',
    defaultUrl: 'https://www.tiktok.com/@SalonBoumlik',
    accentClass: 'text-slate-900 dark:text-white',
  },
  {
    platform: 'youtube',
    label: 'YouTube',
    labelAr: 'يوتيوب',
    handlePlaceholder: '@SalonBoumlik',
    urlPlaceholder: 'https://www.youtube.com/@SalonBoumlik',
    defaultHandle: '@SalonBoumlik',
    defaultUrl: 'https://www.youtube.com/@SalonBoumlik',
    accentClass: 'text-red-600 dark:text-red-400',
  },
  {
    platform: 'snapchat',
    label: 'Snapchat',
    labelAr: 'سناب شات',
    handlePlaceholder: 'SalonBoumlik',
    urlPlaceholder: 'https://www.snapchat.com/add/SalonBoumlik',
    defaultHandle: 'SalonBoumlik',
    defaultUrl: 'https://www.snapchat.com/add/SalonBoumlik',
    accentClass: 'text-amber-500 dark:text-yellow-300',
  },
  {
    platform: 'x',
    label: 'X / Twitter',
    labelAr: 'إكس (تويتر)',
    handlePlaceholder: '@SalonBoumlik',
    urlPlaceholder: 'https://x.com/SalonBoumlik',
    defaultHandle: '@SalonBoumlik',
    defaultUrl: 'https://x.com/SalonBoumlik',
    accentClass: 'text-slate-900 dark:text-white',
  },
  {
    platform: 'telegram',
    label: 'Telegram',
    labelAr: 'تيليغرام',
    handlePlaceholder: '@SalonBoumlik',
    urlPlaceholder: 'https://t.me/SalonBoumlik',
    defaultHandle: '@SalonBoumlik',
    defaultUrl: 'https://t.me/SalonBoumlik',
    accentClass: 'text-sky-600 dark:text-sky-400',
  },
  {
    platform: 'linkedin',
    label: 'LinkedIn',
    labelAr: 'لينكدإن',
    handlePlaceholder: 'SalonBoumlik',
    urlPlaceholder: 'https://www.linkedin.com/company/SalonBoumlik',
    defaultHandle: 'SalonBoumlik',
    defaultUrl: 'https://www.linkedin.com/company/SalonBoumlik',
    accentClass: 'text-blue-700 dark:text-blue-400',
  },
  {
    platform: 'threads',
    label: 'Threads',
    labelAr: 'ثريدز',
    handlePlaceholder: '@SalonBoumlik',
    urlPlaceholder: 'https://www.threads.net/@SalonBoumlik',
    defaultHandle: '@SalonBoumlik',
    defaultUrl: 'https://www.threads.net/@SalonBoumlik',
    accentClass: 'text-slate-900 dark:text-white',
  },
  {
    platform: 'maps',
    label: 'Google Maps',
    labelAr: 'خرائط Google',
    handlePlaceholder: 'SalonBoumlik',
    urlPlaceholder: 'https://maps.app.goo.gl/DEg2rsgzcdifzAPJ9?g_st=ac',
    defaultHandle: 'SalonBoumlik',
    defaultUrl: 'https://maps.app.goo.gl/DEg2rsgzcdifzAPJ9?g_st=ac',
    accentClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    platform: 'review',
    label: 'Google Review',
    labelAr: 'تقييم Google',
    handlePlaceholder: 'SalonBoumlik',
    urlPlaceholder: 'https://g.page/r/CZWdoYsTiwy_EAE/review',
    defaultHandle: 'SalonBoumlik',
    defaultUrl: 'https://g.page/r/CZWdoYsTiwy_EAE/review',
    accentClass: 'text-amber-500 dark:text-amber-400',
  },
  {
    platform: 'website',
    label: 'Website',
    labelAr: 'الموقع الإلكتروني',
    handlePlaceholder: 'SalonBoumlik',
    urlPlaceholder: 'https://www.salonboumlik.com',
    defaultHandle: 'SalonBoumlik',
    defaultUrl: 'https://www.salonboumlik.com',
    accentClass: 'text-amber-700 dark:text-amber-400',
  },
  {
    platform: 'phone',
    label: 'Phone',
    labelAr: 'الهاتف',
    handlePlaceholder: '+212 6 35 39 25 03',
    urlPlaceholder: 'tel:+212635392503',
    defaultHandle: '+212 6 35 39 25 03',
    defaultUrl: 'tel:+212635392503',
    accentClass: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    platform: 'email',
    label: 'Email',
    labelAr: 'البريد الإلكتروني',
    handlePlaceholder: 'MrBoumlik@gmail.com',
    urlPlaceholder: 'mailto:MrBoumlik@gmail.com',
    defaultHandle: 'MrBoumlik@gmail.com',
    defaultUrl: 'mailto:MrBoumlik@gmail.com',
    accentClass: 'text-slate-700 dark:text-zinc-300',
  },
  {
    platform: 'custom',
    label: 'Custom Link',
    labelAr: 'رابط مخصص',
    handlePlaceholder: 'SalonBoumlik',
    urlPlaceholder: 'https://www.salonboumlik.com',
    defaultHandle: 'SalonBoumlik',
    defaultUrl: 'https://www.salonboumlik.com',
    accentClass: 'text-amber-700 dark:text-amber-400',
  },
];

export function getSocialPlatformPreset(platform?: string): SocialPlatformPreset | undefined {
  const key = String(platform || '').trim().toLowerCase();
  return SOCIAL_PLATFORM_PRESETS.find((p) => p.platform === key);
}

export function isSafeSocialIconUrl(value?: string): boolean {
  const trimmed = String(value || '').trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (/^data:/i.test(trimmed)) return false;
  return trimmed.startsWith('/') || trimmed.startsWith('https://');
}

export function isSafeSocialHref(value?: string): boolean {
  const trimmed = String(value || '').trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (/^(?:data:|javascript:|vbscript:)/i.test(trimmed)) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('/')
  );
}

/**
 * Resolves any social/contact platform or URL into a canonical platform key
 * so icons, QR center badges, and A4 print menu vectors always stay matched.
 */
export function resolveSocialIconKind(
  platform?: string,
  url?: string
): SocialPlatformKey {
  const p = String(platform || '').trim().toLowerCase();
  const u = String(url || '').trim().toLowerCase();

  if (p === 'instagram' || p === 'ig' || u.includes('instagram.com') || u.includes('instagr.am')) {
    return 'instagram';
  }
  if (p === 'facebook' || p === 'fb' || u.includes('facebook.com') || u.includes('fb.com') || u.includes('fb.watch')) {
    return 'facebook';
  }
  if (p === 'whatsapp' || p === 'wa' || u.includes('wa.me') || u.includes('whatsapp.com')) {
    return 'whatsapp';
  }
  if (p === 'tiktok' || p === 'tt' || u.includes('tiktok.com')) {
    return 'tiktok';
  }
  if (p === 'youtube' || p === 'yt' || u.includes('youtube.com') || u.includes('youtu.be')) {
    return 'youtube';
  }
  if (p === 'snapchat' || p === 'snap' || u.includes('snapchat.com')) {
    return 'snapchat';
  }
  if (p === 'x' || p === 'twitter' || u.includes('twitter.com') || u.includes('://x.com')) {
    return 'x';
  }
  if (p === 'telegram' || p === 'tg' || u.includes('t.me/') || u.includes('telegram.me')) {
    return 'telegram';
  }
  if (p === 'linkedin' || u.includes('linkedin.com')) {
    return 'linkedin';
  }
  if (p === 'threads' || u.includes('threads.net')) {
    return 'threads';
  }
  if (p === 'review' || u.includes('/review') || u.includes('g.page/r/')) {
    return 'review';
  }
  if (
    p === 'maps' ||
    p === 'location' ||
    u.includes('maps.google') ||
    u.includes('maps.app.goo.gl') ||
    u.includes('goo.gl/maps') ||
    u.includes('google.com/maps')
  ) {
    return 'maps';
  }
  if (p === 'phone' || p === 'tel' || p === 'call' || u.startsWith('tel:')) {
    return 'phone';
  }
  if (p === 'email' || p === 'mail' || u.startsWith('mailto:')) {
    return 'email';
  }
  if (p === 'website' || p === 'web' || p === 'site') {
    return 'website';
  }
  if (u.startsWith('https://') || u.startsWith('http://')) {
    return 'website';
  }
  return 'custom';
}

export function getSocialMonogram(label?: string, platform?: string, url?: string): string {
  const source = String(label || platform || '').trim();
  const latin = source.replace(/[^a-zA-Z0-9\s]+/g, ' ').trim();
  if (latin) {
    const parts = latin.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  }
  const u = String(url || '')
    .replace(/^https?:\/\/(?:www\.)?/i, '')
    .replace(/[^a-zA-Z0-9]/g, '');
  if (u.length >= 2) return u.slice(0, 2).toUpperCase();
  const fallbackChars = source.replace(/\s+/g, '');
  return (fallbackChars.slice(0, 2) || 'LK').toUpperCase();
}

export function getSocialQrKind(platform?: string, url?: string): QrPurposeKind {
  const kind = resolveSocialIconKind(platform, url);
  if (
    kind === 'instagram' ||
    kind === 'facebook' ||
    kind === 'whatsapp' ||
    kind === 'tiktok' ||
    kind === 'youtube' ||
    kind === 'snapchat' ||
    kind === 'x' ||
    kind === 'telegram' ||
    kind === 'linkedin' ||
    kind === 'threads' ||
    kind === 'maps' ||
    kind === 'review' ||
    kind === 'website' ||
    kind === 'phone' ||
    kind === 'email'
  ) {
    return kind;
  }
  return 'custom';
}

interface ResolvedSocialSvgProps {
  kind: SocialPlatformKey;
  className: string;
  label?: string;
  platform?: string;
  url?: string;
}

const ResolvedSocialSvg: React.FC<ResolvedSocialSvgProps> = ({
  kind,
  className,
  label,
  platform,
  url,
}) => {
  switch (kind) {
    case 'instagram':
      return <Instagram className={className} />;
    case 'facebook':
      return <Facebook className={className} />;
    case 'whatsapp':
      return <MessageCircle className={className} />;
    case 'tiktok':
      return <Music2 className={className} />;
    case 'youtube':
      return <Youtube className={className} />;
    case 'linkedin':
      return <Linkedin className={className} />;
    case 'telegram':
      return <Send className={className} />;
    case 'maps':
      return <MapPin className={className} />;
    case 'review':
      return <Star className={className} />;
    case 'phone':
      return <Phone className={className} />;
    case 'email':
      return <Mail className={className} />;
    case 'website':
      return <Globe className={className} />;
    case 'x':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className={className}
          aria-hidden="true"
        >
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'snapchat':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M12 3c-2.8 0-4.8 2.1-4.8 5.2v2.1c0 .5-.4.8-.9.8-.5 0-.8.3-.8.7 0 .5.6.8 1.2 1-.2 1.8-1.4 3.3-3.2 3.9-.3.1-.5.4-.4.7.1.3.4.5.8.6 1 .2 1.6.6 1.8 1.1.1.3.4.5.8.4.8-.1 1.6-.1 2.4.4.8.5 1.8 1.1 3.1 1.1s2.3-.6 3.1-1.1c.8-.5 1.6-.5 2.4-.4.4.1.7-.1.8-.4.2-.5.8-.9 1.8-1.1.4-.1.7-.3.8-.6.1-.3-.1-.6-.4-.7-1.8-.6-3-2.1-3.2-3.9.6-.2 1.2-.5 1.2-1 0-.4-.3-.7-.8-.7-.5 0-.9-.3-.9-.8V8.2C16.8 5.1 14.8 3 12 3Z" />
        </svg>
      );
    case 'threads':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M15.2 11.4c-.3-2.3-1.8-3.6-4.1-3.6-1.9 0-3.3 1-3.8 2.4" />
          <path d="M15.3 11.8c.2 2.9-1.2 4.8-3.8 4.8-2.2 0-3.4-1.3-3.4-2.8 0-1.6 1.4-2.6 3.6-2.6 2.1 0 3.7.8 4.1 2.4" />
        </svg>
      );
    default: {
      const mono = getSocialMonogram(label, platform, url);
      return (
        <span
          className={`inline-flex items-center justify-center rounded-md border border-current/35 bg-current/10 font-black leading-none text-[9px] px-0.5 ${className}`}
          aria-hidden="true"
        >
          {mono}
        </span>
      );
    }
  }
};

interface SocialIconRendererProps {
  platform?: string;
  url?: string;
  iconUrl?: string;
  label?: string;
  className?: string;
}

const SocialIconRenderer: React.FC<SocialIconRendererProps> = ({
  platform,
  url,
  iconUrl,
  label,
  className = 'w-4 h-4',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const safeUrl = isSafeSocialIconUrl(iconUrl) ? String(iconUrl).trim() : '';
  const kind = resolveSocialIconKind(platform, url);

  if (safeUrl && !imgFailed) {
    return (
      <img
        src={safeUrl}
        alt=""
        aria-hidden="true"
        onError={() => setImgFailed(true)}
        className={`${className} object-contain shrink-0 rounded-[3px] select-none`}
      />
    );
  }

  return (
    <ResolvedSocialSvg
      kind={kind}
      className={`${className} shrink-0`}
      label={label}
      platform={platform}
      url={url}
    />
  );
};

/**
 * Unified helper returning a crisp, theme-matched icon or monogram badge
 * for any social/contact platform, with safe custom iconUrl fallback.
 */
export function resolveSocialIcon(
  platform?: string,
  url?: string,
  iconUrl?: string,
  options?: { className?: string; label?: string }
): React.ReactElement {
  return (
    <SocialIconRenderer
      platform={platform}
      url={url}
      iconUrl={iconUrl}
      label={options?.label}
      className={options?.className || 'w-4 h-4 shrink-0'}
    />
  );
}
