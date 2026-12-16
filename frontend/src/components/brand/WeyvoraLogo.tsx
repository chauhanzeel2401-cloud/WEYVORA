/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  className?: string;
}

export const WeyvoraOrbitMark: React.FC<{ size?: number; className?: string }> = ({
  size = 36,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label="WEYVORA Transaction Orbit Mark"
    >
      {/* Outer subtle containment ring */}
      <circle
        cx="24"
        cy="24"
        r="22"
        stroke="#171717"
        strokeWidth="1.5"
        strokeOpacity="0.8"
      />

      {/* Atmospheric deep forest layer */}
      <circle
        cx="24"
        cy="24"
        r="18"
        fill="#06110C"
        stroke="#171717"
        strokeWidth="1"
      />

      {/* The Incomplete Financial Transaction Orbit with directional gap */}
      <path
        d="M24 6 A 18 18 0 1 1 7.2 30.5"
        stroke="#A31C18"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {/* Counter-orbital geometric arc */}
      <path
        d="M37 24 A 13 13 0 0 1 24 37"
        stroke="#A31C18"
        strokeWidth="1.75"
        strokeOpacity="0.4"
        strokeLinecap="round"
      />

      {/* Directional cut marker / tangential transit notch */}
      <line
        x1="24"
        y1="2"
        x2="24"
        y2="7"
        stroke="#A31C18"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Central Transaction Core with subtle crimson node */}
      <circle cx="24" cy="24" r="3.5" fill="#A31C18" />
      <circle cx="24" cy="24" r="6" stroke="#A31C18" strokeWidth="1" strokeOpacity="0.5" />
    </svg>
  );
};

export const WeyvoraLogo: React.FC<LogoProps> = ({
  size = 'md',
  showWordmark = true,
  className = '',
}) => {
  const pixelSizes = {
    sm: { mark: 26, text: 'text-sm tracking-wider' },
    md: { mark: 34, text: 'text-lg tracking-widest' },
    lg: { mark: 44, text: 'text-2xl tracking-widest' },
    xl: { mark: 56, text: 'text-3xl tracking-widest' },
  };

  const current = pixelSizes[size];

  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      <WeyvoraOrbitMark size={current.mark} />
      {showWordmark && (
        <div className="flex flex-col">
          <span className={`font-extrabold uppercase font-sans text-neutral-100 leading-none ${current.text}`}>
            WEYVORA
          </span>
          <span className="text-[10px] uppercase font-mono tracking-widest text-neutral-400 mt-0.5">
            STABLECOIN INFRASTRUCTURE
          </span>
        </div>
      )}
    </div>
  );
};
