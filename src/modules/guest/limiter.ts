// In-memory per-IP counter. IPs live only in this Map for the window and are never stored.
// ponytail: single-process Map; move to a shared store if the app ever runs more than one Node process.
export function createIpLimiter(limit = 5, windowMs = 3600e3) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return {
    // Reserves a slot before the caller does the work, so concurrent double-clicks cannot slip past the limit.
    consume(ip: string, now = Date.now()): boolean {
      for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
      const entry = hits.get(ip) ?? { count: 0, resetAt: now + windowMs };
      if (entry.count >= limit) return false;
      entry.count += 1; hits.set(ip, entry);
      return true;
    },
  };
}

// Production nginx overwrites X-Forwarded-For with $remote_addr (see sameOrigin in request-security.ts),
// and Next only listens on 127.0.0.1, so the first value is the proxy-reported client address.
export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}
