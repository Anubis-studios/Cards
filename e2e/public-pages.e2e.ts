import { expect, test } from "@playwright/test";

test("shop page renders the catalogue entry point", async ({ page }) => {
  await page.goto("/shop");
  await expect(page.getByRole("heading", { name: "Shop trading cards" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Basket" })).toBeVisible();
});

test("sign-in page renders accessible credentials fields", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveAttribute("type", "email");
  await expect(page.getByLabel("Password")).toHaveAttribute("type", "password");
});

test("registration page renders account creation fields", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveAttribute("type", "email");
  await expect(page.getByLabel("Password")).toHaveAttribute("minlength", "12");
});

test("password reset page renders its email request form", async ({ page }) => {
  await page.goto("/forgot-password");
  await expect(page.getByRole("heading", { name: "Reset password" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveAttribute("type", "email");
});

test("empty basket provides a route back to shopping", async ({ page }) => {
  await page.goto("/cart");
  await expect(page.getByRole("heading", { name: "Your basket" })).toBeVisible();
  await expect(page.getByText("Your basket is empty.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue shopping" })).toHaveAttribute("href", "/shop");
});

test("unauthenticated visitors are redirected away from administration", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
});

test("unauthenticated visitors are redirected away from the supplier portal", async ({ page }) => {
  await page.goto("/supplier");
  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
});


test("sign-in displays an accessible error when Neon Auth is unreachable", async ({ page }) => {
  await page.route("**/*", async (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/sign-in/email")) {
      await route.abort("failed");
      return;
    }
    await route.continue();
  });

  await page.goto("/login");
  await page.getByLabel("Email").fill("buyer@example.test");
  await page.getByLabel("Password").fill("not-a-real-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/temporarily unavailable/)).toBeVisible();
});

test("registration displays an accessible error when Neon Auth is unreachable", async ({ page }) => {
  await page.route("**/*", async (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/sign-up/email")) {
      await route.abort("failed");
      return;
    }
    await route.continue();
  });

  await page.goto("/register");
  await page.getByLabel("Email").fill("new-buyer@example.test");
  await page.getByLabel("Password").fill("not-a-real-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(/temporarily unavailable/)).toBeVisible();
});

test("password reset displays an accessible error when Neon Auth is unreachable", async ({ page }) => {
  await page.route("**/*", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.includes("forget-password") || pathname.includes("email-otp")) {
      await route.abort("failed");
      return;
    }
    await route.continue();
  });

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("buyer@example.test");
  await page.getByRole("button", { name: "Send reset code" }).click();
  await expect(page.getByText(/temporarily unavailable/)).toBeVisible();
});
