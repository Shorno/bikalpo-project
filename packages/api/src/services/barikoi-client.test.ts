import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { askBarikoi } from "./barikoi-client";

const realFetch = globalThis.fetch;
const realError = console.error;
afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
});

function answerWith(status: number, body: unknown) {
  const logged: string[] = [];
  console.error = (line: string) => void logged.push(line);
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  return logged;
}
const ask = () =>
  askBarikoi("reverse/geocode", { latitude: "23.8", longitude: "90.4" });

test("an address is passed on", async () => {
  answerWith(200, { status: 200, place: { address: "Mirpur" } });
  assert.deepEqual((await ask())?.place, { address: "Mirpur" });
});

test("a place outside Bangladesh is nothing found, not a failure", async () => {
  const logged = answerWith(400, {
    status: 400,
    message: "outside bangladesh. enable country parameter!",
  });
  assert.equal(await ask(), null);
  assert.equal(logged.length, 0);
});

test("a refused key or a used-up limit is an error in the log", async () => {
  for (const [status, message] of [
    [401, "Invalid API key"],
    [402, "Payment required"],
    [429, "Too Many Attempts."],
  ] as const) {
    const logged = answerWith(status, { status, message });
    await assert.rejects(ask(), { code: "SERVICE_UNAVAILABLE" });
    assert.match(logged[0] ?? "", new RegExp(`${status} ${message}`));
    assert.doesNotMatch(logged[0] ?? "", /api_key/);
  }
});

test("no answer is an error too", async () => {
  answerWith(200, {});
  globalThis.fetch = (async () => {
    throw new TypeError("connection refused");
  }) as unknown as typeof fetch;
  await assert.rejects(ask(), { code: "SERVICE_UNAVAILABLE" });
});
