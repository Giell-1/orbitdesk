import Image from "next/image";

type MarkProps = {
  size?: number;
  className?: string;
};

/**
 * The globe-only crop of the supplied OrbitDesk logo. It sits beside the
 * theme-aware OrbitDesk wordmark in compact headers.
 */
// The supplied globe crop is 776×685. Using its real ratio keeps the image
// undistorted and prevents Next.js warning about a modified height when
// Tailwind's `img { height: auto }` applies.
const MARK_INTRINSIC_WIDTH = 776;
const MARK_INTRINSIC_HEIGHT = 685;

export function OrbitLogoMark({ size = 28, className = "" }: MarkProps) {
  const height = Math.round((size * MARK_INTRINSIC_HEIGHT) / MARK_INTRINSIC_WIDTH);

  return (
    <Image
      src="/orbitdesk-logo-mark.png"
      alt=""
      width={size}
      height={height}
      unoptimized
      className={`orbitdesk-mark ${className}`.trim()}
    />
  );
}

export function OrbitDeskLogo({ className = "" }: { className?: string }) {
  return (
    <Image
      src="/orbitdesk-logo.png"
      alt="OrbitDesk"
      width={642}
      height={570}
      quality={100}
      unoptimized
      priority
      sizes="(max-width: 768px) 200px, 230px"
      className={`orbitdesk-logo ${className}`.trim()}
    />
  );
}
