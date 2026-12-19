export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  const backendBase = (process.env.BACKEND_URL || "").replace(/\/$/, "");
  if (!backendBase) {
    return res.status(500).json({ message: "BACKEND_URL belum diset." });
  }

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const rawPath = (url.searchParams.get("__path") || "").replace(/^\/+/, "");
  url.searchParams.delete("__path");
  const qs = url.searchParams.toString();
  const targetUrl = `${backendBase}/api/${rawPath}${qs ? `?${qs}` : ""}`;

  const headers = {};
  for (const key of [
    "cookie",
    "authorization",
    "content-type",
    "accept",
    "user-agent",
  ]) {
    if (req.headers[key]) headers[key] = req.headers[key];
  }

  let body;
  if (!["GET", "HEAD"].includes(req.method)) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    if (chunks.length) body = Buffer.concat(chunks);
  }

  const upstream = await fetch(targetUrl, {
    method: req.method,
    headers,
    body,
    redirect: "manual",
  });

  upstream.headers.forEach((value, key) => {
    const k = key.toLowerCase();
    if (
      [
        "set-cookie",
        "content-encoding",
        "content-length",
        "transfer-encoding",
        "connection",
      ].includes(k)
    )
      return;
    res.setHeader(key, value);
  });

  const cookies = upstream.headers.getSetCookie?.() || [];
  const rawCookie = upstream.headers.get("set-cookie");
  const finalCookies = (
    cookies.length ? cookies : rawCookie ? [rawCookie] : []
  ).map((c) =>
    c
      .replace(/;\s*Domain=[^;]+/i, "")
      .replace(/;\s*SameSite=None/i, "; SameSite=Lax"),
  );
  if (finalCookies.length) res.setHeader("set-cookie", finalCookies);
  if (rawPath.startsWith("auth/")) res.setHeader("Cache-Control", "no-store");

  console.log("[proxy]", {
    method: req.method,
    path: rawPath,
    hasCookie: Boolean(req.headers.cookie?.includes("capcinku_refresh")),
    status: upstream.status,
    hasSetCookie: finalCookies.length > 0,
  });

  const data = Buffer.from(await upstream.arrayBuffer());
  return res.status(upstream.status).send(data);
}
