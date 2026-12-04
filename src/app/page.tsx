import Link from "next/link";
import { ArrowRight, BedDouble, Calculator, Coins, Info, Sparkles } from "lucide-react";
import { PromotionCard } from "@/components/promotion-card";
import { SectionHeading } from "@/components/section-heading";
import { TrackEvent } from "@/components/track-event";
import { listPublishedGuides, listGuideCategories } from "@/modules/knowledge/service";
import { browsePromotions } from "@/modules/intelligence/service";
import { currentVisitor } from "@/modules/guest/service";

export const dynamic = "force-dynamic";

const primary = "focus-ring inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(23,107,91,.2)] transition hover:bg-brand-deep";
const tools = [
  { icon: BedDouble, title: "多渠道比价", text: "把官网、平台和特价报价按同一条件比较，算出真正的有效成本。", href: "/booking" },
  { icon: Coins, title: "积分账本与到期提醒", text: "按批次记录积分来源和到期日，快到期的积分会提前提醒。", href: "/me/records#points" },
  { icon: Calculator, title: "积分价值计算器", text: "多花的钱换来的积分值不值？把现金、积分和估值分开算。", href: "/calculate" },
];

export default async function HomePage({ searchParams }: { searchParams: Promise<{ trial?: string }> }) {
  const [promotions, guides, categories, visitor, { trial }] = await Promise.all([browsePromotions({}).then((result) => result.items), listPublishedGuides(), listGuideCategories(), currentVisitor(), searchParams]);
  return <>
    <TrackEvent event="home_view" />
    <section id="try" className="scroll-mt-24 border-b border-line bg-[radial-gradient(circle_at_top_right,rgba(65,153,139,.14),transparent_40%),linear-gradient(180deg,#f7fbf8,#f7f8f5)]"><div className="mx-auto max-w-6xl px-5 py-12 sm:py-18 lg:px-8 lg:py-24">
      <div className="mb-5 flex flex-wrap items-center gap-2 text-xs font-bold text-brand"><Sparkles size={16} />酒店比价 · 积分账本 · 积分计算器</div>
      <h1 className="max-w-3xl text-4xl font-black leading-[1.1] tracking-[-.05em] text-brand-deep sm:text-6xl">住酒店，积分到底值多少钱？</h1>
      <p className="mt-6 max-w-2xl text-base leading-8 text-muted sm:text-lg">把不同渠道的报价、会员积分和到期时间放在一起算清楚。无需注册，进入一个 24 小时的临时试用空间，里面已经放好示例数据。</p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        {visitor.kind === "admin" ? <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">你已以管理员登录，请在无痕窗口中试用</p>
          : visitor.kind === "guest" ? <Link href="/me" className={primary}>继续试用<ArrowRight size={17} /></Link>
          : <form method="post" action="/api/guest/start"><button className={primary}>立即试用（无需注册）<ArrowRight size={17} /></button></form>}
        <Link href="/case" className="focus-ring inline-flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface px-5 text-sm font-bold text-brand transition hover:border-brand/40 hover:bg-surface-soft">看案例故事</Link>
      </div>
      {trial === "limited" && <p role="alert" className="mt-4 text-sm font-bold text-rose-700">操作太频繁，请一小时后再试</p>}
      {trial === "full" && <p role="alert" className="mt-4 text-sm font-bold text-rose-700">试用名额已满，请稍后再来</p>}
    </div></section>
    <section className="mx-auto grid max-w-6xl gap-4 px-5 py-12 sm:grid-cols-3 lg:px-8">{tools.map(({ icon: Icon, title, text, href }) => <Link key={title} href={href} className="focus-ring rounded-2xl border border-line bg-surface p-5 transition hover:border-brand/40"><Icon size={20} className="text-brand" /><h2 className="mt-4 font-extrabold text-brand-deep">{title}</h2><p className="mt-1 text-sm leading-6 text-muted">{text}</p></Link>)}</section>
    <section className="mx-auto max-w-6xl px-5 py-12 sm:py-18 lg:px-8"><SectionHeading eyebrow="Intelligence demo / 情报系统示例" title="情报系统示例：锦江荟" description="演示“雷达监控 → 人工审核 → 发布”的流程：雷达只提醒变化，人工核对官方来源后才发布；活动状态和信息可信度是两套标签。" href="/discover" linkLabel="浏览当前情报" /><div className="mt-8">{promotions.length ? <div className="grid gap-5 lg:grid-cols-2">{promotions.slice(0, 4).map((promotion) => <PromotionCard key={promotion.id} promotion={promotion} />)}</div> : <Empty title="当前没有已发布活动" text="后台完成来源核对并发布后，活动会出现在这里。" href="/discover" label="进入发现页" />}</div></section>
    <section className="border-y border-line bg-surface"><div className="mx-auto max-w-6xl px-5 py-12 sm:py-16 lg:px-8"><SectionHeading eyebrow="Knowledge / 攻略中心" title="把规则读懂，再去看优惠" description="攻略与长期规则通过真实关联连接，不靠标题猜测关系。" href="/guides" linkLabel="进入攻略中心" /><div className="mt-7 flex flex-wrap gap-2">{categories.length ? categories.slice(0, 8).map((category) => <Link key={category.id} href={`/guides?category=${category.slug}`} className="focus-ring rounded-full border border-line bg-background px-3.5 py-2 text-xs font-bold text-brand hover:border-brand/40 hover:bg-surface-soft">{category.name}</Link>) : <span className="inline-flex items-center gap-2 text-sm text-muted"><Info size={16} />分类会随已发布的真实攻略出现</span>}</div><div className="mt-8 grid gap-5 md:grid-cols-2">{guides.slice(0, 2).map(({ guide, category }) => <article key={guide.id} className="rounded-3xl border border-line bg-background p-6"><p className="text-xs font-bold text-brand">{category.name}</p><h3 className="mt-3 text-xl font-extrabold text-brand-deep">{guide.title}</h3><p className="mt-3 text-sm leading-7 text-muted">{guide.summary}</p><Link href={`/guides/${guide.slug}`} className="focus-ring mt-5 inline-flex items-center gap-1 text-sm font-bold text-brand">阅读攻略<ArrowRight size={15} /></Link></article>)}</div>{!guides.length && <div className="mt-6 rounded-3xl border border-dashed border-line p-7 text-sm leading-7 text-muted">当前环境还没有可公开阅读的攻略。草稿、待审核和已撤回内容不会显示。</div>}</div></section>
  </>;
}
function Empty({ title, text, href, label }: { title: string; text: string; href: string; label: string }) { return <div className="rounded-3xl border border-dashed border-line bg-surface p-8 text-center"><p className="text-lg font-extrabold text-brand-deep">{title}</p><p className="mt-2 text-sm text-muted">{text}</p><Link href={href} className="focus-ring mt-5 inline-flex rounded-xl border border-line px-4 py-3 text-sm font-bold text-brand hover:bg-surface-soft">{label}</Link></div>; }
