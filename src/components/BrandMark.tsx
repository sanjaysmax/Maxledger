import { useId } from "react";

type Props = {
  /** Width and height in px. */
  size?: number;
  className?: string;
};

/**
 * The MaxLedger logo as vector paths: an "M" that rises into an arrow, standing
 * on ledger lines. Same shapes as assets/icon.png, so it stays sharp at any size
 * and needs no image file. Decorative: put the product name next to it.
 */
export default function BrandMark({ size = 44, className }: Props) {
  const uid = useId().replace(/:/g, "");
  const tile = `bm-tile-${uid}`;
  const glyph = `bm-glyph-${uid}`;
  const sheen = `bm-sheen-${uid}`;

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 1932 1932"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={tile} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#13201a" />
          <stop offset="1" stopColor="#050806" />
        </linearGradient>
        <linearGradient id={glyph} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5af0ae" />
          <stop offset="1" stopColor="#1db777" />
        </linearGradient>
        <linearGradient id={sheen} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width="1932" height="1932" rx="430" fill={`url(#${tile})`} />
      <rect width="1932" height="1932" rx="430" fill={`url(#${sheen})`} />
      <rect
        x="6"
        y="6"
        width="1920"
        height="1920"
        rx="424"
        fill="none"
        stroke="#42df98"
        strokeOpacity="0.35"
        strokeWidth="12"
      />

      <g transform="translate(966 966) scale(1.16) translate(-966 -966)">
        <g fill={`url(#${glyph})`}>
          <path d="M463 541 L966 912 L1360 590 L1312 537 L1490 537 L1490 712 L1448 675 Q1445 710 1420 740 L966 1075 L563 775 L563 1390 L443 1390 L443 560 Q443 541 463 541 Z" />
          <path d="M1488 762 L1488 1390 L1368 1390 L1368 850 Q1368 835 1385 825 Z" />
          <rect x="933" y="1120" width="65" height="270" rx="14" />
        </g>
        <g fill="#eef6f1">
          <rect x="611" y="1087" width="260" height="64" rx="12" />
          <rect x="611" y="1207" width="260" height="64" rx="12" />
          <rect x="611" y="1325" width="260" height="65" rx="12" />
          <rect x="1060" y="1087" width="258" height="64" rx="12" />
          <rect x="1060" y="1207" width="258" height="64" rx="12" />
          <rect x="1060" y="1325" width="258" height="65" rx="12" />
        </g>
      </g>
    </svg>
  );
}
