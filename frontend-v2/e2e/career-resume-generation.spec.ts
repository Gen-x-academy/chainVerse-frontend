import { expect, test } from "@playwright/test";

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

test.describe("CAREER-069 resume generation", () => {
  test("generates, previews, versions, and exports a resume", async ({ page, context }) => {
    await context.addCookies([
      {
        name: "session",
        value: "career-resume-session",
        url: "http://localhost:3000",
      },
    ]);
    await page.addInitScript(() => {
      localStorage.setItem("accessToken", "career-resume-token");
      localStorage.setItem(
        "auth-storage",
        JSON.stringify({
          state: {
            isAuthenticated: true,
            user: { id: "user-069", role: "student" },
            token: "career-resume-token",
            walletPublicKey: null,
          },
          version: 0,
        }),
      );
    });

    let currentVersion = 1;
    let generated = false;
    const resume = () => ({
      id: "resume-069",
      tenantId: "tenant-069",
      ownerId: "user-069",
      state: "ready",
      version: currentVersion,
      targetRole: "Frontend Engineer",
      template: "classic",
      sourceIds: ["source-069"],
      preview: {
        name: "Ada Lovelace",
        headline: "Frontend Engineer",
        summary: "Accessible interface engineer.",
        experience: [],
        education: [],
        skills: ["TypeScript"],
        credentials: ["Verified certificate"],
      },
      createdAt: "2026-12-18T10:00:00Z",
      updatedAt: "2026-12-18T10:00:00Z",
    });

    await page.route("**/career/me", (route) =>
      route.fulfill(
        json({ id: "user-069", tenantId: "tenant-069", roles: ["student"] }),
      ),
    );
    await page.route("**/career/resume-profile-data", (route) =>
      route.fulfill(
        json({
          items: [
            {
              id: "source-069",
              kind: "profile",
              label: "Verified profile",
              verifiedAt: "2026-12-18T09:00:00Z",
              content: "Ada Lovelace",
            },
          ],
        }),
      ),
    );
    await page.route("**/career/resumes", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill(json({ items: generated ? [resume()] : [] }));
        return;
      }
      generated = true;
      await route.fulfill(json(resume()));
    });
    await page.route("**/career/resumes/resume-069/versions", async (route) => {
      currentVersion = 2;
      await route.fulfill(json(resume()));
    });
    await page.route("**/career/resumes/resume-069/export", async (route) => {
      await route.fulfill(
        json({
          downloadUrl: "/career/resumes/resume-069/download",
          fileName: "ada-lovelace.pdf",
          format: "pdf",
        }),
      );
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/career/resumes");
    await expect(page.getByRole("heading", { name: "Resume generation" })).toBeVisible();

    await page.getByLabel("Target role").fill("Frontend Engineer");
    await page.getByLabel("Target role").press("Tab");
    await expect(page.getByLabel("Template")).toBeFocused();
    await page.getByRole("button", { name: "Generate resume" }).click();
    await expect(page.getByText("Resume generated.")).toBeVisible();
    await expect(page.getByRole("article", { name: "Resume preview" })).toContainText(
      "Ada Lovelace",
    );

    await page.getByRole("button", { name: "Save new version" }).click();
    await expect(page.getByText("Version 2 saved.")).toBeVisible();
    await page.getByRole("button", { name: "Export" }).click();
    await expect(page.getByRole("link", { name: "Download ada-lovelace.pdf" })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
});
