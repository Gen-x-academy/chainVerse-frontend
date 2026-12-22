/**
 * CAREER-136: End-to-end tests for reference and referral disputes.
 *
 * Tests:
 *   - File dispute with consent preview
 *   - Validation rejects empty form
 *   - Respondent can respond
 *   - Moderator lifecycle transition
 *   - Decision and remedy flows
 *   - Appeal and expired-deadline guard
 *   - Permission denial for unknown role
 *   - Responsive layout on mobile viewport
 *   - No PII in outbound requests
 */
import { expect, test } from "@playwright/test";

const TENANT = "tenant-acme";
const BASE_DISPUTE = {
  id: "dsp_e2e_136",
  tenantId: TENANT,
  employerId: "emp_acme",
  claimantId: "user-student-136",
  referenceId: "ref_e2e_136",
  type: "correction",
  status: "open",
  reasonCode: "factual_error",
  consent: { purpose: "dispute_resolution", grantedAt: "2027-11-01T10:00:00Z", version: 1 },
  evidenceRefs: ["ev_e2e_136"],
  responseDeadline: "2099-12-01T23:59:00Z",
  appealDeadline: "2099-12-15T23:59:00Z",
  responses: [],
  history: [
    {
      requestId: "req_e2e_file",
      actorId: "user-student-136",
      actorRole: "student",
      action: "file",
      fromStatus: "open",
      toStatus: "open",
      reason: "Filed",
      at: "2027-11-01T10:00:00Z",
      version: 1,
    },
  ],
  version: 1,
  createdAt: "2027-11-01T10:00:00Z",
  updatedAt: "2027-11-01T10:00:00Z",
};

function json(body: unknown, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify(body) };
}

async function seedSession(
  page: import("@playwright/test").Page,
  roles: string[],
  tenantId = TENANT,
  actorId = "actor-e2e-136",
) {
  await page.addInitScript(() => {
    localStorage.setItem("accessToken", "career-136-e2e-token");
  });
  await page.route("**/career/me", (route) =>
    route.fulfill(json({ id: actorId, tenantId, roles })),
  );
}

async function seedDisputeList(
  page: import("@playwright/test").Page,
  disputes: unknown[],
) {
  await page.route("**/career/reference-disputes**", (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill(json({ items: disputes, nextCursor: null }));
    }
    // POST — file new dispute
    return route.fulfill(json({ ...BASE_DISPUTE, id: "dsp_e2e_new", status: "open", version: 1 }, 201));
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test.describe("CAREER-136 reference and referral disputes", () => {

  test("renders dispute list with type and status badge", async ({ page }) => {
    await seedSession(page, ["moderator"]);
    await seedDisputeList(page, [BASE_DISPUTE]);
    await page.goto("/career/reference-disputes");
    await expect(page.getByRole("heading", { name: /reference and referral disputes/i })).toBeVisible();
    await expect(page.getByText(/factual correction/i)).toBeVisible();
    await expect(page.getByText(/open/i)).toBeVisible();
  });

  test("shows empty state when no disputes", async ({ page }) => {
    await seedSession(page, ["student"]);
    await seedDisputeList(page, []);
    await page.goto("/career/reference-disputes");
    await expect(page.getByText(/no disputes/i)).toBeVisible();
  });

  test("consent preview appears and contains policy text", async ({ page }) => {
    await seedSession(page, ["student"]);
    await seedDisputeList(page, []);
    await page.goto("/career/reference-disputes");
    await page.getByRole("button", { name: /file dispute/i }).click();
    await page.getByRole("button", { name: /preview consent/i }).click();
    await expect(page.getByText(/dispute resolution/i)).toBeVisible();
    await expect(page.getByText(/private narrative/i)).toBeVisible();
  });

  test("validates required fields before filing", async ({ page }) => {
    await seedSession(page, ["student"]);
    await seedDisputeList(page, []);
    await page.goto("/career/reference-disputes");
    await page.getByRole("button", { name: /file dispute/i }).click();
    await page.getByRole("button", { name: /^file dispute$/i }).click();
    await expect(page.getByText(/reason code is required/i)).toBeVisible();
    await expect(page.getByText(/must give consent/i)).toBeVisible();
  });

  test("validates malformed evidence references", async ({ page }) => {
    await seedSession(page, ["student"]);
    await seedDisputeList(page, []);
    await page.goto("/career/reference-disputes");
    await page.getByRole("button", { name: /file dispute/i }).click();
    await page.getByLabel(/reason code/i).fill("some_reason");
    await page.getByLabel(/evidence references/i).fill("invalid_format");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: /^file dispute$/i }).click();
    await expect(page.getByText(/must match the format ev_/i)).toBeVisible();
  });

  test("files dispute successfully and shows success notice", async ({ page }) => {
    await seedSession(page, ["student"]);
    await seedDisputeList(page, []);
    await page.goto("/career/reference-disputes");
    await page.getByRole("button", { name: /file dispute/i }).click();
    await page.getByLabel(/reason code/i).fill("factual_error");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: /^file dispute$/i }).click();
    await expect(page.getByText(/dispute filed/i)).toBeVisible();
  });

  test("POST body does not contain privateClaimNarrative in outbound request", async ({ page }) => {
    await seedSession(page, ["student"]);
    const requestBodies: string[] = [];
    await page.route("**/career/reference-disputes**", async (route) => {
      if (route.request().method() === "POST") {
        requestBodies.push(route.request().postData() ?? "");
      }
      return route.fulfill(json({ ...BASE_DISPUTE, id: "dsp_e2e_priv" }, 201));
    });
    await page.goto("/career/reference-disputes");
    await page.getByRole("button", { name: /file dispute/i }).click();
    await page.getByLabel(/reason code/i).fill("test_reason");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: /^file dispute$/i }).click();
    // The UI form does not include a private narrative textarea, so the
    // body must not contain it.
    for (const body of requestBodies) {
      expect(body).not.toContain("privateClaimNarrative");
    }
  });

  test("employer sees respond button on awaiting_response dispute", async ({ page }) => {
    const awaitingDispute = { ...BASE_DISPUTE, status: "awaiting_response", version: 2 };
    await seedSession(page, ["employer"]);
    await page.route("**/career/reference-disputes**", (route) => {
      if (route.request().method() === "GET") return route.fulfill(json({ items: [awaitingDispute], nextCursor: null }));
      return route.fulfill(json({ ...awaitingDispute, version: 3 }));
    });
    await page.goto("/career/reference-disputes");
    await expect(page.getByRole("button", { name: /^respond$/i })).toBeVisible();
  });

  test("moderator can transition dispute with reason", async ({ page }) => {
    await seedSession(page, ["moderator"]);
    await page.route("**/career/reference-disputes**", (route) => {
      if (route.request().method() === "GET") return route.fulfill(json({ items: [BASE_DISPUTE], nextCursor: null }));
      return route.fulfill(json({ ...BASE_DISPUTE, status: "awaiting_response", version: 2 }));
    });
    await page.goto("/career/reference-disputes");
    const reasonInput = page.getByLabel(/reason for action/i);
    await reasonInput.fill("Starting the process");
    const transitionBtn = page.getByRole("button", { name: /request response/i });
    await transitionBtn.click();
    // Transition triggers a POST; the status notice appears
    await expect(page.getByText(/dispute updated/i)).toBeVisible();
  });

  test("moderator can record decision on investigating dispute", async ({ page }) => {
    const investigatingDispute = { ...BASE_DISPUTE, status: "investigating", version: 3 };
    await seedSession(page, ["moderator"]);
    await page.route("**/career/reference-disputes**", (route) => {
      if (route.request().method() === "GET") return route.fulfill(json({ items: [investigatingDispute], nextCursor: null }));
      return route.fulfill(json({ ...investigatingDispute, status: "decided", version: 4 }));
    });
    await page.route("**/career/reference-disputes/**/decision", (route) =>
      route.fulfill(json({ ...investigatingDispute, status: "decided", version: 4 })),
    );
    await page.goto("/career/reference-disputes");
    await page.getByRole("button", { name: /record decision/i }).click();
    await page.getByLabel(/decision reason code/i).fill("substantiated");
    await page.getByRole("button", { name: /^record decision$/i }).click();
    await expect(page.getByText(/decision recorded/i)).toBeVisible();
  });

  test("appeal button is disabled when appeal deadline has passed", async ({ page }) => {
    const expiredAppealDispute = {
      ...BASE_DISPUTE,
      status: "decided",
      appealDeadline: "2000-01-01T00:00:00Z",
      outcome: { reasonCode: "substantiated", remedyCode: "correction_applied", decidedBy: "mod-1", decidedAt: "2000-01-01T00:00:00Z" },
      version: 4,
    };
    await seedSession(page, ["student"]);
    await seedDisputeList(page, [expiredAppealDispute]);
    await page.goto("/career/reference-disputes");
    await page.getByRole("button", { name: /^appeal$/i }).click();
    await expect(page.getByText(/appeal deadline has passed/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /file appeal/i })).toBeDisabled();
  });

  test("finance actor sees apply remedy button on remedy_pending dispute", async ({ page }) => {
    const remedyPendingDispute = {
      ...BASE_DISPUTE,
      status: "remedy_pending",
      outcome: { reasonCode: "substantiated", remedyCode: "correction_applied", decidedBy: "mod-1", decidedAt: "2027-11-10T14:00:00Z" },
      version: 5,
    };
    await seedSession(page, ["finance"]);
    await seedDisputeList(page, [remedyPendingDispute]);
    await page.goto("/career/reference-disputes");
    await expect(page.getByRole("button", { name: /apply remedy/i })).toBeVisible();
  });

  test("unknown role sees permission denied alert", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("accessToken", "career-136-e2e-token");
    });
    await page.route("**/career/me", (route) =>
      route.fulfill(json({ id: "actor-unknown", tenantId: TENANT, roles: [] })),
    );
    await seedDisputeList(page, [BASE_DISPUTE]);
    await page.goto("/career/reference-disputes");
    await expect(page.getByRole("alert")).toContainText(/does not have access/i);
  });

  test("renders correctly on mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedSession(page, ["student"]);
    await seedDisputeList(page, [BASE_DISPUTE]);
    await page.goto("/career/reference-disputes");
    await expect(page.getByRole("heading", { name: /reference and referral disputes/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /file dispute/i })).toBeVisible();
  });

  test("keyboard: tab reaches file dispute button and Enter activates it", async ({ page }) => {
    await seedSession(page, ["student"]);
    await seedDisputeList(page, []);
    await page.goto("/career/reference-disputes");
    // Tab to the file dispute button
    await page.keyboard.press("Tab");
    // Keep tabbing until we find it (skip skip-nav links)
    for (let i = 0; i < 10; i++) {
      const focused = await page.evaluate(() => document.activeElement?.textContent ?? "");
      if (/file dispute/i.test(focused)) break;
      await page.keyboard.press("Tab");
    }
    await page.keyboard.press("Enter");
    await expect(page.getByLabel(/reason code/i)).toBeVisible();
  });
});
