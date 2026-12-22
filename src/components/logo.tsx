import { cn } from "@/lib/utils";

export function LogoMark({
  logoPath,
  size = 32,
  className,
}: {
  logoPath?: string | null;
  size?: number;
  className?: string;
}) {
  if (logoPath) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoPath}
        alt="School logo"
        width={size}
        height={size}
        className={cn("shrink-0 rounded-md object-contain", className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-md bg-[var(--brand)] text-white",
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} fill="none">
        <path
          d="M3 7.5 12 4l9 3.5-9 3.5-9-3.5Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M6.5 10.2v4.6c0 1.4 2.46 2.7 5.5 2.7s5.5-1.3 5.5-2.7v-4.6"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path d="M21 7.5v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function MasomoWordmark({ className }: { className?: string }) {
  return (
    <span className={cn("text-[16px] font-semibold tracking-[-0.02em] leading-none text-white", className)}>
      Masomo
    </span>
  );
}
