import Link from "next/link";
import { SectionHeading } from "@/components/section-heading";
import { listPublishedGuides } from "@/modules/knowledge/service";

export const dynamic = "force-dynamic";

export default async function GuidesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const params = await searchParams; const guides = await listPublishedGuides(params.q, params.category);
  return <section className="mx-auto max-w-6xl px-5 py-12 sm:py-16 lg:px-8"><SectionHeading eyebrow="Knowledge" title="锦江荟攻略" description="攻略只呈现已经发布的内容，并标明核实状态与关联资料。没有证据的判断会保留未知。" /><form className="mt-8 flex gap-3"><input name="q" defaultValue={params.q} placeholder="搜索攻略" className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm" /><button className="rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white">搜索</button></form>{guides.length ? <div className="mt-8 grid gap-5 md:grid-cols-2">{guides.map(({ guide, category }) => <article key={guide.id} className="rounded-3xl border border-line bg-surface p-6"><p className="text-xs font-bold text-accent">{category.name}</p><h2 className="mt-3 text-xl font-black text-brand-deep"><Link href={`/guides/${guide.slug}`} className="hover:text-brand">{guide.title}</Link></h2><p className="mt-3 text-sm leading-7 text-muted">{guide.summary}</p><div className="mt-5 flex flex-wrap gap-2">{guide.tags.map((tag) => <span key={tag} className="rounded-full bg-surface-soft px-2.5 py-1 text-xs font-semibold text-brand">{tag}</span>)}</div><p className="mt-5 text-xs font-bold text-muted">{guide.verificationStatus === "official_verified" ? "官方已核实" : guide.verificationStatus === "community" ? "社区经验" : "待核实"}</p></article>)}</div> : <div className="mt-10 rounded-3xl border border-line bg-surface p-8 text-sm leading-7 text-muted">当前没有已发布攻略。管理后台可以先保存草稿，完成来源核对后再发布。</div>}</section>;
}
