import { describe, expect, it } from "vitest";
import { resolveShortMedia, shortenMediaFields, shortMediaUrl } from "@/lib/mcp-short-media.server";
import { isPublicPath } from "@/lib/dashboard-auth.server";

const longUrl = `https://scontent-sjc6-1.xx.fbcdn.net/v/t15.5256-10/897_n.jpg?${"oh=00_AQQe1LSoMDmT0mWgrut3dvRR".repeat(20)}`;
const origin = "https://hub.example.test";

describe("short media links", () => {
  it("turns a long https URL into a short link that resolves back to it", () => {
    const short = shortMediaUrl(longUrl, origin) as string;
    expect(short).toMatch(/^https:\/\/hub\.example\.test\/api\/m\/[A-Za-z0-9_-]{16}$/u);
    expect(short.length).toBeLessThan(80);
    expect(resolveShortMedia(short.split("/").at(-1) as string)).toBe(longUrl);
  });

  it("leaves short, non-https and non-string values alone", () => {
    expect(shortMediaUrl("https://x.test/a.jpg", origin)).toBe("https://x.test/a.jpg");
    expect(shortMediaUrl(`http://${"a".repeat(200)}`, origin)).toBe(`http://${"a".repeat(200)}`);
    expect(shortMediaUrl(null, origin)).toBeNull();
  });

  it("only resolves ids it issued", () => {
    expect(resolveShortMedia("AAAAAAAAAAAAAAAA")).toBeUndefined();
    expect(resolveShortMedia("../../etc/passwd")).toBeUndefined();
  });

  it("shortens only media fields of list items", () => {
    const [row] = shortenMediaFields(
      [{ ad: "PMP", thumbnailUrl: longUrl, permalinkUrl: longUrl }],
      origin,
    ) as Record<string, string>[];
    expect(row!.thumbnailUrl).toContain("/api/m/");
    expect(row!.permalinkUrl).toBe(longUrl);
    expect(row!.ad).toBe("PMP");
  });

  it("the redirect path is public; the data API is not", () => {
    expect(isPublicPath("/api/m/AAAAAAAAAAAAAAAA")).toBe(true);
    expect(isPublicPath("/api/ads-creatives")).toBe(false);
  });
});
