import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime.js";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoginForm, loginSchema } from "@/components/auth/login-form.tsx";

const resolver = zodResolver(loginSchema);
const run = (values) => resolver(values, undefined, { fields: {}, shouldUseNativeValidation: false });

test("valid credentials pass the resolver and are returned as values", async () => {
  const r = await run({ email: "a@b.co", password: "12345678" });
  assert.deepEqual(r.errors, {});
  assert.deepEqual(r.values, { email: "a@b.co", password: "12345678" });
});

test("empty form reports both fields", async () => {
  const r = await run({ email: "", password: "" });
  assert.equal(r.errors.email.message, "Enter a valid email address.");
  assert.equal(r.errors.password.message, "Password must be at least 8 characters.");
});

test("malformed email is rejected, password is independent", async () => {
  const r = await run({ email: "not-an-email", password: "12345678" });
  assert.ok(r.errors.email);
  assert.equal(r.errors.password, undefined);
});

test("7-character password is rejected, 8 accepted", async () => {
  assert.ok((await run({ email: "a@b.co", password: "1234567" })).errors.password);
  assert.deepEqual((await run({ email: "a@b.co", password: "12345678" })).errors, {});
});

test("the server HTML has an explicit submit method and an inactive button", () => {
  const html = renderToStaticMarkup(
    createElement(AppRouterContext.Provider, { value: { push() {} } }, createElement(LoginForm)),
  );
  assert.match(html.match(/<form\b[^>]*>/)[0], / method="post"/);
  const submit = html.match(/<button\b[^>]*type="submit"[^>]*>/)[0];
  assert.match(submit, / form="login-form"/);
  assert.match(submit, / disabled=""/);
});
