import { describe, expect, test } from "bun:test";
import { withPortalOrigins } from "./cors-origins";

describe("withPortalOrigins", () => {
  test("adds every portal subdomain of a production root", () => {
    const origins = withPortalOrigins([
      "https://bikalpo.com",
      "https://shop.bikalpo.com",
      "https://warehouse.bikalpo.com",
    ]);

    for (const portal of ["shop", "b2b", "warehouse", "delivery", "sales"]) {
      expect(origins).toContain(`https://${portal}.bikalpo.com`);
    }
    expect(origins).toContain("https://bikalpo.com");
  });

  test("finds the root from a portal origin and keeps the port", () => {
    const origins = withPortalOrigins([" http://shop.bikalpo.localhost:3001/ "]);

    expect(origins).toContain("http://bikalpo.localhost:3001");
    expect(origins).toContain("http://sales.bikalpo.localhost:3001");
    expect(origins).not.toContain("http://shop.bikalpo.localhost:3001/");
  });

  test("keeps non-web schemes and skips blanks", () => {
    const origins = withPortalOrigins(["mybettertapp://", "", "https://bikalpo.com"]);

    expect(origins).toContain("mybettertapp://");
    expect(origins).not.toContain("");
    expect(new Set(origins).size).toBe(origins.length);
  });

  test("does not trust unrelated hosts", () => {
    const origins = withPortalOrigins(["https://bikalpo.com"]);

    expect(origins).not.toContain("https://sales.evil.com");
    expect(origins).not.toContain("https://evil.bikalpo.com");
  });
});
