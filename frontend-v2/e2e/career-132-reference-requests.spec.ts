import { expect, test } from "@playwright/test";

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

async function seedSession(page: import("@playwright/test").Page, role: string) {
  await page.addInitScript(() => {
    localStorage.setItem("accessToken", "career-132-token");
  });
  await page.route("**/career/me", (route) =>
    route.fulfill(json({ id: "actor-candidate-132", tenantId: "tenant-acme", roles: [role] })),
  );
}

test.describe("CAREER-132 reference requests", () => {
  test("validates input and previews consent disclosure", async ({ page }) => {
    await seedSession(page, "student");
    await page.route("**/career/reference-requests**", (route) => {
      if (route.request().method() === "GET") {
        return route.fulfill(json({ items: [] }));
      }
      return route.fulfill(json({ id: "refreq-e2e-132" }, 201));
    });

    await page.goto("/career/reference-requests");
    await expect(page.getByRole("heading", { name: /Professional Reference Requests/i })).toBeVisible();
    await expect(page.getByRole("complementary", { name: /Consent preview/i })).toContainText(
      /specific opportunity/i,
    );
    await page.getByRole("button", { name: /send reference request/i }).click();
    await expect(page.getByText(/Referee ID is required/i)).toBeVisible();
  });

  test("denies unauthorized roles", async ({ page }) => {
    await seedSession(page, "recruiter");
    await page.goto("/career/reference-requests");
    await expect(page.getByRole("alert")).toContainText(/Only candidates can create or revoke/i);
  });
});
