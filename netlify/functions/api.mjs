import { createHmac, createSign, randomUUID, timingSafeEqual } from "node:crypto";

const DB = "https://matal-website-default-rtdb.firebaseio.com";
const encoder = new TextEncoder();
let cachedToken = null;
let cachedTokenUntil = 0;

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });

function b64u(value) {
  return Buffer.from(value).toString("base64url");
}

function cookieValue(request, name) {
  const raw = request.headers.get("cookie") || "";
  const pair = raw.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return pair ? pair.slice(name.length + 1) : "";
}

function signSession(secret, exp) {
  const payload = b64u(JSON.stringify({ exp, nonce: randomUUID() }));
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function validSession(request, env) {
  const token = cookieValue(request, "matal_admin");
  if (!token || !env.SESSION_SECRET) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = createHmac("sha256", env.SESSION_SECRET).update(payload).digest();
  let actual;
  try { actual = Buffer.from(signature, "base64url"); } catch { return false; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return Number.isFinite(data.exp) && data.exp > Date.now();
  } catch { return false; }
}

function serviceAccount(env) {
  if (!env.FIREBASE_SERVICE_ACCOUNT) throw new Error("Firebase service account secret is missing");
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  if (!sa.client_email || !sa.private_key) throw new Error("Firebase service account secret is invalid");
  return sa;
}

async function accessToken(env) {
  if (cachedToken && Date.now() < cachedTokenUntil) return cachedToken;
  const sa = serviceAccount(env);
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64u(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.database",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const assertionInput = `${head}.${claim}`;
  const signer = createSign("RSA-SHA256");
  signer.update(assertionInput);
  signer.end();
  const assertion = `${assertionInput}.${signer.sign(sa.private_key, "base64url")}`;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.access_token) throw new Error("Firebase authentication failed");
  cachedToken = result.access_token;
  cachedTokenUntil = Date.now() + Math.max(60, (result.expires_in || 3600) - 120) * 1000;
  return cachedToken;
}

async function firebaseRequest(env, method = "GET", body) {
  const token = await accessToken(env);
  const response = await fetch(`${DB}/site.json`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error("Firebase database request failed");
  return response.status === 204 ? null : response.json();
}

async function readContent(env) {
  return await firebaseRequest(env) || {
    initialized: false, services: [], portfolio: [], socialLinks: [],
  };
}

function validImage(value) {
  return typeof value === "string" &&
    (value.startsWith("https://") ||
     (/^data:image\/(?:webp|jpeg|png);base64,/.test(value) && value.length <= 3_500_000));
}

function safeContent(c) {
  if (!c || typeof c !== "object" || Array.isArray(c)) throw new Error("Invalid content");
  for (const key of ["services", "portfolio", "socialLinks"]) {
    if (!Array.isArray(c[key]) || c[key].length > 100) throw new Error(`Invalid ${key}`);
  }
  for (const item of [...c.services, ...c.portfolio]) {
    if (!item.id || typeof item.title !== "string" || !validImage(item.image)) {
      throw new Error("بيانات الصورة أو العنصر غير صحيحة");
    }
    if (item.description && String(item.description).length > 3000) throw new Error("Text too long");
    if (item.gallery && (
      !Array.isArray(item.gallery) || item.gallery.length > 30 ||
      item.gallery.some(url => !validImage(url))
    )) throw new Error("Invalid gallery");
  }
  for (const item of c.socialLinks) {
    if (!item.id || !item.label || typeof item.url !== "string" || !/^https:\/\//.test(item.url)) {
      throw new Error("Invalid social link");
    }
  }
  return {
    initialized: true,
    services: c.services,
    portfolio: c.portfolio,
    socialLinks: c.socialLinks,
  };
}

function cookie(token, maxAge) {
  return `matal_admin=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

async function handle(request, context) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, "").replace(/\/+$/, "");
  const env = context.environment?.variables || process.env;

  if (["POST", "PUT", "DELETE", "PATCH"].includes(request.method) &&
      ["login", "logout", "content"].includes(path)) {
    const origin = request.headers.get("origin");
    if (origin && origin !== url.origin) return json({ error: "Origin rejected" }, 403);
  }

  if (request.method === "GET" && path === "session") {
    return json({ authenticated: validSession(request, env) });
  }

  if (request.method === "GET" && path === "content") {
    try {
      return json(await readContent(env), 200, { "cache-control": "public, max-age=60" });
    } catch {
      return json({ initialized: false, services: [], portfolio: [], socialLinks: [] });
    }
  }

  if (request.method === "POST" && path === "login") {
    const body = await request.json().catch(() => ({}));
    if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) {
      return json({ error: "إعدادات الدخول غير مكتملة على السيرفر" }, 503);
    }
    if (typeof body.password !== "string" || body.password.length > 256 ||
        body.password !== env.ADMIN_PASSWORD) {
      return json({ error: "كود الدخول غير صحيح" }, 401, {
        "set-cookie": cookie("", 0),
      });
    }
    const token = signSession(env.SESSION_SECRET, Date.now() + 8 * 60 * 60 * 1000);
    return json({ ok: true }, 200, {
      "set-cookie": cookie(token, 28800),
      "cache-control": "no-store",
    });
  }

  if (request.method === "POST" && path === "logout") {
    return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });
  }

  if (!validSession(request, env)) return json({ error: "يلزم تسجيل الدخول" }, 401);

  if (request.method === "PUT" && path === "content") {
    try {
      const content = safeContent(await request.json());
      await firebaseRequest(env, "PUT", content);
      return json({ ok: true });
    } catch (error) {
      return json({ error: error.message || "تعذر الحفظ" }, 400);
    }
  }

  if (request.method === "POST" && path === "upload") {
    return json({ error: "رفع الملفات المباشر متوقف. لوحة الإدارة تضغط الصور وتحفظها بأمان في قاعدة البيانات." }, 410);
  }

  return json({ error: "Not found" }, 404);
}

export const config = { path: "/api/*" };

export default async function handler(request, context) {
  try {
    return await handle(request, context);
  } catch {
    return json({ error: "Server error" }, 500);
  }
}
