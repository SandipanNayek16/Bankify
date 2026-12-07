import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("workspace controls do not submit forms or reload the document", async ({ page }) => {
  let documentRequests = 0;
  let sessionRequests = 0;
  page.on("request", (request) => {
    if (request.resourceType() === "document") documentRequests += 1;
    if (request.url().endsWith("/api/auth/session")) sessionRequests += 1;
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const initialSessionRequests = sessionRequests;
  expect(documentRequests).toBe(1);
  await expect(page.locator(".app-shell button:not([type])")).toHaveCount(0);

  await page.getByRole("button", { name: "Toggle theme" }).click();
  await page.getByRole("button", { name: "Link a bank" }).click();
  await page.getByRole("dialog", { name: "Connect a demo bank" }).getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "My accounts" }).click();
  await expect(page).toHaveURL(/\/my-banks$/);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Reset workspace" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  expect(documentRequests).toBe(1);
  expect(sessionRequests).toBe(initialSessionRequests);
});

test("demo dashboard and primary routes remain usable", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("All balances are simulated")).toBeVisible();

  await page.getByRole("button", { name: "My accounts" }).click();
  await expect(page).toHaveURL(/\/my-banks$/);
  await expect(page.getByRole("heading", { name: /linked accounts/i })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add bank" })).toBeVisible();

  await page.getByRole("button", { name: "Payments" }).click();
  await expect(page).toHaveURL(/\/payment-transfer$/);
  await expect(page.getByRole("heading", { name: "Make a payment" })).toBeVisible();
});

test("mobile navigation opens and closes accessibly", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const openMenu = page.getByRole("button", { name: "Open navigation" });
  await openMenu.click();
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
  await page.getByRole("button", { name: "Close menu" }).click();
});

test("transaction receipt action works from the keyboard-accessible table control", async ({ page }) => {
  await page.goto("/transaction-history");
  await page.getByRole("button", { name: "View Swiggy receipt" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Demo payment recorded" })).toBeVisible();
  await expect(page.getByText("This is a simulated receipt. No real money moved.")).toBeVisible();
});

test("demo QR scan fills payment details but does not submit a payment", async ({ page }) => {
  await page.goto("/payment-transfer");
  await page.getByLabel("Payment method").selectOption("QR payment");
  const payload = `BANKIFY-DEMO-QR:1:${encodeURIComponent(JSON.stringify({ upiId: "shop@demo", recipient: "Demo Shop", amountPaise: 12_500 }))}`;
  await page.getByLabel("Paste demo QR data").fill(payload);
  await page.getByRole("button", { name: "Read QR details" }).click();
  await expect(page.getByLabel("Recipient UPI ID")).toHaveValue("shop@demo");
  await expect(page.getByLabel("Amount")).toHaveValue("125.00");
  await expect(page.getByRole("button", { name: "Review & simulate payment" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Demo payment recorded" })).toHaveCount(0);
});

test("trust center explains the active simulated data boundary", async ({ page }) => {
  await page.goto("/trust-center");
  await expect(page.getByRole("heading", { name: "Know what this workspace does" })).toBeVisible();
  await expect(page.getByText("Demo mode active")).toBeVisible();
  await expect(page.getByText(/Nothing is sent to UPI, IMPS, NEFT or RTGS networks/)).toBeVisible();
});

test("unbudgeted spending categories do not display infinite utilization", async ({ page }) => {
  await page.goto("/budgets");
  const investments = page.locator(".budget-item").filter({ hasText: "Investments" });
  await expect(investments).toContainText("No limit set");
  await expect(investments).toContainText("Add a limit to track this category.");
});

test("savings goal accepts a user-selected contribution amount", async ({ page }) => {
  await page.goto("/budgets");
  await page.getByLabel("Contribution amount (₹)").fill("123.45");
  await page.getByRole("button", { name: "Add to goal" }).click();
  await expect(page.getByRole("status")).toContainText("added to Emergency fund in demo mode");
});

test("demo budgets can be created, updated, and deleted", async ({ page }) => {
  await page.goto("/budgets");
  await page.getByLabel("Category").fill("Health");
  await page.getByLabel("Monthly limit (₹)").fill("2500");
  await page.getByRole("button", { name: "Save budget" }).click();
  await expect(page.locator(".budget-item").filter({ hasText: "Health" })).toContainText("₹2,500");

  await page.getByLabel("Category").fill("Health");
  await page.getByLabel("Monthly limit (₹)").fill("3000");
  await page.getByRole("button", { name: "Save budget" }).click();
  const health = page.locator(".budget-item").filter({ hasText: "Health" });
  await expect(health).toContainText("₹3,000");
  await health.getByRole("button", { name: "Delete Health budget" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete budget" }).click();
  await expect(health).toHaveCount(0);
});

test("demo beneficiaries can be created, edited, and deleted", async ({ page }) => {
  await page.goto("/payment-transfer");
  await page.getByRole("button", { name: "Add beneficiary" }).click();
  await page.getByRole("dialog").getByLabel("Recipient name").fill("Test Contact");
  await page.getByRole("dialog").getByLabel("UPI ID").fill("test.contact@demo");
  await page.getByRole("button", { name: "Save beneficiary" }).click();

  const contact = page.locator(".beneficiary-row").filter({ hasText: "Test Contact" });
  await expect(contact).toContainText("test.contact@demo");
  await page.getByRole("button", { name: "Add beneficiary" }).click();
  await page.getByRole("dialog").getByLabel("Recipient name").fill("Duplicate Contact");
  await page.getByRole("dialog").getByLabel("UPI ID").fill("TEST.CONTACT@DEMO");
  await page.getByRole("button", { name: "Save beneficiary" }).click();
  await expect(page.getByText("A beneficiary with this UPI ID already exists")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await contact.getByRole("button", { name: "Edit Test Contact" }).click();
  await page.getByRole("dialog").getByLabel("Recipient name").fill("Updated Contact");
  await page.getByRole("button", { name: "Save changes" }).click();
  const updated = page.locator(".beneficiary-row").filter({ hasText: "Updated Contact" });
  await expect(updated).toContainText("test.contact@demo");
  await updated.getByRole("button", { name: "Delete Updated Contact" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete beneficiary" }).click();
  await expect(updated).toHaveCount(0);
});

test("transaction filters combine cash flow, payment method, status, and date range", async ({ page }) => {
  await page.goto("/transaction-history");
  await page.getByLabel("Filter by cash flow").selectOption("Money in");
  await page.getByLabel("Filter by payment method").selectOption("NEFT");
  await page.getByLabel("Filter by status").selectOption("Successful");
  await expect(page.getByText("Showing 1 transaction")).toBeVisible();
  await page.getByLabel("To date").fill("2000-01-01");
  await expect(page.getByText("No transactions match")).toBeVisible();
});

test("savings goals can be created, edited, and safely deleted", async ({ page }) => {
  await page.goto("/budgets");
  await page.getByRole("button", { name: "Create a savings goal" }).click();
  const createGoal = page.getByRole("region", { name: "Create new savings goal" });
  await createGoal.getByLabel("Goal name").fill("Weekend trip");
  await createGoal.getByLabel("Target amount (₹)").fill("30000");
  await createGoal.getByRole("button", { name: "Create goal" }).click();
  let goal = page.locator("section[aria-label='Weekend trip savings goal']");
  await expect(goal).toBeVisible();
  await goal.getByText("Edit or remove goal").click();
  await goal.getByLabel("Goal name").fill("Family trip");
  await goal.getByLabel("Target amount (₹)").fill("35000");
  await goal.getByRole("button", { name: "Save changes" }).click();
  goal = page.locator("section[aria-label='Family trip savings goal']");
  await expect(goal).toBeVisible();
  await goal.getByText("Edit or remove goal").click();
  await goal.getByRole("button", { name: "Delete goal" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete goal" }).click();
  await expect(goal).toHaveCount(0);
});

test("PDF statement downloads with the simulated watermark", async ({ page }) => {
  await page.goto("/transaction-history");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export PDF" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^bankify-india-demo-statement-.*\.pdf$/);
  const path = await download.path();
  expect(path).not.toBeNull();
  const content = await readFile(path!);
  expect(content.subarray(0, 4).toString()).toBe("%PDF");
  expect(content.toString("latin1")).toContain("DEMO / SIMULATED");
});

test("recurring bill reminders can be created, paused, edited, and deleted", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add recurring bill" }).click();
  await page.getByLabel("Bill or subscription").fill("Test internet bill");
  await page.getByLabel("Amount (₹)").fill("799");
  await page.getByLabel("Frequency").selectOption("Monthly");
  await page.getByRole("button", { name: "Add reminder" }).click();
  let bill = page.locator(".recurring-row").filter({ hasText: "Test internet bill" });
  await expect(bill).toBeVisible();
  await bill.getByRole("button", { name: "Pause" }).click();
  await expect(bill).toHaveClass(/is-inactive/);
  await bill.getByRole("button", { name: "Edit Test internet bill" }).click();
  await page.getByLabel("Bill or subscription").fill("Home internet");
  await page.getByRole("button", { name: "Save changes" }).click();
  bill = page.locator(".recurring-row").filter({ hasText: "Home internet" });
  await expect(bill).toBeVisible();
  await bill.getByRole("button", { name: "Delete Home internet" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete reminder" }).click();
  await expect(bill).toHaveCount(0);
});

test("notifications can be read, deleted, and persist in the isolated demo", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Notifications/ }).click();
  await expect(page.getByRole("dialog", { name: "Notifications" })).toBeVisible();
  await expect(page.getByText("Budget check-in")).toBeVisible();
  await page.getByRole("button", { name: "Mark all notifications read" }).click();
  await expect(page.getByRole("button", { name: "Mark all notifications read" })).toHaveCount(0);
  await page.getByRole("button", { name: "Delete Budget check-in" }).click();
  await expect(page.getByText("Budget check-in")).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: /Notifications/ }).click();
  await expect(page.getByText("Budget check-in")).toHaveCount(0);
});
