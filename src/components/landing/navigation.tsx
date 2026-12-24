"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";

function Logo() {
  return (
    <a href="#home" aria-label="Kinavi home" className="kv-logo">
      <Image src="/landing/logo.webp" width={420} height={181} alt="Kinavi" unoptimized />
    </a>
  );
}

export function Navigation() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <header className="kv-nav" data-open={open}
      onKeyDown={e => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onClick={e => { if ((e.target as Element).closest("a")) setOpen(false); }}
    >
      <div className="kv-bar flex items-center justify-between">
        <Logo />
        <button ref={toggle} className="kv-menu" type="button" aria-label={open ? "Close menu" : "Open menu"}
          aria-controls="nav-links" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <nav id="nav-links" aria-label="Main" className="flex items-center">
          <a href="#how-it-works">How it works</a>
          <a href="#families">For families</a>
        </nav>
        <Link className="kv-button" href="/onboarding">Get started <ArrowUpRight aria-hidden /></Link>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="kv-footer flex items-center justify-between">
      <Logo />
      <nav className="flex items-center" aria-label="Footer">
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
      </nav>
    </footer>
  );
}
