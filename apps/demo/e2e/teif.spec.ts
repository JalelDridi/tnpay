import { expect, test } from "@playwright/test";

test("explains mistakes, then finds none in the correct example", async ({
  page,
}) => {
  await page.goto("/teif");
  await expect(page.getByRole("status")).toHaveText("2 errors and 1 warning");
  await expect(page.getByText("1234567XAM000.")).toBeVisible();
  await expect(page.getByText("Write 231226.")).toBeVisible();
  await expect(
    page.getByText("The taxable amount and the tax look swapped."),
  ).toBeVisible();
  // Seller, date, taxable amount and VAT are marked on the invoice.
  await expect(page.locator("dl .bad")).toHaveCount(4);

  await page.getByRole("button", { name: "Français" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "2 erreurs et 1 avertissement",
  );
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");

  await page.getByRole("button", { name: "Exemple correct" }).click();
  await expect(page.getByRole("status")).toHaveText("Aucun problème trouvé");
  await expect(page.locator("dl .bad")).toHaveCount(0);
});

test("a problem leads to its line in the file", async ({ page }) => {
  await page.goto("/teif");
  await page
    .getByRole("listitem")
    .filter({ hasText: "231226" })
    .getByRole("button")
    .click();
  const selected = await page.locator("#xml").evaluate((area) => {
    const { value, selectionStart, selectionEnd } = area as HTMLTextAreaElement;
    return value.slice(selectionStart, selectionEnd);
  });
  expect(selected).toContain(">20261223</DateText>");
});

test("checks a file without sending it anywhere", async ({ page }) => {
  await page.goto("/teif");
  await page.getByRole("button", { name: "Correct example" }).click();
  const xml = (await page.locator("#xml").inputValue()).replaceAll(
    "2026-0042",
    "SECRET-77",
  );
  const sent: string[] = [];
  page.on("request", (r) => sent.push(`${r.url()} ${r.postData() ?? ""}`));

  await page.locator("#file").setInputFiles({
    name: "invoice.xml",
    mimeType: "text/xml",
    buffer: Buffer.from(xml),
  });
  await expect(
    page.getByRole("heading", { name: "Invoice SECRET-77" }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("No problems found");

  await page.locator("#file").setInputFiles({
    name: "old.xml",
    mimeType: "text/xml",
    buffer: Buffer.from(xml, "latin1"),
  });
  await expect(page.locator(".alert")).toContainText("not saved as UTF-8");
  expect(sent.filter((r) => r.includes("SECRET"))).toEqual([]);
});

test("accepts a dropped file", async ({ page }) => {
  await page.goto("/teif");
  await expect(page.locator("dl")).toBeVisible(); // The page is ready.
  await page.evaluate(() => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(["<Facture/>"], "a.xml"));
    document.body.dispatchEvent(
      new DragEvent("drop", { dataTransfer, bubbles: true, cancelable: true }),
    );
  });
  await expect(page.getByText("This is not a TEIF invoice")).toBeVisible();
});

test("fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/teif");
  await expect(page.locator("dl")).toBeVisible();
  const [content, screen] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    window.innerWidth,
  ]);
  expect(content).toBeLessThanOrEqual(screen!);
});
