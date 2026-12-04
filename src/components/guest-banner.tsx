import Link from "next/link";

export function GuestBanner({ expiresAt }: { expiresAt: Date }) {
  // Server-rendered per request, so "now" is the request time.
  // eslint-disable-next-line react-hooks/purity
  const hours = Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 3600e3));
  return <div className="border-b border-amber-200 bg-amber-50 text-amber-950" data-testid="guest-banner">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-5 py-2.5 text-sm lg:px-8">
      <p className="font-bold">你正在试用，数据将在 {hours} 小时后删除</p>
      <form method="post" action="/api/guest/reset"><button className="focus-ring rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100">重新开始</button></form>
      <Link href="/case" className="focus-ring text-xs font-bold text-amber-900 underline underline-offset-2">看案例故事</Link>
    </div>
  </div>;
}
