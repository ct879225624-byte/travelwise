import { z } from "zod";

// Inputs must carry an offset or Z; never infer the execution machine timezone.
export const instantSchema = z.iso.datetime({ offset: true });
export const timeZoneSchema = z.string().refine((value) => {
  try { new Intl.DateTimeFormat("zh-CN", { timeZone: value }); return true; } catch { return false; }
}, "Use an IANA timezone.");

export function formatInstant(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: timeZoneSchema.parse(timeZone), year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(new Date(instantSchema.parse(instant)));
}
