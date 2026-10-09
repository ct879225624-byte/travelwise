import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { DemoMark, PromotionCard } from "@/components/promotion-card";
import { SectionHeading } from "@/components/section-heading";
import { listPromotions } from "@/modules/intelligence/service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const promotions = await listPromotions();
  return <>
    <section className="paper-grid border-b border-line"><div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:py-20 lg:grid-cols-[1.12fr_.88fr] lg:items-center lg:px-8 lg:py-24">
      <div><div className="mb-6 flex items-center gap-2 text-xs font-bold text-brand"><Sparkles size={16} />把优惠变成可以判断的选择</div><h1 className="max-w-2xl text-4xl font-black leading-[1.08] tracking-[-.05em] text-brand-deep sm:text-6xl">少一点错过，<br /><span className="text-brand">多一点确定。</span></h1><p className="mt-6 max-w-xl text-base leading-8 text-muted sm:text-lg">TravelWise 把优惠、规则、资格和实际价值放到同一张桌面上。先看证据，再决定要不要行动。</p><div className="mt-8 flex flex-wrap gap-3"><Link href="/discover" className="focus-ring inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(23,107,91,.2)] transition hover:bg-brand-deep">浏览当前情报<ArrowRight size={17} /></Link><Link href="/guides" className="focus-ring inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-5 py-3.5 text-sm font-bold text-brand transition hover:border-brand/40 hover:bg-surface-soft">先读判断方法</Link></div></div>
      <div className="relative"><div className="rounded-[2rem] border border-brand/15 bg-brand p-6 text-white shadow-[0_24px_55px_rgba(14,77,67,.2)] sm:p-8"><div className="flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-[.15em] text-emerald-100">Decision desk</span><DemoMark /></div><p className="mt-12 text-sm text-emerald-100">今天先问三个问题</p><div className="mt-4 space-y-3">{["我符合资格吗？", "这条规则有证据吗？", "额外投入值得吗？"].map((item, i) => <div key={item} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-4"><span className="grid size-7 place-items-center rounded-full bg-emerald-200 text-sm font-black text-brand">{i + 1}</span><span className="font-bold">{item}</span><CheckCircle2 className="ml-auto text-emerald-200" size={18} /></div>)}</div></div><div className="absolute -bottom-4 -left-4 hidden rounded-2xl border border-line bg-surface px-4 py-3 shadow-lg sm:block"><p className="text-[11px] font-bold text-muted">V1 只展示经过标记的示例</p><p className="mt-1 text-sm font-extrabold text-brand-deep">不把 DEMO 当成优惠</p></div></div>
    </div></section>
    <section className="mx-auto max-w-6xl px-5 py-14 sm:py-20 lg:px-8"><SectionHeading eyebrow="Latest intelligence" title="先看清楚，再决定" description="每条情报都拆成活动期限、个人截止日期、资格和来源证据。" href="/discover" linkLabel="查看全部情报" /><div className="mt-8 grid gap-5 lg:grid-cols-2">{promotions.slice(0, 2).map((promotion) => <PromotionCard key={promotion.id} promotion={promotion} />)}</div></section>
    <section className="border-y border-line bg-surface"><div className="mx-auto grid max-w-6xl gap-5 px-5 py-12 sm:grid-cols-3 sm:py-16 lg:px-8">{[["01", "发现", "优惠从哪里来，什么时候失效"], ["02", "核对", "资格、叠加和证据逐项确认"], ["03", "衡量", "现金、积分与机会成本放在一起"]].map(([number, title, description]) => <div key={number} className="flex gap-4"><span className="text-sm font-black text-accent">{number}</span><div><h3 className="font-bold text-brand-deep">{title}</h3><p className="mt-1 text-sm leading-6 text-muted">{description}</p></div></div>)}</div></section>
  </>;
}
