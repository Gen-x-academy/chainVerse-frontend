import { expect, test } from "@playwright/test";

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

test.describe("CAREER-065 credential export", () => {
  test("generates, previews, and delivers a portable credential package", async ({
    page,
    context,
  }) => {
    await context.addCookies([
      {
        name: "session",
        value: "career-credential-session",
        url: "http://localhost:3000",
      },
    ]);
    await page.addInitScript(() => {
      localStorage.setItem("accessToken", "career-credential-token");
      localStorage.setItem(
        "auth-storage",
        JSON.stringify({
          state: {
            isAuthenticated: true,
            user: { id: "user-065", role: "student" },
            token: "career-credential-token",
            walletPublicKey: null,
          },
          version: 0,
        }),
      );
    });

    let generated = false;
    let delivered = false;
    const record = () => ({
      id: "export-065",
      tenantId: "tenant-065",
      ownerId: "user-065",
      state: "ready",
      version: 1,
      credentialIds: ["credential-065"],
      format: "json",
      deliveryMethod: "download",
      package: {
        context: ["https://www.w3.org/2018/credentials/v1"],
        type: ["VerifiableCredential"],
        format: "json",
        version: "1.0",
        generatedAt: "2026-12-18T10:00:00Z",
        issuer: {
          name: "ChainVerse",
          did: "did:web:chainverse.example",
        },
        credentials: [
          {
            id: "credential-065",
            title: "Internship completion",
            type: "internship_completion",
            issuer: { name: "ChainVerse" },
            issuedAt: "2026-12-18T09:00:00Z",
            status: "active",
            statusReference: {
              url: "https://example.test/status/credential-065",
              type: "status-list",
            },
          },
        ],
        integrityProof: {
          type: "sha256",
          sha256: "a".repeat(64),
        },
        statusReferences: [
          {
            credentialId: "credential-065",
            url: "https://example.test/status/credential-065",
            type: "status-list",
          },
        ],
      },
      ...(delivered
        ? { downloadUrl: "https://example.test/credential-package.json" }
        : {}),
      createdAt: "2026-12-18T10:00:00Z",
      updatedAt: "2026-12-18T10:00:00Z",
    });

    await page.route("**/career/me", (route) =>
      route.fulfill(
        json({ id: "user-065", tenantId: "tenant-065", roles: ["student"] }),
      ),
    );
    await page.route("**/career/credentials", (route) =>
      route.fulfill(
        json({
          items: [
            {
              id: "credential-065",
              title: "Internship completion",
              type: "internship_completion",
              issuer: { name: "ChainVerse" },
              issuedAt: "2026-12-18T09:00:00Z",
              status: "active",
              statusReference: {
                url: "https://example.test/status/credential-065",
                type: "status-list",
              },
            },
          ],
        }),
      ),
    );
    await page.route("**/career/credential-exports", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill(json({ items: generated ? [record()] : [] }));
        return;
      }
      generated = true;
      await route.fulfill(json(record()));
    });
    await page.route(
      "**/career/credential-exports/export-065/deliver",
      async (route) => {
        delivered = true;
        await route.fulfill(json(record()));
      },
    );

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/career/credential-export");
    await expect(
      page.getByRole("heading", {
        name: "Export portable career credentials",
      }),
    ).toBeVisible();

    await page.getByLabel("Package format").focus();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Delivery")).toBeFocused();
    await page
      .getByRole("button", { name: "Generate credential package" })
      .click();
    await expect(page.getByText("Credential package generated.")).toBeVisible();
    await expect(
      page.getByRole("article", { name: "Credential package preview" }),
    ).toContainText("ChainVerse");

    await page.getByRole("button", { name: "Prepare download" }).click();
    await expect(
      page.getByText("Credential package download is ready."),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Download credential package" }),
    ).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  });
});
