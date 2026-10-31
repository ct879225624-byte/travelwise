import { describe, expect, it } from "vitest";
import path from "node:path";
import { normalizeEvidencePath, privateEvidenceDirectory } from "@/modules/booking/evidence-storage";

describe("private evidence storage boundaries", () => {
  it("fails closed in production without a configured persistent root", () => {
    expect(() => privateEvidenceDirectory({ NODE_ENV: "production" })).toThrow(/required/);
    expect(() => privateEvidenceDirectory({ NODE_ENV: "production", TRAVELWISE_PRIVATE_EVIDENCE_DIR: process.cwd() })).toThrow(/outside/);
  });

  it("accepts an absolute release-independent root and keeps logical references stable", () => {
    const root = path.join(path.parse(process.cwd()).root, "travelwise-test-private-evidence");
    expect(privateEvidenceDirectory({ NODE_ENV: "production", TRAVELWISE_PRIVATE_EVIDENCE_DIR: root })).toBe(path.resolve(root));
    const ownerId = "11111111-1111-4111-8111-111111111111";
    expect(normalizeEvidencePath(ownerId, `.private-evidence/${ownerId}/22222222-2222-4222-8222-222222222222.png`).filename).toContain(".png");
    expect(() => normalizeEvidencePath(ownerId, `.private-evidence/${ownerId}/../escape.png`)).toThrow();
    expect(() => normalizeEvidencePath(ownerId, `.private-evidence/33333333-3333-4333-8333-333333333333/file.png`)).toThrow();
  });
});
