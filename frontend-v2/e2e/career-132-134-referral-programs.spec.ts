import { expect, test } from "@playwright/test";

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

async function seedSession(page: import("@playwright/test").Page, role: string) {
  await page.addInitScript(() => {
    localStorage.setItem("accessToken", "career-134-token");
  });
  await page.route("**/career/me", (route) =>
    route.fulfill(json({ id: "actor-employer-134", tenantId: "tenant-acme", roles: [role] })),
  );
}

test.describe("CAREER-134 employer referral programs", () => {
  test("validates required fields and locks mandatory consent/exclusions", async ({ page }) => {
    await seedSession(page, "employer");
    await page.route("**/career/referral-programs**", (route) =>
      route.fulfill(json({ items: [] })),
    );

    await page.goto("/career/referral-programs");
    await expect(page.getByRole("heading", { name: /Employer Referral Programs/i })).toBeVisible();
    await expect(page.getByLabel(/Candidate consent is required/i)).toBeDisabled();
    await page.getByRole("button", { name: /save referral program/i }).click();
    await expect(page.getByText(/Program name is required/i)).toBeVisible();
  });

  test("denies unauthorized roles", async ({ page }) => {
    await seedSession(page, "student");
    await page.goto("/career/referral-programs");
    await expect(page.getByRole("alert")).toContainText(/Only verified employers/i);
  });
});
