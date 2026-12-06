import { normalizeBangladeshPhoneNumber } from "@bikalpo-project/auth/phone-identity";
import { ORPCError } from "@orpc/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";

/**
 * Employee phone input. Phone login looks accounts up by the exact +8801…
 * number, so a salesman or rider saved as "01…" could never sign in: the
 * OTP flow created a separate customer account instead. Store the
 * normalised form; an empty value clears the number.
 */
export const employeePhoneSchema = z
  .string()
  .trim()
  .max(20)
  .optional()
  .transform((value, ctx) => {
    if (value === undefined) return undefined;
    if (value === "") return null;
    const normalized = normalizeBangladeshPhoneNumber(value);
    if (!normalized) {
      ctx.addIssue({
        code: "custom",
        message: "Enter a valid Bangladesh mobile number, e.g. 01XXXXXXXXX",
      });
      return z.NEVER;
    }
    return normalized;
  });

/** Throws CONFLICT when another account already signs in with this number. */
export async function assertEmployeePhoneAvailable(
  phoneNumber: string | null | undefined,
  exceptUserId?: string,
) {
  if (!phoneNumber) return;
  // Loaded lazily so the schema above can be used (and tested) without a DB.
  const { db } = await import("@bikalpo-project/db");
  const { user } = await import("@bikalpo-project/db/schema");
  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(
      exceptUserId
        ? and(eq(user.phoneNumber, phoneNumber), ne(user.id, exceptUserId))
        : eq(user.phoneNumber, phoneNumber),
    )
    .limit(1);
  if (existing) {
    throw new ORPCError("CONFLICT", {
      message: "This phone number already belongs to another account",
    });
  }
}
