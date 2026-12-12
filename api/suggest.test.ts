import { describe, expect, it } from "vitest";
import { corsHeaders, OPTIONS } from "./suggest";

describe("suggestions function", () => {
  it("lets the iPhone app read its answers, but not other websites", () => {
    expect(corsHeaders("capacitor://localhost")["Access-Control-Allow-Origin"]).toBe("capacitor://localhost");
    expect(corsHeaders("https://some-other-site.example")).toEqual({});
    expect(corsHeaders(null)).toEqual({});
  });

  it("answers the iPhone app's preflight check", () => {
    const response = OPTIONS(new Request("https://example.com/api/suggest", { method: "OPTIONS", headers: { Origin: "capacitor://localhost" } }));
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Methods")).toBe("POST, OPTIONS");
  });
});
