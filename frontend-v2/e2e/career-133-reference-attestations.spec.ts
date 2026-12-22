import { expect, test } from "@playwright/test";

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

async function seedSession(
  page: import("@playwright/test").Page,
  role: string,
  actorId = `actor-${role}`,
) {
  await page.addInitScript(() => {
    localStorage.setItem("accessToken", "career-133-token");
  });
  await page.route("**/career/me", (route) =>
    route.fulfill(json({ id: actorId, tenantId: "tenant-acme", roles: [role] })),
  );
}

test.describe("CAREER-133 reference consent and attestations", () => {
  test("denies unauthorized roles", async ({ page }) => {
    await seedSession(page, "student", "actor-student-133");
    await page.goto("/career/reference-attestations");
    await expect(page.getByRole("alert")).toContainText(/Only verified referees/i);
  });

  test("shows exact disclosure and blocks unsigned submit", async ({ page }) => {
    await seedSession(page, "career-coach", "actor-referee-133");
    await page.route("**/career/reference-requests**", (route) =>
      route.fulfill(
        json({
          items: [
            {
              id: "refreq-e2e-133",
              tenantId: "tenant-acme",
              candidateId: "actor-candidate-133",
              refereeId: "actor-referee-133",
              refereeLabel: "Referee Name",
              refereeContact: "referee@example.test",
              refereeChannel: "email",
              opportunityId: "opp-133-1",
              purpose: "opportunity",
              requestedClaims: ["worked_directly", "technical_skill"],
              reminderDays: [3],
              expiresAt: "2099-02-01T00:00:00Z",
              visibility: "shared_with_employer",
              status: "pending_consent",
              version: 2,
              createdAt: "2026-12-18T10:00:00Z",
              updatedAt: "2026-12-19T10:00:00Z",
              revokedAt: null,
              declineReason: null,
            },
          ],
        }),
      ),
    );
    await page.route("**/career/reference-attestations**", (route) =>
      route.fulfill(json({ items: [] })),
    );

    await page.goto("/career/reference-attestations");
    await page.getByRole("button", { name: /review and sign consent/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(/version 2/i);
    await expect(dialog).toContainText(/specific opportunity/i);
    await dialog.getByRole("button", { name: /sign attestation/i }).click();
    await expect(dialog.getByRole("alert")).toContainText(/confirm your signature/i);
  });
});
