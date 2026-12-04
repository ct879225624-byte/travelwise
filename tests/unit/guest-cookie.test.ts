import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { GUEST_COOKIE, signGuestCookie, verifyGuestCookie } from "@/modules/guest/cookie";

const secret = "unit-secret"; const id = randomUUID(); const exp = new Date(Date.now() + 3600e3);

describe("guest cookie", () => {
  it("uses the fixed cookie name", () => expect(GUEST_COOKIE).toBe("tw_guest"));
  it("round-trips", () => {
    const value = signGuestCookie(id, exp, secret);
    expect(value.split(".")).toHaveLength(3);
    expect(value.startsWith(`${id}.${exp.getTime()}.`)).toBe(true);
    const verified = verifyGuestCookie(value, secret);
    expect(verified?.ownerId).toBe(id);
    expect(verified?.expiresAt.getTime()).toBe(exp.getTime());
  });
  it("rejects tampered owner id", () => { const [, e, sig] = signGuestCookie(id, exp, secret).split("."); expect(verifyGuestCookie(`${randomUUID()}.${e}.${sig}`, secret)).toBeNull(); });
  it("rejects tampered expiry", () => { const [o, , sig] = signGuestCookie(id, exp, secret).split("."); expect(verifyGuestCookie(`${o}.${exp.getTime() + 864e5}.${sig}`, secret)).toBeNull(); });
  it("rejects tampered signature", () => { const [o, e, sig] = signGuestCookie(id, exp, secret).split("."); expect(verifyGuestCookie(`${o}.${e}.${sig.slice(0, -2)}${sig.endsWith("AA") ? "BB" : "AA"}`, secret)).toBeNull(); expect(verifyGuestCookie(`${o}.${e}.`, secret)).toBeNull(); });
  it("rejects expired", () => expect(verifyGuestCookie(signGuestCookie(id, new Date(Date.now() - 1), secret), secret)).toBeNull());
  it("honours the supplied clock", () => {
    const value = signGuestCookie(id, exp, secret);
    expect(verifyGuestCookie(value, secret, new Date(exp.getTime() - 1))?.ownerId).toBe(id);
    expect(verifyGuestCookie(value, secret, exp)).toBeNull();
  });
  it("rejects other secret and garbage", () => {
    expect(verifyGuestCookie(signGuestCookie(id, exp, secret), "x")).toBeNull();
    expect(verifyGuestCookie("a.b", secret)).toBeNull();
    expect(verifyGuestCookie("a.b.c.d", secret)).toBeNull();
    expect(verifyGuestCookie(undefined, secret)).toBeNull();
    expect(verifyGuestCookie("", secret)).toBeNull();
  });
  it("fails closed without a secret", () => {
    expect(verifyGuestCookie(signGuestCookie(id, exp, secret), "")).toBeNull();
    expect(() => signGuestCookie(id, exp, "")).toThrow();
  });
});
