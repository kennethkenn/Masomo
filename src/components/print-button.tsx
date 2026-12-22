"use client";

import { Printer } from "lucide-react";
import { buttonStyles } from "@/components/ui";

type PrintButtonProps = {
  label?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "soft" | "accent";
  size?: "sm" | "md" | "lg";
  className?: string;
};

export function PrintButton({
  label = "Print",
  variant = "secondary",
  size = "md",
  className,
}: PrintButtonProps) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className={buttonStyles(variant, size, className)}
    >
      <Printer className="size-4" aria-hidden /> {label}
    </button>
  );
}
