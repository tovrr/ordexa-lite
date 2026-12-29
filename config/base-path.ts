/**
 * Path prefix of the static export, from the `BASE_PATH` build variable.
 *
 * GitHub Pages serves a repository under `/<repo>/`, not at the root of the
 * host. `STATIC_EXPORT=1 BASE_PATH=/<repo> npm run build` prefixes every
 * link and asset accordingly. Read at build time only, and only for the static
 * export: the regular server build ignores it.
 *
 * Returns "" (no prefix) or a path with a leading "/" and no trailing "/",
 * which is the form Next.js requires. Missing or extra slashes at either end
 * are fixed; anything that is not a plain URL path throws.
 */
export function readBasePath(
  env: Record<string, string | undefined> = process.env,
): string {
  if (env.STATIC_EXPORT !== "1") return "";
  const raw = env.BASE_PATH ?? "";
  const path = raw.trim().replace(/^\/+|\/+$/g, "");
  if (path === "") return "";
  const valid = path
    .split("/")
    .every((s) => /^[A-Za-z0-9._~-]+$/.test(s) && s !== "." && s !== "..");
  if (!valid) {
    throw new Error(
      `Invalid BASE_PATH ${JSON.stringify(raw)}: expected a URL path such as "/ordexa-lite" ` +
        `(letters, digits, "-", "_", ".", "~", with "/" between segments), not a full URL or a file path.`,
    );
  }
  return `/${path}`;
}
