/** Next may construct request.url with an internal hostname. The incoming Host
 * retains the authority the browser actually contacted. Do not trust arbitrary
 * forwarded-host headers or treat different loopback names/ports as equivalent.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true; // CLI clients do not send browser Origin headers.
  // Behind a TLS-terminating host (Cloud Run) the container sees http; the deployed
  // https origin is configured explicitly instead of trusting forwarded headers.
  if (process.env.PUBLIC_ORIGIN && origin === process.env.PUBLIC_ORIGIN) return true;
  try {
    const internal = new URL(request.url);
    const host = request.headers.get('host') ?? internal.host;
    const expected = new URL(`${internal.protocol}//${host}`);
    if (expected.host !== host || expected.username || expected.password) return false;
    return origin === expected.origin;
  } catch {
    return false;
  }
}
