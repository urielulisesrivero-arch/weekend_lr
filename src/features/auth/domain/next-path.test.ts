import { describe, expect, it } from "vitest";
import { homePath, readNextPath, withNext } from "./next-path";

describe("the page to open after signing in", () => {
  it("is a page of this site", () => {
    expect(readNextPath("/bookings/new")).toBe("/bookings/new");
    expect(readNextPath("/admin/bookings?view=history&page=2")).toBe(
      "/admin/bookings?view=history&page=2",
    );
  });

  it.each([
    "https://example.com",
    "//example.com",
    "/\\example.com",
    "\\\\example.com",
    "/\t/example.com",
    "/\n/example.com",
    "/.//example.com",
    "/bookings/..//example.com",
    "/%2e//example.com",
    " //example.com",
    "javascript:alert(1)",
    "bookings",
    "",
  ])("is never %j", (value) => {
    expect(readNextPath(value)).toBeUndefined();
  });

  it("is ignored when it is missing or repeated", () => {
    expect(readNextPath(undefined)).toBeUndefined();
    expect(readNextPath(["/points", "/profile"])).toBeUndefined();
  });

  it("goes in the address without mixing with it", () => {
    expect(withNext("/login", "/admin/bookings?view=history&page=2")).toBe(
      "/login?next=%2Fadmin%2Fbookings%3Fview%3Dhistory%26page%3D2",
    );
    expect(withNext("/login", undefined)).toBe("/login");
  });

  it("is the account when no other was asked for", () => {
    expect(homePath("customer")).toBe("/profile");
    expect(homePath("admin")).toBe("/admin/bookings");
  });
});
