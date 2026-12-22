import Link from "next/link";
import { LogoMark, MasomoWordmark } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="px-6 py-5">
        <Link href="/login" className="inline-flex items-center gap-2">
          <LogoMark size={26} />
          <MasomoWordmark className="text-ink" />
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="rise w-full">{children}</div>
      </main>
    </div>
  );
}
