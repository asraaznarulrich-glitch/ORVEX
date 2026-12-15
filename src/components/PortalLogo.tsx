import { PortalLogoStyle } from '../types/crm';

interface PortalLogoProps {
  styleType: PortalLogoStyle;
  label: string;
  primaryColor: string;
  accentColor: string;
}

export function PortalLogo({
  styleType,
  label,
  primaryColor,
  accentColor,
}: PortalLogoProps) {
  const shortLabel = (label || 'ORVEX').slice(0, 3).toUpperCase();

  return (
    <div className="flex items-center gap-2.5 shrink-0">
      {styleType === 'orvex' && (
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect
            x="2"
            y="2"
            width="24"
            height="24"
            rx="6"
            fill={primaryColor}
            stroke={accentColor}
            strokeWidth="2"
          />
          <circle cx="14" cy="14" r="5" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M18 10L22 6" stroke={accentColor} strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}

      {styleType === 'hexagon' && (
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <polygon
            points="14,2 25,8 25,20 14,26 3,20 3,8"
            fill={primaryColor}
            stroke={accentColor}
            strokeWidth="2"
          />
          <text
            x="14"
            y="17"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="9"
            fontWeight="700"
            fontFamily="sans-serif"
          >
            {shortLabel.slice(0, 2)}
          </text>
        </svg>
      )}

      {styleType === 'monogram' && (
        <div
          className="flex h-7 w-7 items-center justify-center rounded-md text-xs font-bold text-white"
          style={{ backgroundColor: primaryColor, border: `2px solid ${accentColor}` }}
        >
          {shortLabel.slice(0, 2)}
        </div>
      )}

      <span
        className="font-display text-base font-bold tracking-tight whitespace-nowrap"
        style={{ color: primaryColor }}
      >
        {label || 'ORVEX'}
      </span>
    </div>
  );
}
