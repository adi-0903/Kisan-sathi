import React from 'react';

export function KisanEmblem({ size = 64, className = '' }: { size?: number; className?: string }) {
  return (
    <div
      className={`relative shrink-0 flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src="/images/logo.png"
        alt="Kisan Saathi Logo"
        className="w-full h-full object-contain select-none drop-shadow-[0_4px_14px_rgba(253,224,71,0.28)]"
      />
    </div>
  );
}

export function CornerLeaves({ side = 'right', className = '' }: { side?: 'left' | 'right'; className?: string }) {
  return (
    <svg
      viewBox="0 0 110 90"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`pointer-events-none select-none ${side === 'left' ? '-scale-x-100' : ''} ${className}`}
    >
      <defs>
        <linearGradient id={`leafGrad_${side}`} x1="0" y1="0" x2="100" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#84CC16" />
          <stop offset="60%" stopColor="#16A34A" />
          <stop offset="100%" stopColor="#064E3B" />
        </linearGradient>
      </defs>
      <path d="M110 85 C78 82, 58 64, 52 38 C76 42, 98 58, 110 85 Z" fill={`url(#leafGrad_${side})`} opacity="0.95" />
      <path d="M108 78 C84 56, 78 30, 88 8 C102 26, 110 52, 108 78 Z" fill="#4ADE80" opacity="0.8" />
      <path d="M104 86 C72 86, 40 78, 14 64 C38 56, 74 62, 104 86 Z" fill="#15803D" opacity="0.85" />
      <path d="M106 82 Q78 64 56 42" stroke="#D9F99D" strokeWidth="1.2" opacity="0.65" />
      <path d="M106 76 Q92 48 89 14" stroke="#ECFCCB" strokeWidth="1" opacity="0.6" />
    </svg>
  );
}

export function GoldenWaveDivider() {
  return (
    <div className="relative w-full overflow-hidden leading-none -mt-1">
      <svg
        viewBox="0 0 420 40"
        preserveAspectRatio="none"
        className="w-full h-6 sm:h-7 block"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="ksGoldWave" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#84CC16" />
            <stop offset="35%" stopColor="#F59E0B" />
            <stop offset="70%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#65A30D" />
          </linearGradient>
        </defs>
        <path
          d="M0 8 Q105 40 215 16 T420 22 L420 40 L0 40 Z"
          fill="url(#ksGoldWave)"
        />
        <path
          d="M0 16 Q110 42 225 20 T420 26 L420 40 L0 40 Z"
          className="fill-[#FCFDF8] dark:fill-[#0B1712]"
        />
      </svg>
    </div>
  );
}

export function FarmerIllustration({ className = '' }: { className?: string }) {
  return (
    <img
      src="/images/role-farmer.png"
      alt="Farmer"
      className={`object-contain object-bottom select-none pointer-events-none ${className}`}
    />
  );
}

export function ConsumerIllustration({ className = '' }: { className?: string }) {
  return (
    <img
      src="/images/role-consumer.png"
      alt="Consumer"
      className={`object-contain object-bottom select-none pointer-events-none ${className}`}
    />
  );
}

export function HillsTractorFooter({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={`relative w-full overflow-hidden pointer-events-none select-none ${className}`}>
      <svg
        viewBox="0 0 420 130"
        preserveAspectRatio="xMidYMax slice"
        className={`w-full block ${compact ? 'h-14 sm:h-16' : 'h-20 sm:h-24'}`}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="ftSkyGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FCFDF8" stopOpacity="0" />
            <stop offset="55%" stopColor="#FEF3C7" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FDE68A" stopOpacity="0.45" />
          </linearGradient>
          <radialGradient id="ftSun" cx="50%" cy="62%" r="35%">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ftHill1" x1="0" y1="60" x2="0" y2="130" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#86EFAC" />
            <stop offset="100%" stopColor="#4D7C0F" />
          </linearGradient>
          <linearGradient id="ftHill2" x1="0" y1="78" x2="0" y2="130" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4ADE80" />
            <stop offset="100%" stopColor="#166534" />
          </linearGradient>
          <linearGradient id="ftHill3" x1="0" y1="96" x2="0" y2="130" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#16A34A" />
            <stop offset="100%" stopColor="#052E16" />
          </linearGradient>
          <linearGradient id="ftRibbon" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#FDE047" />
          </linearGradient>
        </defs>

        <rect width="420" height="130" fill="url(#ftSkyGlow)" />
        <ellipse cx="220" cy="76" rx="140" ry="48" fill="url(#ftSun)" />

        {/* Distant hazy hills */}
        <path d="M0 78 Q70 50 160 72 T340 66 Q385 60 420 74 L420 130 L0 130 Z" fill="#BBF7D0" opacity="0.6" />
        <path d="M0 84 Q100 58 210 80 T420 72 L420 130 L0 130 Z" fill="url(#ftHill1)" opacity="0.78" />

        {/* Trees on the left */}
        <g transform="translate(26, 62)">
          <rect x="16" y="24" width="5" height="18" rx="1.5" fill="#78350F" />
          <circle cx="18" cy="18" r="14" fill="#166534" />
          <circle cx="12" cy="15" r="10" fill="#15803D" />
          <circle cx="24" cy="14" r="9" fill="#22C55E" opacity="0.85" />
        </g>
        <g transform="translate(62, 74)">
          <rect x="8" y="14" width="3" height="10" fill="#78350F" />
          <circle cx="9.5" cy="10" r="8" fill="#15803D" />
          <circle cx="6" cy="8" r="5.5" fill="#4ADE80" opacity="0.7" />
        </g>

        {/* Mid rolling green hill */}
        <path d="M0 96 Q120 74 260 98 T420 88 L420 130 L0 130 Z" fill="url(#ftHill2)" />

        {/* Tiny green tractor on right */}
        <g transform="translate(302, 77)">
          {/* Exhaust */}
          <rect x="10" y="0" width="2" height="8" rx="0.8" fill="#052E16" />
          {/* Body */}
          <rect x="4" y="6" width="19" height="9" rx="2" fill="#065F46" />
          {/* Cab */}
          <rect x="19" y="1" width="11" height="11" rx="2" fill="#047857" />
          <rect x="21" y="3" width="7" height="5" rx="1" fill="#DCFCE7" />
          {/* Wheels */}
          <circle cx="8" cy="16" r="4.2" fill="#052E16" stroke="#86EFAC" strokeWidth="1.2" />
          <circle cx="26" cy="14.5" r="6.2" fill="#052E16" stroke="#FDE047" strokeWidth="1.4" />
          <circle cx="26" cy="14.5" r="2.2" fill="#FDE047" />
        </g>

        {/* Foreground rows */}
        <path d="M0 108 Q150 92 310 112 T420 102 L420 130 L0 130 Z" fill="url(#ftHill3)" />
        <path d="M24 128 Q160 108 320 126" stroke="#86EFAC" strokeWidth="1.2" opacity="0.28" fill="none" />
        <path d="M120 130 Q260 112 410 124" stroke="#FDE047" strokeWidth="1" opacity="0.22" fill="none" />

        {/* Signature gold corner ribbon bottom-right */}
        <path d="M285 130 Q365 124 420 96 L420 110 Q370 130 305 130 Z" fill="url(#ftRibbon)" />
        <path d="M315 130 Q378 126 420 108 L420 130 Z" fill="#05291A" />
      </svg>
    </div>
  );
}

export function SplashFarmScene({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 420 340"
      preserveAspectRatio="xMidYMax slice"
      className={`w-full block ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <radialGradient id="spSun" cx="56%" cy="38%" r="44%">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="22%" stopColor="#FDE047" />
          <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#05291A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="spField1" x1="0" y1="130" x2="0" y2="340" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A3E635" />
          <stop offset="45%" stopColor="#16A34A" />
          <stop offset="100%" stopColor="#05291A" />
        </linearGradient>
        <linearGradient id="spField2" x1="0" y1="185" x2="0" y2="340" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4ADE80" />
          <stop offset="60%" stopColor="#047857" />
          <stop offset="100%" stopColor="#021810" />
        </linearGradient>
        <linearGradient id="spGoldArc" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="65%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#84CC16" />
        </linearGradient>
      </defs>

      {/* Sunrise glow */}
      <rect width="420" height="240" fill="url(#spSun)" />
      <circle cx="235" cy="128" r="24" fill="#FEF9C3" opacity="0.95" />

      {/* Distant tree line & rustic hut */}
      <path d="M0 156 Q80 120 180 144 T370 138 Q400 135 420 148 L420 220 L0 220 Z" fill="#166534" opacity="0.7" />
      <g transform="translate(308, 128)">
        <rect x="0" y="10" width="28" height="16" fill="#B45309" opacity="0.9" />
        <polygon points="-5,12 14,-2 33,12" fill="#78350F" />
        <rect x="10" y="16" width="7" height="10" fill="#FEF08A" opacity="0.75" />
      </g>

      {/* Sunlit fields */}
      <path d="M0 162 Q120 138 250 156 T420 146 L420 340 L0 340 Z" fill="url(#spField1)" />
      <path d="M0 202 Q160 170 420 206 L420 340 L0 340 Z" fill="url(#spField2)" />

      {/* Perspective crop rows */}
      <g stroke="#DCFCE7" strokeWidth="1.5" opacity="0.22">
        <line x1="230" y1="152" x2="20" y2="330" />
        <line x1="238" y1="153" x2="115" y2="335" />
        <line x1="246" y1="154" x2="225" y2="340" />
        <line x1="254" y1="154" x2="345" y2="338" />
        <line x1="262" y1="154" x2="420" y2="295" />
      </g>

      {/* Farmer silhouette looking toward sunrise */}
      <g transform="translate(66, 130)">
        {/* Back/Kurta */}
        <path d="M18 190 C14 140, 20 88, 38 78 C58 68, 86 72, 98 92 C110 112, 114 148, 108 192 Z" fill="#F1F5F9" />
        <path d="M36 84 C26 112, 26 150, 34 190" stroke="#CBD5E1" strokeWidth="2.5" opacity="0.7" />
        <path d="M62 76 C60 118, 66 152, 74 188" stroke="#CBD5E1" strokeWidth="2" opacity="0.6" />
        <path d="M88 94 C98 118, 100 148, 94 184" stroke="#E2E8F0" strokeWidth="2" opacity="0.65" />
        {/* Warm rim light on right shoulder */}
        <path d="M82 74 C98 84, 108 104, 111 132" stroke="#FDE047" strokeWidth="3.5" strokeLinecap="round" opacity="0.7" fill="none" />
        {/* Wooden staff */}
        <rect x="108" y="96" width="8" height="86" rx="4" transform="rotate(8 108 96)" fill="#92400E" />
        {/* Neck */}
        <rect x="52" y="64" width="22" height="18" rx="6" fill="#A1623B" />
        {/* Turban */}
        <ellipse cx="64" cy="40" rx="30" ry="26" fill="#FEF9C3" stroke="#E2E8F0" strokeWidth="1.5" />
        <path d="M36 38 Q64 14 92 38" stroke="#CBD5E1" strokeWidth="2" fill="none" />
        <path d="M38 48 Q64 26 90 48" stroke="#CBD5E1" strokeWidth="2" fill="none" />
        <path d="M40 28 Q68 20 92 34" stroke="#FDE68A" strokeWidth="2.5" fill="none" opacity="0.6" />
      </g>

      {/* Lush foreground leaves */}
      <g opacity="0.92">
        <path d="M275 300 C295 235, 345 205, 405 220 C365 255, 325 278, 275 300 Z" fill="#15803D" />
        <path d="M300 305 C330 250, 380 228, 420 248 L420 315 Z" fill="#22C55E" opacity="0.85" />
        <path d="M250 310 C258 262, 285 232, 320 225 C306 258, 284 286, 250 310 Z" fill="#166534" />
      </g>

      {/* Signature curved emerald & gold bottom ribbon */}
      <path d="M0 246 Q115 288 260 330 L0 330 Z" fill="url(#spGoldArc)" />
      <path d="M0 264 Q105 300 225 340 L0 340 Z" fill="#05291A" />
      <rect y="330" width="420" height="12" fill="#02150D" />
    </svg>
  );
}
