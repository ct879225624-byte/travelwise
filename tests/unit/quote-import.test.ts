import { describe, expect, it } from "vitest";
import { comparabilityKey, importReadiness, parseQuoteImport } from "@/modules/booking/importer";

describe("V1.3-B deterministic quote import", () => {
  it("extracts a normal Chinese quote without calling a source URL", () => {
    const [quote] = parseQuoteImport({ inputType: "text", sourceUrl: "https://example.com/quote", content: "酒店名称：锦江之星上海站\n城市：上海\n渠道：官方直订\n入住日期：2027-03-10\n离店日期：2027-03-12\n入住人数：2\n房型：标准大床房\n早餐：含早\n总价：CNY 600\n含税，费用已含\n取消：入住前一天可取消\n查询时间：2026-10-31T10:00:00+08:00" });
    expect(quote.hotelName).toContain("锦江");
    expect(quote.checkIn).toBe("2027-03-10");
    expect(quote.currency).toBe("CNY");
    expect(quote.originalPrice).toBe("600");
    expect(quote.taxesIncluded).toBe(true);
    expect(quote.uncertainFields).not.toContain("checkIn");
    expect(quote.sourceUrl).toBe("https://example.com/quote");
  });

  it("keeps ambiguous dates and missing price fields unresolved", () => {
    const [quote] = parseQuoteImport({ inputType: "text", content: "酒店：示例酒店\n日期：03/04/2027\n价格：每晚 300" });
    expect(quote.checkIn).toBe("");
    expect(quote.originalPrice).toBe("");
    expect(quote.uncertainFields).toEqual(expect.arrayContaining(["checkIn", "originalPrice"]));
    expect(quote.comparabilityStatus).toBe("insufficient");
  });

  it("parses multiple CSV rows and rejects formula cells", () => {
    const rows = parseQuoteImport({ inputType: "csv", content: "酒店名称,城市,入住日期,离店日期,总价\nA,上海,2027-03-10,2027-03-11,300\nB,杭州,2027-03-10,2027-03-11,400" });
    expect(rows).toHaveLength(2);
    expect(() => parseQuoteImport({ inputType: "csv", content: "酒店名称,总价\n=HYPERLINK(\"https://evil\"),300" })).toThrow("公式");
  });

  it("requires explicit confirmations before strict comparability", () => {
    const [quote] = parseQuoteImport({ inputType: "text", content: "酒店名称：示例\n城市：上海\n入住日期：2027-03-10\n离店日期：2027-03-11\n入住人数：2\n房型：大床房\n早餐：无早\n总价：CNY 300\n含税，费用已含\n取消：不可退款\n支付：预付" });
    expect(importReadiness(quote, [])).toBe("partial");
    expect(importReadiness(quote, ["hotelIdentity", "dates", "price", "taxes", "cancellation"])).toBe("strict");
    expect(comparabilityKey({ hotelKey: "上海|示例", checkIn: "2027-03-10", checkOut: "2027-03-11", guests: 2, roomType: "大床房", breakfast: "无早", cancellationPolicy: "不可退款", currency: "CNY", taxesIncluded: true, feesIncluded: true, paymentType: "prepay", accessScope: "public", pointsUsed: "0" })).toHaveLength(64);
  });
});
