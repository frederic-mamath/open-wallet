import { describe, expect, it } from "vitest";
import { formatMoney, parseAmount, toAmountInput } from "./money";

describe("parseAmount", () => {
  it.each([
    ["1234.56", 123456],
    ["-1 234,56", -123456],
    ["1\u202f234,5", 123450],
    ["0.29", 29],
    ["-0", 0],
  ])("parses %s", (input, expected) => expect(parseAmount(input, "EUR")).toBe(expected));

  it.each(["", "abc", "1.234,56", "1,234", "1.2.3", "99999999999999999"])("rejects %s", (input) =>
    expect(parseAmount(input, "EUR")).toBeNull(),
  );

  it("respects currencies without cents", () => {
    expect(parseAmount("1500", "JPY")).toBe(1500);
    expect(parseAmount("15.5", "JPY")).toBeNull();
  });
});

it("formats minor units", () => {
  expect(formatMoney(-123456, "EUR", "en-US")).toBe("-€1,234.56");
  expect(formatMoney(1500, "JPY", "en-US")).toBe("¥1,500");
});

it.each([
  [1299, "EUR"],
  [5, "EUR"],
  [1500, "JPY"],
])("round-trips %s %s through a form field", (minor, currency) => {
  expect(parseAmount(toAmountInput(minor, currency), currency)).toBe(minor);
});
