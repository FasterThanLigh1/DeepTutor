import Image from "next/image";
import { PRODUCT_NAME } from "@/lib/brand";

const LOGO_WIDTH = 416;
const LOGO_HEIGHT = 112;

/** The wide NHG logo. Set its height with `className`; the width follows. */
export function BrandLogo({ className = "" }: { className?: string }) {
  return (
    <Image
      src="/brand/nhg-logo.png"
      alt={PRODUCT_NAME}
      width={LOGO_WIDTH}
      height={LOGO_HEIGHT}
      priority
      unoptimized
      draggable={false}
      className={`brand-logo w-auto select-none ${className}`}
    />
  );
}
