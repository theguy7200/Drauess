import type { AvatarConfig } from '../../types/game';

interface AvatarProps {
  config: AvatarConfig;
  size?: number;
  className?: string;
}

function renderShape(shape: AvatarConfig['shape'], fill: string) {
  if (shape === 'rounded') {
    return <rect x="6" y="6" width="88" height="88" rx="24" fill={fill} />;
  }
  if (shape === 'hex') {
    return (
      <polygon
        points="50,4 92,27 92,73 50,96 8,73 8,27"
        fill={fill}
        strokeLinejoin="round"
      />
    );
  }
  return <circle cx="50" cy="50" r="45" fill={fill} />;
}

function renderEyes(eyes: number) {
  switch (eyes % 8) {
    case 1: // Wink
      return (
        <>
          <circle cx="35" cy="44" r="5" fill="#1E293B" />
          <circle cx="36.5" cy="42.5" r="1.5" fill="#FFFFFF" />
          <path d="M58 44 Q65 38 72 44" stroke="#1E293B" strokeWidth="4" fill="none" strokeLinecap="round" />
        </>
      );
    case 2: // Wide / surprised
      return (
        <>
          <circle cx="35" cy="43" r="7.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2.5" />
          <circle cx="35" cy="43" r="3" fill="#1E293B" />
          <circle cx="65" cy="43" r="7.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2.5" />
          <circle cx="65" cy="43" r="3" fill="#1E293B" />
        </>
      );
    case 3: // Happy arcs
      return (
        <>
          <path d="M28 45 Q35 37 42 45" stroke="#1E293B" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M58 45 Q65 37 72 45" stroke="#1E293B" strokeWidth="4" fill="none" strokeLinecap="round" />
        </>
      );
    case 4: // Sunglasses
      return (
        <>
          <rect x="22" y="36" width="24" height="14" rx="4" fill="#0F172A" />
          <rect x="54" y="36" width="24" height="14" rx="4" fill="#0F172A" />
          <line x1="46" y1="42" x2="54" y2="42" stroke="#0F172A" strokeWidth="3.5" />
          <line x1="26" y1="40" x2="33" y2="40" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
          <line x1="58" y1="40" x2="65" y2="40" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 5: // Sleepy
      return (
        <>
          <line x1="28" y1="44" x2="42" y2="44" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />
          <line x1="58" y1="44" x2="72" y2="44" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />
        </>
      );
    case 6: // Sparkle
      return (
        <>
          <circle cx="35" cy="44" r="6" fill="#1E293B" />
          <circle cx="33" cy="41.5" r="2.2" fill="#FFFFFF" />
          <circle cx="37.5" cy="46" r="1" fill="#FFFFFF" />
          <circle cx="65" cy="44" r="6" fill="#1E293B" />
          <circle cx="63" cy="41.5" r="2.2" fill="#FFFFFF" />
          <circle cx="67.5" cy="46" r="1" fill="#FFFFFF" />
        </>
      );
    case 7: // Determined
      return (
        <>
          <line x1="27" y1="36" x2="42" y2="40" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
          <line x1="73" y1="36" x2="58" y2="40" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
          <circle cx="35" cy="46" r="4.5" fill="#1E293B" />
          <circle cx="65" cy="46" r="4.5" fill="#1E293B" />
        </>
      );
    default: // Classic
      return (
        <>
          <circle cx="35" cy="44" r="5" fill="#1E293B" />
          <circle cx="36.5" cy="42.5" r="1.5" fill="#FFFFFF" />
          <circle cx="65" cy="44" r="5" fill="#1E293B" />
          <circle cx="66.5" cy="42.5" r="1.5" fill="#FFFFFF" />
        </>
      );
  }
}

function renderMouth(mouth: number) {
  switch (mouth % 8) {
    case 1: // Big grin
      return (
        <path
          d="M34 62 Q50 78 66 62 Z"
          fill="#FFFFFF"
          stroke="#1E293B"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      );
    case 2: // Open O
      return <ellipse cx="50" cy="66" rx="7" ry="8.5" fill="#1E293B" />;
    case 3: // Cat smile
      return (
        <path
          d="M38 64 Q44 70 50 63 Q56 70 62 64"
          stroke="#1E293B"
          strokeWidth="3.5"
          fill="none"
          strokeLinecap="round"
        />
      );
    case 4: // Tongue out
      return (
        <>
          <path d="M36 62 Q50 74 64 62" stroke="#1E293B" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M44 67 Q50 80 56 67 Z" fill="#FB7185" stroke="#1E293B" strokeWidth="2.5" />
        </>
      );
    case 5: // Smirk
      return (
        <path
          d="M38 66 Q53 69 65 60"
          stroke="#1E293B"
          strokeWidth="3.5"
          fill="none"
          strokeLinecap="round"
        />
      );
    case 6: // Mustache
      return (
        <>
          <path
            d="M50 61 C44 55 34 57 31 64 C37 66 45 65 50 62 C55 65 63 66 69 64 C66 57 56 55 50 61 Z"
            fill="#1E293B"
          />
        </>
      );
    case 7: // Tiny dot
      return <circle cx="50" cy="66" r="3.5" fill="#1E293B" />;
    default: // Smile
      return (
        <path
          d="M36 62 Q50 75 64 62"
          stroke="#1E293B"
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
        />
      );
  }
}

function renderAccessory(accessory: number) {
  switch (accessory % 7) {
    case 1: // Crown
      return (
        <polygon
          points="30,22 36,7 50,17 64,7 70,22"
          fill="#FBBF24"
          stroke="#B45309"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      );
    case 2: // Headphones
      return (
        <>
          <path d="M12 48 C12 18 88 18 88 48" stroke="#1E293B" strokeWidth="5" fill="none" />
          <rect x="6" y="42" width="10" height="20" rx="5" fill="#334155" />
          <rect x="84" y="42" width="10" height="20" rx="5" fill="#334155" />
        </>
      );
    case 3: // Halo
      return (
        <ellipse
          cx="50"
          cy="11"
          rx="20"
          ry="5"
          fill="none"
          stroke="#FDE047"
          strokeWidth="4"
        />
      );
    case 4: // Blush cheeks
      return (
        <>
          <ellipse cx="26" cy="56" rx="6" ry="3.5" fill="#FB7185" opacity="0.65" />
          <ellipse cx="74" cy="56" rx="6" ry="3.5" fill="#FB7185" opacity="0.65" />
        </>
      );
    case 5: // Beanie
      return (
        <>
          <path d="M22 25 C25 6 75 6 78 25 Z" fill="#F43F5E" stroke="#1E293B" strokeWidth="2.5" />
          <rect x="20" y="21" width="60" height="8" rx="4" fill="#E11D48" stroke="#1E293B" strokeWidth="2" />
        </>
      );
    case 6: // Bow
      return (
        <g transform="translate(65,16) rotate(18)">
          <polygon points="0,6 -12,0 -12,12" fill="#F472B6" stroke="#1E293B" strokeWidth="2" />
          <polygon points="0,6 12,0 12,12" fill="#F472B6" stroke="#1E293B" strokeWidth="2" />
          <circle cx="0" cy="6" r="3.5" fill="#EC4899" stroke="#1E293B" strokeWidth="2" />
        </g>
      );
    default:
      return null;
  }
}

export function Avatar({ config, size = 48, className = '' }: AvatarProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`shrink-0 drop-shadow-sm ${className}`}
      aria-hidden="true"
    >
      {renderShape(config.shape, config.bgColor)}
      {/* Subtle face highlight */}
      <circle cx="50" cy="54" r="30" fill="#FFFFFF" opacity="0.16" />
      {renderEyes(config.eyes)}
      {renderMouth(config.mouth)}
      {renderAccessory(config.accessory)}
    </svg>
  );
}
