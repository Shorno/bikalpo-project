import { ORPCError } from "@orpc/server";
import { env } from "@bikalpo-project/env/server";

const BARIKOI_BASE = "https://barikoi.xyz/v2/api/search";

type BarikoiAnswer = {
  status?: number;
  message?: string;
  places?: unknown;
  place?: unknown;
};

/**
 * One call to Barikoi. Null means it has nothing there. A wrong key, a used-up
 * limit or no answer is logged and thrown, so it never looks like "not found".
 */
export async function askBarikoi(
  path: "autocomplete/place" | "reverse/geocode",
  params: Record<string, string>,
): Promise<BarikoiAnswer | null> {
  const query = new URLSearchParams({
    ...params,
    api_key: env.BARIKOI_API_KEY,
  });
  let answer: BarikoiAnswer | null = null;
  let problem = "";
  try {
    const response = await fetch(`${BARIKOI_BASE}/${path}?${query}`, {
      signal: AbortSignal.timeout(8000),
    });
    problem = `HTTP ${response.status}`;
    answer = (await response.json()) as BarikoiAnswer | null;
  } catch (error) {
    problem ||= error instanceof Error ? error.name : "no answer";
  }

  if (answer?.status === 200) return answer;
  if (/outside bangladesh|not found/i.test(answer?.message ?? "")) return null;

  // Never the address of the call: the key is in it.
  console.error(
    `Barikoi ${path} failed: ${problem} ${answer?.message ?? ""}`.trim(),
  );
  throw new ORPCError("SERVICE_UNAVAILABLE", {
    message: "The address service is not working right now",
  });
}
