import Link from "next/link";
import { requireAdmin } from "@/modules/admin/auth";
import { dailyCounts, funnel } from "@/modules/analytics/service";

export const dynamic = "force-dynamic";

const STEP_LABELS: Record<string, string> = {
  home_view: "访问首页", case_view: "查看案例页", sandbox_start: "进入试用", booking_view: "打开比价", quote_added: "新增或导入报价",
  quote_import_used: "使用快速导入", comparison_viewed: "查看比价结论", calculator_used: "使用计算器", points_recorded: "登记积分", sandbox_reset: "重新开始",
};
const cell = "border-b border-line px-3 py-2 text-left";

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireAdmin();
  const days = (await searchParams).days === "30" ? 30 : 7;
  const [steps, daily] = await Promise.all([funnel(days), dailyCounts(days)]);
  return <section className="mx-auto max-w-5xl px-5 py-10 lg:px-8">
    <h1 className="text-3xl font-black text-brand-deep">使用统计</h1>
    <p className="mt-2 text-sm text-muted">匿名会话统计，不含 IP、设备信息或邮箱；管理员访问不计入。</p>
    <div className="mt-4 flex gap-2 text-sm font-bold">
      {([7, 30] as const).map((d) => <Link key={d} href={`/admin/analytics?days=${d}`} className={`rounded-lg border border-line px-3 py-2 ${d === days ? "bg-brand text-white" : "text-brand"}`}>近 {d} 天</Link>)}
    </div>
    <h2 className="mt-8 text-xl font-black text-brand-deep">试用漏斗</h2>
    <table className="mt-3 w-full border-collapse text-sm">
      <thead><tr><th className={cell}>步骤</th><th className={cell}>会话数</th><th className={cell}>相对上一步</th></tr></thead>
      <tbody>{steps.map((row, i) => <tr key={row.step} data-step={row.step}>
        <td className={cell}>{STEP_LABELS[row.step]}</td><td className={cell}>{row.sessions}</td>
        <td className={cell}>{i === 0 ? "—" : steps[i - 1].sessions ? `${Math.round((row.sessions / steps[i - 1].sessions) * 100)}%` : "—"}</td>
      </tr>)}</tbody>
    </table>
    <h2 className="mt-10 text-xl font-black text-brand-deep">按日事件数（香港时间）</h2>
    {daily.length === 0 ? <p className="mt-3 text-sm text-muted">这段时间还没有事件。</p> : <table className="mt-3 w-full border-collapse text-sm">
      <thead><tr><th className={cell}>日期</th><th className={cell}>事件</th><th className={cell}>次数</th></tr></thead>
      <tbody>{daily.map((row) => <tr key={`${row.day}-${row.event}`}><td className={cell}>{row.day}</td><td className={cell}>{STEP_LABELS[row.event]}</td><td className={cell}>{row.count}</td></tr>)}</tbody>
    </table>}
  </section>;
}
