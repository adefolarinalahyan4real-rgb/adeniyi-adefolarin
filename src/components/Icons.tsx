export function BrandLogoSvg() {
  return (
    <svg
      viewBox="0 0 460 110"
      className="w-full max-w-[420px] h-auto select-none"
      aria-label="Ultimate Speed Racers"
    >
      <defs>
        <linearGradient id="usrGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#F97316" />
        </linearGradient>
        <linearGradient id="usrBlue" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      {/* Speed wing silhouette */}
      <path d="M12 24 L92 24 L74 42 L4 42 Z" fill="url(#usrBlue)" stroke="#070B14" strokeWidth="3" />
      <path d="M22 48 L84 48 L70 62 L14 62 Z" fill="#F97316" stroke="#070B14" strokeWidth="3" />
      {/* Checkered crest */}
      <rect x="86" y="16" width="24" height="24" rx="4" fill="#FFFFFF" stroke="#070B14" strokeWidth="3" />
      <rect x="88" y="18" width="10" height="10" fill="#070B14" />
      <rect x="98" y="28" width="10" height="10" fill="#070B14" />

      <text
        x="122"
        y="46"
        fontFamily="'Chakra Petch', sans-serif"
        fontWeight="700"
        fontStyle="italic"
        fontSize="31"
        letterSpacing="1.5"
        fill="#FFFFFF"
        stroke="#090D16"
        strokeWidth="6"
        paintOrder="stroke fill"
      >
        ULTIMATE
      </text>
      <text
        x="24"
        y="94"
        fontFamily="'Chakra Petch', sans-serif"
        fontWeight="700"
        fontStyle="italic"
        fontSize="44"
        letterSpacing="1.5"
        fill="url(#usrGold)"
        stroke="#090D16"
        strokeWidth="7"
        paintOrder="stroke fill"
      >
        SPEED RACERS
      </text>
    </svg>
  );
}

export function CoinSvg({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="#090D16" />
      <circle cx="16" cy="16" r="12" fill="#F59E0B" />
      <circle cx="16" cy="16" r="8.5" fill="none" stroke="#B45309" strokeWidth="2" />
      <circle cx="16" cy="16" r="6.5" fill="#FDE047" />
      <ellipse cx="11" cy="10" rx="3" ry="1.5" transform="rotate(-35 11 10)" fill="#FFFFFF" opacity="0.85" />
    </svg>
  );
}

export function NitroSvg({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <g transform="rotate(28 16 16)">
        <path d="M13 8 L16 1 L19 8 Z" fill="#38BDF8" />
        <rect x="9" y="8" width="14" height="20" rx="5" fill="#090D16" />
        <rect x="10.5" y="9.5" width="11" height="17" rx="4" fill="#2563EB" />
        <circle cx="19" cy="13" r="3.5" fill="#F8FAFC" stroke="#090D16" strokeWidth="1.2" />
        <line x1="19" y1="13" x2="21" y2="11.5" stroke="#EF4444" strokeWidth="1.4" />
      </g>
    </svg>
  );
}

export function TrophySvg({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M7 4h10v5a5 5 0 0 1-10 0V4Zm-3 1h3v3H5a1 1 0 0 1-1-1V5Zm13 0h3v2a1 1 0 0 1-1 1h-2V5Zm-5 9v4m-4 2h8"
        fill="#FACC15"
        stroke="#090D16"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
