import assert from "node:assert/strict";
import test from "node:test";
import { getPortalUrl, getRequestOrigin, getRootOrigin } from "./portal-urls";

function withoutPortalEnv(run: () => void) {
  const keys = [
    "NEXT_PUBLIC_SHOP_SUBDOMAIN_URL",
    "NEXT_PUBLIC_B2B_SUBDOMAIN_URL",
    "NEXT_PUBLIC_WAREHOUSE_SUBDOMAIN_URL",
    "NEXT_PUBLIC_DELIVERY_SUBDOMAIN_URL",
    "NEXT_PUBLIC_SALES_SUBDOMAIN_URL",
  ];
  const saved = keys.map((key) => [key, process.env[key]] as const);
  for (const key of keys) delete process.env[key];
  try {
    run();
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("an unset portal URL stays on the production domain", () => {
  withoutPortalEnv(() => {
    assert.equal(
      getPortalUrl("sales", "https://bikalpo.com"),
      "https://sales.bikalpo.com",
    );
    assert.equal(
      getPortalUrl("delivery", "https://shop.bikalpo.com"),
      "https://delivery.bikalpo.com",
    );
  });
});

test("an unset portal URL stays on the local dev host and port", () => {
  withoutPortalEnv(() => {
    assert.equal(
      getPortalUrl("sales", "http://warehouse.bikalpo.localhost:3101"),
      "http://sales.bikalpo.localhost:3101",
    );
    assert.equal(getPortalUrl("shop"), "http://shop.bikalpo.localhost:3001");
  });
});

test("a configured portal URL wins, without its trailing slash", () => {
  withoutPortalEnv(() => {
    process.env.NEXT_PUBLIC_SALES_SUBDOMAIN_URL = "https://sales.example.com/";
    assert.equal(
      getPortalUrl("sales", "https://bikalpo.com"),
      "https://sales.example.com",
    );
  });
});

test("the root origin drops only known portal prefixes", () => {
  assert.equal(
    getRootOrigin("https://sales.bikalpo.com"),
    "https://bikalpo.com",
  );
  assert.equal(getRootOrigin("https://bikalpo.com"), "https://bikalpo.com");
  assert.equal(
    getRootOrigin("https://api.bikalpo.com"),
    "https://api.bikalpo.com",
  );
});

test("the request origin follows forwarded headers", () => {
  const headers = (values: Record<string, string>) => ({
    get: (name: string) => values[name] ?? null,
  });
  assert.equal(
    getRequestOrigin(
      headers({
        host: "web:3000",
        "x-forwarded-host": "bikalpo.com",
        "x-forwarded-proto": "https",
      }),
    ),
    "https://bikalpo.com",
  );
  assert.equal(
    getRequestOrigin(headers({ host: "bikalpo.localhost:3001" })),
    "http://bikalpo.localhost:3001",
  );
  assert.equal(
    getRequestOrigin(headers({ host: "bikalpo.com" })),
    "https://bikalpo.com",
  );
});
