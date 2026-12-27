import type { Page } from "@playwright/test";

/** Opens a section from the menu of the panel. On a phone, most of them are inside "Más". */
export async function openAdminSection(page: Page, name: string) {
  const menu = page.getByRole("navigation", { name: "Panel de admin" });
  const link = menu.getByRole("link", { name });
  await menu.waitFor();
  if (!(await link.isVisible())) await menu.getByRole("button", { name: "Más" }).click();
  await link.click();
}
