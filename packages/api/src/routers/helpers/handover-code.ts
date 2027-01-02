const CODE_FIELDS = ["completionOtp", "deliveryOtp"];

/**
 * The same data with the customer's handover codes blanked. The shop and the
 * delivery man must hear the code from the customer, so nothing sent to them
 * may carry it.
 */
export function hideHandoverCodes<T>(value: T): T {
  if (Array.isArray(value)) return value.map(hideHandoverCodes) as T;
  if (
    value === null ||
    typeof value !== "object" ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      CODE_FIELDS.includes(key) ? null : hideHandoverCodes(entry),
    ]),
  ) as T;
}
