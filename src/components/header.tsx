import Image from "next/image";
import Link from "next/link";
import { HeaderNav } from "@/components/header-nav";

export function Header() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand">
          <Image className="brand-logo" src="/r.png" alt="Roomito" width={622} height={323} priority />
        </Link>
        <HeaderNav />
      </div>
    </header>
  );
}
