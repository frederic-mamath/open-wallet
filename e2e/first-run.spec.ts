import { expect, test } from "@playwright/test";

test("owner signs up, builds a budget and moves its data", async ({ page }) => {
  const email = "owner@example.com";
  const password = "correct horse battery";

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Create the owner account" })).toBeVisible();
  await page.getByLabel("Name").fill("Owner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();

  const open = (name: string) => page.getByRole("link", { name, exact: true }).first().click();
  await expect(page.getByText("to see where your money goes")).toBeVisible();
  await open("Accounts");
  await expect(page.getByText("No accounts yet.")).toBeVisible();
  await page.getByLabel("Name").fill("Main account");
  await page.getByLabel("Opening balance").fill("1.234,56");
  await page.getByRole("button", { name: "Add account" }).click();
  await expect(page.getByRole("alert")).toContainText("Enter the amount as a plain number");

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
  await open("Accounts");
  await expect(page.getByRole("listitem")).toContainText("Main account");
  await page.reload();
  await expect(page.getByRole("listitem")).toContainText("Main account");

  await open("Subscriptions");
  await expect(page.getByText("No subscriptions yet.")).toBeVisible();
  const add = async (name: string, category: string, amount: string, paid: string) => {
    await page.getByLabel("Name").fill(name);
    await page.getByLabel("Category").fill(category);
    await page.getByLabel("Amount").fill(amount);
    await page.getByLabel("Paid").selectOption({ label: paid });
    await page.getByRole("button", { name: "Add subscription" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: name })).toBeVisible();
    await expect(page.getByLabel("Name")).toHaveValue("");
  };
  await add("Rent", "Real estate", "900", "Every month");
  await add("Car insurance", "Car", "600", "Every year");
  await add("Vegetable box", "Food", "15", "Every week");
  await expect(page.getByText("€1,015.00")).toBeVisible();
  await expect(page.getByText("€12,180.00 per year")).toBeVisible();
  await expect(page.getByRole("region", { name: "Car" })).toContainText("€50.00 per month");

  await page.getByRole("button", { name: "Edit Rent" }).click();
  await expect(page.getByLabel("Amount")).toHaveValue("900.00");
  await page.getByLabel("Amount").fill("950");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("€1,065.00")).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete Vegetable box" }).click();
  await expect(page.getByText("Vegetable box")).toBeHidden();
  await page.reload();
  await expect(page.getByText("€1,000.00")).toBeVisible();

  // Spending without income is a shortfall.
  await open("Budget");
  await expect(page.getByText("€1,000.00short each month")).toBeVisible();

  await open("Income");
  await page.getByLabel("Name").fill("Salary");
  await page.getByLabel("Amount").fill("2500");
  await page.getByRole("button", { name: "Add income" }).click();
  await expect(page.getByRole("listitem")).toContainText("Salary");

  await open("Budget");
  await expect(page.getByText("€1,500.00left each month")).toBeVisible();
  await expect(page.getByText("Subscriptions take 40% of your income.")).toBeVisible();
  await expect(page.locator("svg text").filter({ hasText: "Left over" })).toBeVisible();
  await expect(page.getByRole("row", { name: "Real estate" })).toContainText("38%");

  await open("Data");
  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export JSON" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^open-wallet-\d{4}-\d\d-\d\d\.json$/);
  const file = await download.path();

  await open("Income");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete Salary" }).click();
  await expect(page.getByText("No income yet.")).toBeVisible();

  await open("Data");
  await page.getByLabel("Export file").setInputFiles({
    name: "other.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByRole("alert")).toContainText("This isn't an Open Wallet export");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Export file").setInputFiles(file);
  await expect(page.getByRole("status")).toContainText("1 income, 2 subscriptions and 1 account");
  await open("Budget");
  await expect(page.getByText("€1,500.00left each month")).toBeVisible();
});
