import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import {
  hashPassword,
  neutralizeCsvCell,
  verifyMetaSignature,
  verifyPassword,
} from "../src/server/security.js";
import { createMetaProvider } from "../src/server/providers.js";

describe("security and provider primitives", () => {
  it("hashes and verifies passwords with scrypt", () => {
    const hash = hashPassword("segredo-forte-2026");
    expect(hash.startsWith("scrypt:")).toBe(true);
    expect(verifyPassword("segredo-forte-2026", hash)).toBe(true);
    expect(verifyPassword("errada", hash)).toBe(false);
  });

  it("validates Meta X-Hub-Signature-256 HMAC", () => {
    const secret = "meta-secret-123";
    const body = JSON.stringify({ object: "page", entry: [] });
    const sig = "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyMetaSignature(body, sig, secret)).toBe(true);
    expect(verifyMetaSignature(body, "sha256=deadbeef", secret)).toBe(false);
    expect(verifyMetaSignature(body, undefined, secret)).toBe(false);
  });

  it("neutralizes CSV formula prefixes", () => {
    expect(neutralizeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(neutralizeCsvCell("+1+1")).toBe("'+1+1");
    expect(neutralizeCsvCell("-cmd")).toBe("'-cmd");
    expect(neutralizeCsvCell("@evil")).toBe("'@evil");
    expect(neutralizeCsvCell("Normal, text")).toBe('"Normal, text"');
  });

  it("never fakes success on Meta outbound when META_ACCESS_TOKEN is absent", async () => {
    const provider = createMetaProvider({});
    const res = await provider.send({
      channelType: "whatsapp",
      channelExternalId: "wa-1",
      recipientExternalId: "5511999999999",
      body: "Teste",
    });
    expect(res.ok).toBe(false);
    expect(res.status).toBe("failed");
    expect(res.error).toContain("META_ACCESS_TOKEN");
  });
});
