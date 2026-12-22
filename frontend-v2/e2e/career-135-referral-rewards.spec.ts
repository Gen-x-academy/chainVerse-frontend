import { expect, test } from "@playwright/test";

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

async function seedSession(page: import("@playwright/test").Page, role: string) {
  await page.addInitScript(() => {
    localStorage.setItem("accessToken", "career-135-token");
  });
  await page.route("**/career/me", (route) =>
    route.fulfill(json({ id: "actor-finance-135", tenantId: "tenant-acme", roles: [role] })),
  );
}

test.describe("CAREER-135 referral reward settlement", () => {
  test("freezes settlement during an eligible dispute", async ({ page }) => {
    await seedSession(page, "finance");
    await page.route("**/career/referral-rewards**", (route) =>
      route.fulfill(
        json({
          items: [
            {
              id: "refreward-e2e-135",
              tenantId: "tenant-acme",
              referralId: "ref-e2e-135",
              programId: "refprog-134-1",
              programVersion: 1,
              opportunityVersion: 3,
              asset: "USDC",
              amountMinor: 100000,
              feeBps: 250,
              fundedMinor: 150000,
              reservedMinor: 97500,
              releasedMinor: 0,
              refundedMinor: 0,
              payer: "employer-treasury-acme",
              recipient: "referrer-alumni-1",
              status: "frozen",
              conditions: {
                placementVerified: true,
                retentionDaysRequired: 90,
                retentionDaysCompleted: 90,
                verifiedAt: "2026-12-18T10:00:00Z",
              },
              challengeWindowEndsAt: "2026-12-01T00:00:00Z",
              dispute: { state: "eligible", note: "Placement dispute under review." },
              version: 3,
              processedRequestIds: [],
              updatedAt: "2026-12-18T10:00:00Z",
            },
          ],
        }),
      ),
    );

    await page.goto("/career/referral-rewards");
    await expect(page.getByRole("heading", { name: /Settle Verified Referral Rewards/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /release reward/i })).toBeDisabled();
    await expect(
      page.getByText(/Settlement is frozen while an eligible dispute is open/i).first(),
    ).toBeVisible();
  });

  test("denies unauthorized roles", async ({ page }) => {
    await seedSession(page, "student");
    await page.goto("/career/referral-rewards");
    await expect(page.getByRole("alert")).toContainText(/Only finance or administrator roles/i);
  });
});
