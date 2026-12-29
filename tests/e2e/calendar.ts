import type { Locator, Page } from "@playwright/test";

/** The days to book. A closed day is there too, but it is disabled. */
export const calendar = (page: Page) => page.getByRole("group", { name: "Día" });

export const openDays = (page: Page) => calendar(page).locator("input:enabled");

/** Chooses an open day by its date, or by its position. The first one is 0, and it can be today. */
export async function chooseDay(page: Page, day: string | number) {
  const option: Locator =
    typeof day === "number"
      ? openDays(page).nth(day)
      : calendar(page).locator(`input[value="${day}"]`);
  await option.check();
  return option.inputValue();
}
