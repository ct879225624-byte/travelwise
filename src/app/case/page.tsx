import Link from "next/link";
import { TrackEvent } from "@/components/track-event";

export const dynamic = "force-static";
export const metadata = { title: "案例故事 · TravelWise" };

// 待 Owner 审定：本页文案由实施者按设计结构起草，只写开发事实，不含预估或虚构数字。
const sections: { title: string; body: React.ReactNode }[] = [
  { title: "问题", body: <p>住酒店时，同一晚可能有官网会员价、OTA 平台价和多倍积分价。标价低的不一定更划算：要把返还的积分折成钱，还要看早餐、取消政策是否一致，以及手里的积分什么时候到期。这些信息分散在不同 App 和邮件里，临下单时很难算清楚。</p> },
  { title: "拆解", body: <ul className="list-disc space-y-2 pl-5">
    <li><b>情报</b>：雷达定时检查锦江荟官方页面，发现变化只生成待审核记录，人工核对来源后才发布活动和攻略。</li>
    <li><b>计算</b>：积分价值计算器与多渠道比价，把现金、积分和估值分开算出有效成本；条件不同的报价不给“哪个更划算”的结论。</li>
    <li><b>个人账本</b>：按批次记录积分来源和到期日，到期前提醒；比价方案、报价和证据只属于本人。</li>
  </ul> },
  { title: "关键取舍", body: <ul className="list-disc space-y-2 pl-5">
    <li><b>雷达只提醒，不自动发布。</b>官方页面改版或文案含糊时，自动抓取很容易发布错误信息；宁可慢一点，由人确认。</li>
    <li><b>证据不足就不发布。</b>2026-10-29 核验双十一活动时，来源不足以确认规则，状态记为 NEEDS_REVIEW，没有发布。</li>
    <li><b>先做访客沙盒，再考虑注册。</b>想看效果的人不必留邮箱：一键进入 24 小时的临时空间，里面放好示例数据，到期自动删除。</li>
    <li><b>金额一律用整数分。</b>价格、积分估值和有效成本都以“分”为单位计算，避免浮点误差在比较时翻转结论。</li>
  </ul> },
  { title: "结果", body: <ul className="list-disc space-y-2 pl-5">
    <li>2026-10-09 起步；V1 于 2026-10-24 上线；V1.2（多渠道比价与积分决策）于 2026-10-31 上线。</li>
    <li>自动化测试（2026-12-04 实际运行）：单元测试 102 个、PostgreSQL 集成测试 75 个、浏览器端到端用例 99 个通过（桌面与手机视口各跑一遍，另有 5 个重复截图用例按设计跳过）。</li>
    <li>上线后的真实使用数据：待更新</li>
  </ul> },
  { title: "复盘", body: <p>功能做了不少，但自用没有跑起来：截至 2026-10-29，生产环境里的个人数据为 0，公开内容只有锦江荟的 2 项活动和 2 篇攻略。工具本身的价值没有被真实使用验证。因此方向调整为：把它整理成作品集，并开放无需注册的公开试用，让别人能直接上手判断它是否有用。</p> },
  { title: "下一步", body: <p>观察公开试用的匿名使用漏斗（打开比价、添加报价、看到比价结论），再决定是否值得做注册和更多酒店集团的情报。</p> },
];

export default function CasePage() {
  return <article className="mx-auto max-w-3xl px-5 py-12 sm:py-16 lg:px-8">
    <TrackEvent event="case_view" />
    <p className="text-xs font-bold text-brand">Case study / 案例故事</p>
    <h1 className="mt-3 text-3xl font-black tracking-[-.03em] text-brand-deep sm:text-4xl">TravelWise：一个酒店积分决策工具的取舍</h1>
    {sections.map(({ title, body }) => <section key={title} className="mt-10">
      <h2 className="text-xl font-extrabold text-brand-deep">{title}</h2>
      <div className="mt-3 text-sm leading-7 text-muted sm:text-base sm:leading-8">{body}</div>
    </section>)}
    <div className="mt-12"><Link href="/#try" className="focus-ring inline-flex min-h-12 items-center rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand-deep">去试用</Link></div>
  </article>;
}
