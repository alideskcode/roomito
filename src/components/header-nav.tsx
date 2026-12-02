"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";

export function HeaderNav() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className="menu-toggle" onClick={() => setOpen(!open)} aria-label={open ? "Close menu" : "Open menu"}>
        {open ? <X size={22} /> : <Menu size={22} />}
      </button>
      <nav className={open ? "main-nav is-open" : "main-nav"}>
        <Link href="/rooms" onClick={() => setOpen(false)}>Find a room</Link>
        <Link href="/how-it-works" onClick={() => setOpen(false)}>How it works</Link>
        <Link href="/about" onClick={() => setOpen(false)}>About</Link>
        <Link href="/owner" className="nav-owner" onClick={() => setOpen(false)}>List your room <ArrowRight size={15} /></Link>
      </nav>
    </>
  );
}
