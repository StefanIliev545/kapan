import Image from "next/image";

/** Logos that vanish on the dark page and need the light plate (HANDOFF.md, "TokenIcon") */
const LIGHT_PLATE_SYMBOLS = new Set(["ETH", "WETH"]);

export const needsLightPlate = (symbol: string) => LIGHT_PLATE_SYMBOLS.has(symbol.trim().toUpperCase());

interface TokenIconProps {
  /** Logo URL */
  src: string;
  /** Token symbol: decides the light plate. The icon itself is decorative, the name is always written next to it. */
  symbol: string;
  /** Diameter in px */
  size?: number;
  className?: string;
}

/**
 * Token icon of the redesign: fully round, with a light plate behind ETH and WETH.
 * TODO: use this in the dialogs and tables as they are rebuilt, in place of the gradient
 * `token-icon-wrapper-*` boxes from styles/globals.css.
 */
export const TokenIcon = ({ src, symbol, size = 36, className = "" }: TokenIconProps) => {
  const plate = needsLightPlate(symbol);
  const pad = plate ? Math.max(3, Math.round(size * 0.12)) : 0;
  return (
    <span
      className={`relative inline-block flex-none overflow-hidden rounded-full ${plate ? "bg-k-icon-plate" : ""} ${className}`}
      style={{ width: size, height: size, padding: pad }}
    >
      <Image
        src={src}
        alt=""
        width={size - pad * 2}
        height={size - pad * 2}
        className="size-full rounded-full object-contain"
      />
    </span>
  );
};
