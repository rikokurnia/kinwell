import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import "@fontsource-variable/mona-sans";
import "@/components/landing/landing.css";

export const metadata = { icons: { icon: "/assets/avatars/milo.webp" } };

export default function InformationLayout({ children }: { children: ReactNode }) {
  return (
    <main className="kv min-h-dvh bg-linear-to-b from-blue-50 to-white px-6 py-12">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="kv-logo">
          <Image src="/landing/logo.webp" width={420} height={181} alt="Kinavi home" unoptimized />
        </Link>
        <article className="my-12 space-y-5 text-lg leading-relaxed">
          {children}
        </article>
        <Link className="kv-blue inline-flex items-center gap-2 font-bold" href="/">
          <ArrowLeft aria-hidden size={20} /> Back to Kinavi
        </Link>
      </div>
    </main>
  );
}
