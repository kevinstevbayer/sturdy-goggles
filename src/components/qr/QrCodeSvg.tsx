"use client";

import { useMemo } from "react";
import QRCode from "qrcode";

interface QrCodeSvgProps {
  value: string;
  size?: number;
  label?: string;
  className?: string;
  /** Shows the Gothic Radiant Cross center emblem (default: true). */
  showEmblem?: boolean;
}

/**
 * Generates a crisp, synchronous inline SVG QR code using Error Correction Level "H"
 * (30% recovery — the same standard used by Paytm/UPI branded QR codes) with a
 * clean center safe-zone housing a sharp Gothic Radiant Cross emblem.
 */
export function QrCodeSvg({
  value,
  size = 180,
  label,
  className = "",
  showEmblem = true
}: QrCodeSvgProps) {
  const qrData = useMemo(() => {
    try {
      const qr = QRCode.create(value || " ", { errorCorrectionLevel: "H" });
      const count = qr.modules.size;
      const quietZone = 2;
      const total = count + quietZone * 2;
      const center = total / 2;

      // Center medallion radius (~13% of total QR width -> covers ~5.3% area, well within 30% EC-H)
      const badgeRadius = showEmblem ? count * 0.145 : 0;
      const clearRadius = showEmblem ? badgeRadius + 0.55 : 0;

      // Build a single compact SVG path for all dark QR modules outside the center safe-zone
      const parts: string[] = [];
      for (let row = 0; row < count; row++) {
        for (let col = 0; col < count; col++) {
          if (!qr.modules.get(row, col)) continue;
          const x = col + quietZone;
          const y = row + quietZone;
          if (showEmblem) {
            const dx = x + 0.5 - center;
            const dy = y + 0.5 - center;
            if (dx * dx + dy * dy < clearRadius * clearRadius) continue;
          }
          parts.push("M" + x + " " + y + "h1v1h-1z");
        }
      }

      return {
        total,
        center,
        badgeRadius,
        pathD: parts.join("")
      };
    } catch {
      return null;
    }
  }, [value, showEmblem]);

  if (!qrData) return null;

  const { total, center, badgeRadius, pathD } = qrData;
  const iconBox = badgeRadius * 1.72;
  const iconOrigin = center - iconBox / 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={"0 0 " + total + " " + total}
      role="img"
      aria-label={label ?? "QR Code"}
      shapeRendering="crispEdges"
      className={"bg-white rounded-lg block " + className}
    >
      {/* Pure white quiet-zone background */}
      <rect x="0" y="0" width={total} height={total} fill="#FFFFFF" />

      {/* Crisp black QR modules */}
      <path d={pathD} fill="#0A0A0A" />

      {/* Center Gothic Radiant Cross Medallion */}
      {showEmblem && (
        <g shapeRendering="geometricPrecision">
          {/* White safe-zone disc with subtle gothic ring */}
          <circle cx={center} cy={center} r={badgeRadius + 0.35} fill="#FFFFFF" />
          <circle
            cx={center}
            cy={center}
            r={badgeRadius}
            fill="#FFFFFF"
            stroke="#0A0A0A"
            strokeWidth={total * 0.008}
          />

          {/* Nested 100x100 Gothic Radiant Cross SVG */}
          <svg
            x={iconOrigin}
            y={iconOrigin}
            width={iconBox}
            height={iconBox}
            viewBox="0 0 100 100"
            aria-hidden="true"
          >
            {/* Diagonal radiant sunburst rays behind the intersection */}
            <g fill="#0A0A0A">
              <polygon points="50,38 30,18 46,35" />
              <polygon points="50,38 70,18 54,35" />
              <polygon points="50,38 30,58 46,41" />
              <polygon points="50,38 70,58 54,41" />
              <polygon points="50,38 36,27 47,36" opacity="0.75" />
              <polygon points="50,38 64,27 53,36" opacity="0.75" />
              <polygon points="50,38 36,49 47,40" opacity="0.75" />
              <polygon points="50,38 64,49 53,40" opacity="0.75" />
            </g>

            {/* Gothic Cross Silhouette with sharp flared barbed tips */}
            <path
              fill="#0A0A0A"
              d="
                M 50 3
                C 51.6 13, 54.5 18.5, 61.5 19.5
                C 56.5 22.5, 54.2 25.5, 53.6 33.8
                C 63.5 33.8, 70 33.2, 76 27.5
                C 76.2 33.2, 81.5 36.8, 92 38.5
                C 81.5 40.2, 76.2 43.8, 76 49.5
                C 70 43.8, 63.5 43.2, 53.6 43.2
                C 54.2 58, 55.2 72, 57.2 78.5
                C 60.2 80.2, 62.5 82.8, 63.5 86
                C 57.2 84.5, 52.8 87.5, 50 97
                C 47.2 87.5, 42.8 84.5, 36.5 86
                C 37.5 82.8, 39.8 80.2, 42.8 78.5
                C 44.8 72, 45.8 58, 46.4 43.2
                C 36.5 43.2, 30 43.8, 24 49.5
                C 23.8 43.8, 18.5 40.2, 8 38.5
                C 18.5 36.8, 23.8 33.2, 24 27.5
                C 30 33.2, 36.5 33.8, 46.4 33.8
                C 45.8 25.5, 43.5 22.5, 38.5 19.5
                C 45.5 18.5, 48.4 13, 50 3
                Z
              "
            />

            {/* Crisp white inner highlight lines for depth */}
            <path
              d="M 50 14 L 50 86 M 19 38.5 L 81 38.5"
              stroke="#FFFFFF"
              strokeWidth="1.35"
              strokeLinecap="round"
              opacity="0.88"
            />
            <path
              d="M 46.8 35.3 L 53.2 41.7 M 53.2 35.3 L 46.8 41.7"
              stroke="#FFFFFF"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.95"
            />
          </svg>
        </g>
      )}
    </svg>
  );
}
