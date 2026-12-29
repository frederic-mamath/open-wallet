import { expect, test } from "@playwright/test";

test("owner signs up, adds an account and signs back in", async ({ page }) => {
  const email = "owner@example.com";
  const password = "correct horse battery";

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Create the owner account" })).toBeVisible();
  await page.getByLabel("Name").fill("Owner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByText("No accounts yet.")).toBeVisible();
  await page.getByLabel("Name").fill("Main account");
  await page.getByLabel("Opening balance").fill("1.234,56");
  await page.getByRole("button", { name: "Add account" }).click();
  await expect(page.getByRole("alert")).toContainText("Enter the balance as a plain number");

  await page.getByLabel("Opening balance").fill("1 234,56");
  await page.getByRole("button", { name: "Add account" }).click();
  await expect(page.getByRole("listitem")).toContainText("Main account");
  await expect(page.getByRole("listitem")).toContainText("€1,234.56");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in to Open Wallet" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wrong password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("listitem")).toContainText("Main account");

  await page.reload();
  await expect(page.getByRole("listitem")).toContainText("Main account");
});
