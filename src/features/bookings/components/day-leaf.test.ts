import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DayLeaf } from "./day-leaf";

/** What people see, without the text for screen readers. */
const read = (date: string) =>
  [
    ...renderToStaticMarkup(
      createElement(DayLeaf, { date, today: "2026-12-29", label: "", status: "confirmed" }),
    ).matchAll(/aria-hidden="true">([^<]+)/g),
  ].map(([, text]) => text);

it("shows the year only when it is not the current one", () => {
  expect(read("2026-01-08")).toEqual(["Jue", "8", "ene"]);
  expect(read("2027-01-08")).toEqual(["Vie", "8", "ene", "2027"]);
  expect(read("2025-12-31")).toEqual(["Mié", "31", "dic", "2025"]);
});
