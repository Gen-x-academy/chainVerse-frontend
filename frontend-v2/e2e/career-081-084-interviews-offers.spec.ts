import { expect, test } from "@playwright/test";

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

async function seedSession(page: import("@playwright/test").Page, role: string, tenantId = "tenant-acme") {
  await page.addInitScript(() => {
    localStorage.setItem("accessToken", "career-081-084-token");
  });
  await page.route("**/career/me", (route) =>
    route.fulfill(json({ id: `actor-${role}`, tenantId, roles: [role] })),
  );
}

test.describe("CAREER-081..084 interviews and offers", () => {
  test("CAREER-081 cancellation and fair notice preview", async ({ page }) => {
    await seedSession(page, "recruiter");
    await page.route("**/career/interview-cancellations**", (route) => {
      if (route.request().method() === "GET") {
        return route.fulfill(
          json({
            items: [
              {
                interviewId: "int-e2e-081",
                tenantId: "tenant-acme",
                actorId: "actor-recruiter",
                actorRole: "recruiter",
                status: "scheduled",
                reasonCode: "other",
                reasonNote: "Scheduled",
                noticeHours: 24,
                attendanceEvidence: null,
                rescheduleEligible: true,
                escalationLevel: "none",
                version: 1,
                updatedAt: "2026-12-18T10:00:00Z",
                history: [],
              },
            ],
          }),
        );
      }
      return route.fulfill(json({ ok: true }));
    });

    await page.goto("/career/interview-cancellation");
    await expect(page.getByRole("heading", { name: /Interview Cancellation/i })).toBeVisible();
    await page.getByRole("button", { name: /preview fair notice/i }).click();
    await expect(page.getByRole("dialog")).toContainText(/neutral, non-punitive/i);
  });

  test("CAREER-082 fairness audit denies unauthorized role", async ({ page }) => {
    await seedSession(page, "student");
    await page.goto("/career/interview-fairness-audit");
    await expect(page.getByRole("alert")).toContainText(/does not have access/i);
  });

  test("CAREER-083 offer draft creation validation", async ({ page }) => {
    await seedSession(page, "recruiter");
    await page.route("**/career/offer-drafts**", (route) =>
      route.fulfill(json({ items: [] })),
    );
    await page.goto("/career/offer-drafts");
    await expect(page.getByRole("heading", { name: /Employment Offer Drafts/i })).toBeVisible();
    await page.getByRole("button", { name: /save draft/i }).click();
    await expect(page.getByText(/Role ID is required/i)).toBeVisible();
  });

  test("CAREER-084 offer approvals enforces stage gate and handles 409", async ({ page }) => {
    await seedSession(page, "finance");
    await page.route("**/career/offer-approvals/**/versions**", (route) =>
      route.fulfill(
        json({
          offerId: "offer-draft-083-1",
          tenantId: "tenant-acme",
          currentVersion: 2,
          versions: [
            {
              offerId: "offer-draft-083-1",
              tenantId: "tenant-acme",
              versionNumber: 2,
              isImmutable: true,
              diffFromPrevious: [
                { field: "compensation.base", previousValue: "165000", nextValue: "180000", isMaterial: true },
              ],
              materialChangeDetected: true,
              createdBy: "actor-recruiter",
              createdAt: "2026-12-19T09:00:00Z",
              reason: "Negotiated adjustment",
              snapshot: {},
            },
          ],
          decisions: [
            { stage: "hiring", actorId: null, status: "reapproval_required", reason: "Material change", decidedAt: null, version: 2 },
            { stage: "compensation", actorId: null, status: "reapproval_required", reason: "Material change", decidedAt: null, version: 2 },
            { stage: "finance", actorId: null, status: "pending", reason: "Pending", decidedAt: null, version: 2 },
            { stage: "legal", actorId: null, status: "pending", reason: "Pending", decidedAt: null, version: 2 },
            { stage: "executive", actorId: null, status: "pending", reason: "Pending", decidedAt: null, version: 2 },
          ],
        }),
      ),
    );
    await page.route("**/career/offer-approvals/**/decisions", (route) =>
      route.fulfill(json({ message: "Stale version", code: "STALE_VERSION", currentVersion: 3 }, 409)),
    );

    await page.goto("/career/offer-approvals");
    await expect(page.getByRole("button", { name: /approve finance/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /approve legal/i })).toHaveCount(0);
    await page.getByRole("button", { name: /approve finance/i }).click();
    await page.getByLabel(/decision reason/i).fill("Approved budget");
    await page.getByRole("button", { name: /confirm approval/i }).click();
    await expect(page.getByRole("alert")).toContainText(/conflict detected/i);
  });
});
