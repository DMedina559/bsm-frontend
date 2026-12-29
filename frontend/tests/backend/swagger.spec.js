import { test, expect } from "@playwright/test";

test("Swagger bearer authentication is isolated from the embedded cookie session", async ({
  page,
  context,
}) => {
  const request = context.request;
  const origin = "http://127.0.0.1:4180";
  await page.route(`${origin}/docs`, async (route) => {
    const response = await route.fetch();
    const headers = { ...response.headers() };
    delete headers["content-length"];
    const body = (await response.text()).replace(/\s+integrity="[^"]*"/gi, "");
    await route.fulfill({ response, headers, body });
  });
  await page.route("**/swagger-ui-bundle.js", (route) =>
    route.fulfill({
      path: new URL(
        "../../../node_modules/swagger-ui-dist/swagger-ui-bundle.js",
        import.meta.url,
      ).pathname,
      contentType: "application/javascript",
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  await page.route("**/swagger-ui.css", (route) =>
    route.fulfill({
      path: new URL(
        "../../../node_modules/swagger-ui-dist/swagger-ui.css",
        import.meta.url,
      ).pathname,
      contentType: "text/css",
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  const schema = await (
    await request.get(`${origin}/api/v1/openapi.json`)
  ).json();
  test.skip(
    schema.paths?.["/api/v1/account"]?.get?.["x-bsm-access"]?.version !== 1,
    "Backend predates the versioned HTTP access contract",
  );
  const username = "smoke-admin";
  const password = "temporary-smoke-password";
  const setup = await (
    await request.get(`${origin}/api/v1/setup/status`)
  ).json();
  if (setup.needs_setup) {
    const created = await request.post(
      `${origin}/api/v1/setup/create-first-user`,
      { data: { username, password } },
    );
    expect(created.ok()).toBe(true);
  }
  const login = await request.post(`${origin}/api/v1/auth/token`, {
    form: { username, password },
    headers: { "X-BSM-Auth-Mode": "cookie" },
  });
  expect(login.ok()).toBe(true);
  const csrf = login.headers()["x-bsm-csrf-token"];
  const invite = await request.post(
    `${origin}/api/v1/register/generate-token`,
    {
      headers: csrf
        ? { "X-CSRF-Token": csrf }
        : { Authorization: `Bearer ${(await login.json()).access_token}` },
      data: { role: "user" },
    },
  );
  expect(invite.ok()).toBe(true);
  const registrationToken = new URL(
    (await invite.json()).registration_url,
  ).pathname
    .split("/")
    .at(-1);
  const registered = await request.post(
    `${origin}/api/v1/register/${registrationToken}`,
    {
      data: { username: "swagger-user", password },
      headers: csrf ? { "X-CSRF-Token": csrf } : {},
    },
  );
  expect(registered.ok()).toBe(true);
  const cookieBefore = (await context.cookies()).find(
    (cookie) => cookie.name === "access_token_cookie",
  );
  expect(cookieBefore).toBeDefined();
  const cookieHeaders = [];
  page.on("request", (outgoing) => {
    if (new URL(outgoing.url()).pathname === "/api/v1/auth/token")
      cookieHeaders.push(outgoing.allHeaders());
  });
  await page.goto(`${origin}/docs`);
  expect(
    await page.evaluate(async () => (await fetch("/api/v1/account")).status),
  ).toBe(401);
  await page.getByRole("button", { name: "Authorize", exact: true }).click();
  await page.locator("#oauth_username").fill("swagger-user");
  await page.locator("#oauth_password").fill(password);
  await page.locator(".dialog-ux button.authorize").first().click();
  await expect(
    page.locator(".dialog-ux button").filter({ hasText: "Logout" }).first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Close", exact: true })
    .first()
    .click();
  // Swagger virtualizes large specs. Filter through the UI so the account
  // operation is mounted before interacting with it.
  await page
    .getByPlaceholder("Filter by tag or path", { exact: true })
    .fill("/api/v1/account");
  const operation = page.locator(".opblock").filter({
    has: page.locator('.opblock-summary-path[data-path="/api/v1/account"]'),
  });
  await expect(operation).toBeVisible();
  const summary = operation.locator(".opblock-summary-control");
  if ((await summary.getAttribute("aria-expanded")) !== "true")
    await summary.click();
  if (
    await page.evaluate(() => typeof window.SwaggerAccessPlugin === "function")
  ) {
    const policy = operation.locator(".bsm-doc-access");
    await expect(
      policy.getByRole("heading", { name: "Access policy" }),
    ).toBeVisible();
    await expect(
      policy.getByText("account:read", { exact: true }),
    ).toBeVisible();
    await expect(policy.locator("details")).not.toHaveAttribute("open");
    await policy.screenshot({ path: "/tmp/swagger-access-ui.png" });
  }
  await operation.getByRole("button", { name: "Try it out" }).click();
  const authenticated = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/v1/account",
  );
  await operation.getByRole("button", { name: "Execute", exact: true }).click();
  expect((await (await authenticated).json()).username).toBe("swagger-user");
  await page.getByRole("button", { name: "Authorize", exact: true }).click();
  await page
    .locator(".dialog-ux button")
    .filter({ hasText: "Logout" })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Close", exact: true })
    .first()
    .click();
  const unauthenticated = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/v1/account",
  );
  await operation.getByRole("button", { name: "Execute", exact: true }).click();
  expect((await unauthenticated).status()).toBe(401);
  expect(
    (await context.cookies()).find(
      (cookie) => cookie.name === "access_token_cookie",
    )?.value,
  ).toBe(cookieBefore.value);
  const frontendAccount = await request.get(`${origin}/api/v1/account`);
  expect((await frontendAccount.json()).username).toBe(username);
  expect(cookieHeaders.length).toBe(1);
  expect((await cookieHeaders[0]).cookie).toBeUndefined();
});
