import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "soft" | "accent";
type ButtonSize = "sm" | "md" | "lg";

export function buttonStyles(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className?: string,
) {
  return cn(
    "btn inline-flex items-center justify-center gap-1.5 whitespace-nowrap",
    variant === "primary" && "btn-primary",
    variant === "secondary" && "btn-outline-secondary",
    variant === "ghost" && "btn-ghost",
    variant === "danger" && "btn-danger",
    variant === "soft" && "btn-outline-primary",
    variant === "accent" && "btn-warning",
    size === "sm" && "btn-sm",
    size === "lg" && "btn-lg",
    className,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return <button type={type} className={buttonStyles(variant, size, className)} {...props} />;
}

export function Card({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("card flex flex-col", className)} {...props}>
      {children}
    </div>
  );
}

type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "brand";

const toneBadgeClasses: Record<Tone, string> = {
  success: "badge-tone-success",
  warning: "badge-tone-warning",
  danger: "badge-tone-danger",
  info: "badge-tone-info",
  neutral: "badge-tone-neutral",
  brand: "badge-tone-brand",
};

export function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "badge inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium leading-4",
        toneBadgeClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(className)}>
      <label htmlFor={htmlFor} className="form-label flex items-center gap-1">
        {label}
        {required ? <span className="text-danger">*</span> : null}
      </label>
      {children}
      {error ? (
        <p className="form-text mt-1 text-danger">{error}</p>
      ) : hint ? (
        <p className="form-text mt-1">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("form-control", className)} {...props} />;
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn("form-select", className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn("form-control min-h-24", className)} {...props} />;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  meta,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1 text-xs font-medium text-muted">{eyebrow}</p>
        ) : null}
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink sm:text-[24px] sm:leading-tight">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-[13px] text-muted">{description}</p>
        ) : null}
        {meta ? <div className="mt-2 flex flex-wrap items-center gap-1.5">{meta}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export interface MetricItem {
  label: string;
  value: string;
  hint?: string;
  href?: string;
  tone?: "default" | "success" | "warning" | "danger";
}

const metricValueTone: Record<NonNullable<MetricItem["tone"]>, string> = {
  default: "text-ink",
  success: "text-ink",
  warning: "text-amber-700 dark:text-amber-400",
  danger: "text-danger",
};

/** Flat hairline-divided KPI bar without floating shadowed icon boxes. */
export function MetricStrip({
  items,
  className,
}: {
  items: MetricItem[];
  className?: string;
}) {
  const cols =
    items.length === 2
      ? "sm:grid-cols-2"
      : items.length === 3
        ? "sm:grid-cols-3"
        : "sm:grid-cols-2 lg:grid-cols-4";

  return (
    <div
      className={cn(
        "card grid w-full min-w-0 grid-cols-1 divide-y divide-line overflow-hidden sm:divide-x sm:divide-y-0",
        cols,
        className,
      )}
    >
      {items.map((item) => {
        const inner = (
          <>
            <p className="text-xs font-medium text-muted">{item.label}</p>
            <p
              className={cn(
                "tabular mt-1.5 min-w-0 truncate text-[24px] font-semibold leading-none tracking-[-0.02em]",
                metricValueTone[item.tone ?? "default"],
              )}
            >
              {item.value}
            </p>
            {item.hint ? <p className="mt-1.5 text-xs text-muted">{item.hint}</p> : null}
          </>
        );
        return item.href ? (
          <Link
            key={item.label}
            href={item.href}
            className="block min-w-0 px-4 py-3.5 transition-colors hover:bg-canvas/70 sm:px-5"
          >
            {inner}
          </Link>
        ) : (
          <div key={item.label} className="min-w-0 px-4 py-3.5 sm:px-5">
            {inner}
          </div>
        );
      })}
    </div>
  );
}

/** Kept for compatibility with subpages; visually restrained without pastel icon boxes. */
export function StatCard({
  label,
  value,
  hint,
  tone = "neutral",
  action,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: LucideIcon;
  tone?: Tone;
  action?: ReactNode;
}) {
  const valueClass =
    tone === "warning"
      ? "text-amber-700 dark:text-amber-400"
      : tone === "danger"
        ? "text-danger"
        : "text-ink";

  return (
    <Card className="flex h-full flex-col justify-between px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className={cn("tabular mt-1.5 text-[24px] font-semibold leading-none tracking-[-0.02em]", valueClass)}>
          {value}
        </p>
        {hint ? <p className="mt-1.5 text-xs text-muted">{hint}</p> : null}
      </div>
      {action ? <div className="mt-3 border-t border-line pt-2.5">{action}</div> : null}
    </Card>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-line bg-canvas/50 px-6 py-9 text-center">
      <Icon className="size-5 text-muted" aria-hidden />
      <h3 className="mt-2.5 text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-muted">{description}</p>
      {action ? <div className="mt-3.5">{action}</div> : null}
    </div>
  );
}

export function Avatar({
  initials,
  size = "md",
  className,
}: {
  initials: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full bg-[var(--tone-neutral-bg)] font-semibold text-ink",
        size === "sm" && "size-7 text-[11px]",
        size === "md" && "size-9 text-xs",
        size === "lg" && "size-11 text-sm",
        className,
      )}
    >
      {initials}
    </span>
  );
}

export function ProgressBar({
  value,
  tone = "brand",
  className,
}: {
  value: number;
  tone?: "brand" | "success" | "warning" | "danger" | "info";
  className?: string;
}) {
  const colours = {
    brand: "var(--brand)",
    success: "var(--bs-success)",
    warning: "var(--bs-warning)",
    danger: "var(--bs-danger)",
    info: "var(--bs-info)",
  };
  return (
    <div
      className={cn("progress", className)}
      role="progressbar"
      aria-valuenow={Math.max(0, Math.min(100, value))}
      aria-valuemin={0}
      aria-valuemax={100}
      style={{ height: 5 }}
    >
      <div
        className="progress-bar"
        style={{ width: `${Math.max(0, Math.min(100, value))}%`, backgroundColor: colours[tone] }}
      />
    </div>
  );
}

export function SectionHeading({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-4", className)}>
      <div>
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Alert({
  tone = "info",
  title,
  children,
  action,
}: {
  tone?: "info" | "warning" | "danger" | "success";
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className={cn("alert mb-0 flex items-start gap-3 px-3.5 py-2.5 text-[13px]", `alert-${tone}`)}
    >
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div>{children}</div>
      </div>
      {action}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-line bg-canvas px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted">
      {children}
    </kbd>
  );
}

export function TableShell({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("table-responsive", className)}>{children}</div>;
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th className={cn(className)}>{children}</th>;
}

export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn(className)}>{children}</td>;
}

export { ThemeToggle } from "./theme-toggle";
