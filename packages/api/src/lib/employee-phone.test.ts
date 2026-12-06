import { describe, expect, test } from "bun:test";
import { employeePhoneSchema } from "./employee-phone";

describe("employeePhoneSchema", () => {
  test("stores local numbers in the +880 form phone login looks up", () => {
    expect(employeePhoneSchema.parse("01841151821")).toBe("+8801841151821");
    expect(employeePhoneSchema.parse(" 01841-151821 ")).toBe("+8801841151821");
    expect(employeePhoneSchema.parse("8801841151821")).toBe("+8801841151821");
    expect(employeePhoneSchema.parse("+8801841151821")).toBe("+8801841151821");
  });

  test("keeps 'not given' apart from 'cleared'", () => {
    expect(employeePhoneSchema.parse(undefined)).toBeUndefined();
    expect(employeePhoneSchema.parse("")).toBeNull();
  });

  test("rejects numbers phone login could never match", () => {
    expect(employeePhoneSchema.safeParse("21312313123").success).toBe(false);
    expect(employeePhoneSchema.safeParse("12345").success).toBe(false);
  });
});
