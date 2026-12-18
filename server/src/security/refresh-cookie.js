const COOKIE_NAME = "capcinku_refresh";
const COOKIE_PATH = "/api/auth";
const REFRESH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function cookieOptions() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: COOKIE_PATH,
  };
}

function setRefreshCookie(res, token) {
  return res.cookie(COOKIE_NAME, token, {
    ...cookieOptions(),
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
}

function clearRefreshCookie(res) {
  return res.clearCookie(COOKIE_NAME, cookieOptions());
}

function getRefreshCookie(req) {
  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader !== "string") return null;

  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== COOKIE_NAME)
      continue;

    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }

  return null;
}

export { COOKIE_NAME, setRefreshCookie, clearRefreshCookie, getRefreshCookie };
