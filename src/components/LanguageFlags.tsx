import React from 'react';
import { Language } from '../types';

export const FlagIcon: React.FC<{ lang: Language; className?: string }> = ({ lang, className = 'w-5 h-3.5' }) => {
  switch (lang) {
    case 'ar':
      // Official Flag of Morocco (Red with green pentagram star)
      return (
        <svg 
          viewBox="0 0 900 600" 
          className={`inline-block rounded-xs shadow-xs object-cover flex-shrink-0 ${className}`}
          aria-label="Drapeau du Maroc"
        >
          <rect width="900" height="600" fill="#c1272d" />
          <polygon
            points="450,195 479,285 574,285 497,341 526,431 450,375 374,431 403,341 326,285 421,285"
            fill="none"
            stroke="#006233"
            strokeWidth="16"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'amz':
      // Official Amazigh Flag (Blue, Green, Yellow horizontal tricolor with central red Tifinagh Yaz ⵣ)
      return (
        <svg 
          viewBox="0 0 900 600" 
          className={`inline-block rounded-xs shadow-xs object-cover flex-shrink-0 ${className}`}
          aria-label="Drapeau Amazigh"
        >
          {/* Blue Stripe (Mediterranean / Atlantic) */}
          <rect width="900" height="200" y="0" fill="#0080FF" />
          {/* Green Stripe (Nature / Atlas Mountains) */}
          <rect width="900" height="200" y="200" fill="#00AA33" />
          {/* Yellow Stripe (Sahara Sands) */}
          <rect width="900" height="200" y="400" fill="#FFD700" />
          {/* Red Yaz symbol ⵣ (Free man / Aza) */}
          <g transform="translate(450, 300) scale(1.15)">
            {/* Center vertical pillar */}
            <path
              d="M -6,-115 L 6,-115 L 6,115 L -6,115 Z"
              fill="#E60000"
            />
            {/* Left curved arm */}
            <path
              d="M -75,-90 C -25,-90 -20,-30 -20,0 C -20,30 -25,90 -75,90"
              fill="none"
              stroke="#E60000"
              strokeWidth="20"
              strokeLinecap="round"
            />
            {/* Right curved arm */}
            <path
              d="M 75,-90 C 25,-90 20,-30 20,0 C 20,30 25,90 75,90"
              fill="none"
              stroke="#E60000"
              strokeWidth="20"
              strokeLinecap="round"
            />
          </g>
        </svg>
      );

    case 'fr':
      // Flag of France (Blue, White, Red vertical tricolor)
      return (
        <svg 
          viewBox="0 0 900 600" 
          className={`inline-block rounded-xs shadow-xs object-cover flex-shrink-0 ${className}`}
          aria-label="Drapeau de la France"
        >
          <rect width="300" height="600" x="0" fill="#002654" />
          <rect width="300" height="600" x="300" fill="#FFFFFF" />
          <rect width="300" height="600" x="600" fill="#CE1126" />
        </svg>
      );

    case 'en':
      // Flag of the United Kingdom (Union Jack)
      return (
        <svg 
          viewBox="0 0 60 30" 
          className={`inline-block rounded-xs shadow-xs object-cover flex-shrink-0 ${className}`}
          aria-label="Flag of the United Kingdom"
        >
          <clipPath id="s">
            <path d="M0,0 v30 h60 v-30 z"/>
          </clipPath>
          <clipPath id="t">
            <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z"/>
          </clipPath>
          <g clipPath="url(#s)">
            <path d="M0,0 v30 h60 v-30 z" fill="#012169"/>
            <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6"/>
            <path d="M0,0 L60,30 M60,0 L0,30" clipPath="url(#t)" stroke="#C8102E" strokeWidth="4"/>
            <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10"/>
            <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6"/>
          </g>
        </svg>
      );

    case 'es':
      // Flag of Spain (Red, Yellow, Red horizontal stripes with 1:2:1 proportion)
      return (
        <svg 
          viewBox="0 0 750 500" 
          className={`inline-block rounded-xs shadow-xs object-cover flex-shrink-0 ${className}`}
          aria-label="Bandera de España"
        >
          <rect width="750" height="500" fill="#AA151B" />
          <rect width="750" height="250" y="125" fill="#F1BF00" />
        </svg>
      );

    case 'zh':
      // Flag of China (Red field with golden stars)
      return (
        <svg
          viewBox="0 0 900 600"
          className={`inline-block rounded-xs shadow-xs object-cover flex-shrink-0 ${className}`}
          aria-label="Flag of China"
        >
          <rect width="900" height="600" fill="#DE2910" />
          <polygon points="150,70 169,128 230,128 180,164 199,222 150,186 101,222 120,164 70,128 131,128" fill="#FFDE00" />
          <circle cx="290" cy="75" r="24" fill="#FFDE00" />
          <circle cx="335" cy="130" r="24" fill="#FFDE00" />
          <circle cx="335" cy="200" r="24" fill="#FFDE00" />
          <circle cx="290" cy="255" r="24" fill="#FFDE00" />
        </svg>
      );

    case 'pt':
      // Flag of Portugal (Green and Red vertical bicolor with golden armillary emblem)
      return (
        <svg
          viewBox="0 0 900 600"
          className={`inline-block rounded-xs shadow-xs object-cover flex-shrink-0 ${className}`}
          aria-label="Bandeira de Portugal"
        >
          <rect width="360" height="600" x="0" fill="#006600" />
          <rect width="540" height="600" x="360" fill="#FF0000" />
          <circle cx="360" cy="300" r="95" fill="#FFCC00" />
          <rect x="320" y="255" width="80" height="90" rx="14" fill="#FFFFFF" stroke="#003399" strokeWidth="14" />
        </svg>
      );

    case 'de':
      // Flag of Germany (Black, Red, Gold horizontal tricolor)
      return (
        <svg
          viewBox="0 0 900 600"
          className={`inline-block rounded-xs shadow-xs object-cover flex-shrink-0 ${className}`}
          aria-label="Flagge Deutschlands"
        >
          <rect width="900" height="200" y="0" fill="#000000" />
          <rect width="900" height="200" y="200" fill="#DD0000" />
          <rect width="900" height="200" y="400" fill="#FFCE00" />
        </svg>
      );

    case 'hi':
      // Flag of India (Saffron, White, Green horizontal tricolor with Ashoka Chakra)
      return (
        <svg
          viewBox="0 0 900 600"
          className={`inline-block rounded-xs shadow-xs object-cover flex-shrink-0 ${className}`}
          aria-label="Flag of India"
        >
          <rect width="900" height="200" y="0" fill="#FF9933" />
          <rect width="900" height="200" y="200" fill="#FFFFFF" />
          <rect width="900" height="200" y="400" fill="#138808" />
          <circle cx="450" cy="300" r="65" fill="none" stroke="#000080" strokeWidth="18" />
        </svg>
      );
  }
};
