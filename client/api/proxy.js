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

  const headers = { ...req.headers };
  delete headers.host;
  delete headers["content-length"];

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
  if (cookies.length) res.setHeader("set-cookie", cookies);

  const data = Buffer.from(await upstream.arrayBuffer());
  return res.status(upstream.status).send(data);
}
