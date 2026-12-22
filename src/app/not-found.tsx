import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { buttonStyles } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <LogoMark size={44} />
      <p className="mt-6 text-xs font-bold uppercase text-brand">404</p>
      <h1 className="display mt-2 text-3xl font-semibold">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link href="/" className={buttonStyles("primary", "md", "mt-6")}>
        Back to dashboard
      </Link>
    </div>
  );
}
