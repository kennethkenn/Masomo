import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { Card, buttonStyles } from "@/components/ui";

export default function ForbiddenPage() {
  return (
    <div className="mx-auto mt-16 max-w-md">
      <Card className="p-8 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-[var(--bs-danger-bg-subtle)] text-danger">
          <LockKeyhole className="size-5" />
        </span>
        <h1 className="display mt-4 text-2xl font-semibold">Access restricted</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          Your role does not have permission to open this area. If you need access, ask the principal
          to update your account.
        </p>
        <div className="mt-5 flex justify-center">
          <Link href="/" className={buttonStyles("primary", "md")}>
            Back to dashboard
          </Link>
        </div>
      </Card>
    </div>
  );
}
