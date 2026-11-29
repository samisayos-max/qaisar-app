import React, { useState } from 'react';

interface UfoIconProps {
  className?: string;
}

export function UfoSaucerIcon({ className = 'h-5 w-5' }: UfoIconProps) {
  return (
    <svg
      viewBox="0 0 36 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Upper cupola dome */}
      <path
        d="M11 10.5C11.7 6.8 14.4 4.5 18 4.5C21.6 4.5 24.3 6.8 25 10.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      {/* Main saucer disc */}
      <ellipse
        cx="18"
        cy="12.5"
        rx="15"
        ry="4"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      {/* Subtle bottom rim */}
      <path
        d="M12 16.2C13.7 17.3 15.8 17.8 18 17.8C20.2 17.8 22.3 17.3 24 16.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Cabin windows */}
      <circle cx="13.5" cy="12.5" r="1" fill="currentColor" />
      <circle cx="18" cy="12.5" r="1" fill="currentColor" />
      <circle cx="22.5" cy="12.5" r="1" fill="currentColor" />
    </svg>
  );
}

export function CaesarCrestSvg({ className = 'h-9 w-9' }: UfoIconProps) {
  return (
    <svg
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="caesarSvgBg" cx="50%" cy="38%" r="70%">
          <stop offset="0%" stopColor="#0B274F" />
          <stop offset="55%" stopColor="#05132B" />
          <stop offset="100%" stopColor="#01081A" />
        </radialGradient>
        <linearGradient id="caesarSvgGoldLight" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF3B0" />
          <stop offset="48%" stopColor="#E5B95C" />
          <stop offset="100%" stopColor="#9A6B19" />
        </linearGradient>
        <linearGradient id="caesarSvgGoldDark" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#D4A449" />
          <stop offset="100%" stopColor="#6B470D" />
        </linearGradient>
        <linearGradient id="caesarSvgCyan" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#BAE6FD" />
          <stop offset="50%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="28" fill="url(#caesarSvgBg)" />
      <path d="M23 76 C 14 60, 38 35, 76 28 C 98 24, 111 32, 108 45" stroke="url(#caesarSvgCyan)" strokeWidth="3.2" strokeLinecap="round" opacity="0.88" />
      <path d="M20 79 C 10 60, 37 31, 78 24 C 102 20, 115 30, 111 46" stroke="url(#caesarSvgGoldLight)" strokeWidth="4.2" strokeLinecap="round" opacity="0.92" />
      <path d="M40 66 H88 C86 84, 77 96, 64 103 C51 96, 42 84, 40 66 Z" fill="#0C1C33" stroke="url(#caesarSvgGoldLight)" strokeWidth="3" strokeLinejoin="round" />
      <polygon points="44,58 49,38 56,56" fill="url(#caesarSvgGoldDark)" />
      <polygon points="84,58 79,38 72,56" fill="url(#caesarSvgGoldDark)" />
      <polygon points="34,34 50,51 64,23 64,63 39,63" fill="url(#caesarSvgGoldLight)" strokeLinejoin="round" />
      <polygon points="94,34 78,51 64,23 64,63 89,63" fill="url(#caesarSvgGoldDark)" strokeLinejoin="round" />
      <polyline points="36,37 50,53 64,27 78,53 92,37" stroke="url(#caesarSvgCyan)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21 77 C 28 93, 66 86, 94 64 C 109 52, 114 40, 108 33" stroke="url(#caesarSvgCyan)" strokeWidth="5.5" strokeLinecap="round" opacity="0.92" />
      <path d="M19 80 C 28 97, 68 90, 97 67 C 113 54, 118 40, 110 31" stroke="url(#caesarSvgGoldLight)" strokeWidth="6.5" strokeLinecap="round" />
    </svg>
  );
}

export function CaesarBrandMark({ className = 'h-9 w-9' }: UfoIconProps) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return <CaesarCrestSvg className={`${className} rounded-xl shadow-[0_2px_12px_rgba(245,196,81,0.28)]`} />;
  }

  return (
    <span className={`relative inline-flex shrink-0 overflow-hidden rounded-xl border border-amber-300/45 bg-[#01081A] shadow-[0_2px_14px_rgba(56,189,248,0.25),0_0_12px_rgba(245,196,81,0.18)] ${className}`}>
      <img
        src="/src/assets/images/caesar_sovereign_icon_1795548525684.jpg"
        alt="شعار منصة قيصر"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="h-full w-full object-cover scale-110"
      />
    </span>
  );
}

export function SkyAtmosphereBackdrop() {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-gradient-to-b from-[#0E447A] via-[#0B3059] to-[#082242]"
    >
      {/* Photorealistic sunlit sci-fi orbital stratosphere & UFO horizon */}
      {!imgError && (
        <img
          src="/src/assets/images/scifi_sky_backdrop_1795392568851.jpg"
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover object-center opacity-85 brightness-110 saturate-115"
        />
      )}

      {/* Radiant azure daylight bloom from orbital horizon */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 55% at 62% 18%, rgba(125, 211, 252, 0.24), rgba(56, 189, 248, 0.10) 48%, rgba(8, 34, 66, 0.0) 80%)',
        }}
      />

      {/* Measured atmospheric contrast veil preserving sky luminosity and readable UI glass contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(12, 56, 102, 0.14) 0%, rgba(10, 44, 84, 0.30) 52%, rgba(7, 29, 58, 0.54) 100%)',
        }}
      />

      {/* Delicate architectural orbital trajectory arc */}
      <svg
        viewBox="0 0 1440 500"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute top-0 inset-x-0 w-full h-auto opacity-[0.16]"
      >
        <path
          d="M-120 340C280 120 1160 120 1560 340"
          stroke="url(#orbitalTrajectoryGrad)"
          strokeWidth="1.25"
          strokeDasharray="6 8"
        />
        <defs>
          <linearGradient id="orbitalTrajectoryGrad" x1="0" y1="220" x2="1440" y2="220" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0" />
            <stop offset="50%" stopColor="#E0F2FE" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      {/* Subtle hovering foreground UFO accent drifting across the bright stratosphere */}
      <svg
        viewBox="0 0 180 80"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="ufo-drift-slow hidden sm:block absolute top-28 left-[5%] w-32 text-[#E0F2FE] opacity-[0.18]"
      >
        <path
          d="M62 34C66 20 77 12 90 12C103 12 114 20 118 34"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        <ellipse
          cx="90"
          cy="40"
          rx="74"
          ry="14"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        <path d="M64 52L46 76H134L116 52" fill="url(#ufoBackdropBeam)" />
        <defs>
          <linearGradient id="ufoBackdropBeam" x1="90" y1="52" x2="90" y2="76" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}
