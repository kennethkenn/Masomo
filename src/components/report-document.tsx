import type { ReactNode } from "react";
import { formatDate } from "@/lib/domain/format";
import { LogoMark } from "./logo";

export interface ReportSchool {
  name: string;
  legalName?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  motto?: string | null;
  logoUrl?: string | null;
}

export interface ReportDetail {
  label: string;
  value: string | null | undefined;
}

export function ReportHeader({
  school,
  title,
  subtitle,
  details,
}: {
  school: ReportSchool;
  title: string;
  subtitle?: string;
  details?: ReportDetail[];
}) {
  const contact = [school.address, school.phone, school.email, school.website]
    .filter(Boolean)
    .join(" · ");
  const shownDetails = (details ?? []).filter((detail) => detail.value);

  return (
    <>
      <header className="doc-header">
        <div className="doc-brand">
          <LogoMark logoUrl={school.logoUrl} size={42} className="rounded" />
          <div className="min-w-0">
            <p className="doc-school">{school.legalName || school.name}</p>
            {contact ? <p className="doc-muted">{contact}</p> : null}
            {school.motto ? <p className="doc-motto">{school.motto}</p> : null}
          </div>
        </div>
        <div className="doc-meta">
          {shownDetails.map((detail) => (
            <p key={detail.label}>
              <span>{detail.label}</span> {detail.value}
            </p>
          ))}
          <p>
            <span>Generated</span> {formatDate(new Date(), "long")}
          </p>
        </div>
      </header>
      <div className="doc-title-row">
        <h1 className="doc-title">{title}</h1>
        {subtitle ? <p className="doc-subtitle">{subtitle}</p> : null}
      </div>
    </>
  );
}

export function ReportFooter({ schoolName }: { schoolName?: string }) {
  return (
    <footer className="doc-footer">
      <span>{schoolName ?? "Masomo"}</span>
      <span>Official school record · Masomo</span>
    </footer>
  );
}

export function ReportSheet({
  children,
  pageBreak = false,
  className = "",
  orientation = "portrait",
}: {
  children: ReactNode;
  pageBreak?: boolean;
  className?: string;
  orientation?: "portrait" | "landscape";
}) {
  return (
    <section
      className={`sheet ${
        orientation === "landscape" ? "sheet-landscape" : "sheet-a4"
      } ${pageBreak ? "page-break" : ""} ${className}`.trim()}
    >
      {children}
    </section>
  );
}

export function ReportKpis({
  items,
}: {
  items: { label: string; value: string; hint?: string }[];
}) {
  return (
    <div className="doc-kpis">
      {items.map((item) => (
        <div key={item.label} className="doc-kpi">
          <p className="doc-kpi-label">{item.label}</p>
          <p className="doc-kpi-value">{item.value}</p>
          {item.hint ? <p className="doc-kpi-hint">{item.hint}</p> : null}
        </div>
      ))}
    </div>
  );
}
