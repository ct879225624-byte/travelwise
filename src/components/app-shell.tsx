import Link from "next/link";
import { BookOpen, Calculator, Compass, Heart, PlaneTakeoff } from "lucide-react";
import { cn } from "@/shared/utils";

const navItems = [
  { href: "/discover", label: "发现", icon: Compass },
  { href: "/guides", label: "攻略", icon: BookOpen },
  { href: "/calculate", label: "计算", icon: Calculator },
  { href: "/me", label: "我的", icon: Heart },
];

export function AppShell({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b border-line/80 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 lg:px-8">
          <Link href="/" className="focus-ring flex items-center gap-2 rounded-xl" aria-label="TravelWise 首页">
            <span className="grid size-9 place-items-center rounded-xl bg-brand text-white shadow-sm"><PlaneTakeoff size={19} strokeWidth={2.4} /></span>
            <span className="text-[17px] font-extrabold tracking-[-.02em] text-brand-deep">TravelWise</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="主导航">
            {navItems.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className="focus-ring flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-muted transition hover:bg-surface-soft hover:text-brand">
                <Icon size={16} />{label}
              </Link>
            ))}
          </nav>
          <span className="hidden rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700 sm:inline-flex">个人工作台 · V1</span>
        </div>
      </header>
      <a href="#main-content" className="focus-ring sr-only z-30 rounded-lg bg-surface px-4 py-2 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">跳到正文</a>
      <main id="main-content" className="pb-24 md:pb-0">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md md:hidden" aria-label="移动端主导航">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {navItems.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={cn("focus-ring flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold text-muted", "hover:text-brand")}>
              <Icon size={18} />{label}
            </Link>
          ))}
        </div>
      </nav>
      <footer className="mx-auto hidden max-w-6xl px-5 pb-10 pt-16 text-xs text-muted md:block lg:px-8">
        <div className="flex items-center justify-between border-t border-line pt-5"><span>TravelWise · 让每个优惠都能被核对</span><span>TravelWise V1 · 基础预览</span></div>
      </footer>
    </div>
  );
}
