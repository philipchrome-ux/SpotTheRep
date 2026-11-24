interface Props {
  /** Render only the shield mark (no wordmark). */
  markOnly?: boolean;
  className?: string;
}

/**
 * Official SpotTheRep logo: precision shield + authenticator loupe + verified check.
 * The wordmark uses a foreignObject-free <text> element so it scales inline.
 */
export default function Logo({ markOnly = false, className }: Props) {
  const gradSuffix = markOnly ? '-m' : '';
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={markOnly ? '0 0 52 56' : '0 0 240 56'}
      fill="none"
      role="img"
      aria-label="SpotTheRep Logo"
      className={className}
    >
      <defs>
      </defs>

      {/* Outer Precision Shield */}
      <path
        d="M26 4L44 11.5V26.5C44 38.4 36.3 48.8 26 52C15.7 48.8 8 38.4 8 26.5V11.5L26 4Z"
        fill="#FFFFFF"
        stroke="#3665F3"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Authenticator Loupe Ring */}
      <circle cx="25" cy="26" r="9.5" stroke="#3665F3" strokeWidth="2.2" />
      {/* Loupe Handle */}
      <path d="M32 33L37.5 38.5" stroke="#3665F3" strokeWidth="2.6" strokeLinecap="round" />
      {/* Verified Checkmark */}
      <path
        d="M20.8 26.2L23.8 29.2L30.2 22.5"
        stroke="#10B981"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {!markOnly && (
        <text
          x="58"
          y="35"
          fill="#111827"
          fontFamily="'Space Grotesk', 'Plus Jakarta Sans', sans-serif"
          fontWeight="700"
          fontSize="25"
          letterSpacing="-0.03em"
        >
          <tspan fill="#111827">SpotThe</tspan><tspan fill="#EF4444">Rep</tspan>
        </text>
      )}
    </svg>
  );
}
