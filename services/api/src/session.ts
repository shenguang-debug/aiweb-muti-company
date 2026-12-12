import { createHmac, timingSafeEqual } from "node:crypto";

type SessionBody = { uid: string; exp: number };

export function issueSession(secret: Buffer, userId: string, ttlSeconds: number, nowMs = Date.now()): { token: string; expiresAt: string } {
  const exp = nowMs + ttlSeconds * 1000;
  const body = Buffer.from(JSON.stringify({ uid: userId, exp })).toString("base64url");
  const signature = createHmac("sha256", secret).update(body).digest("base64url");
  return { token: `${body}.${signature}`, expiresAt: new Date(exp).toISOString() };
}

export function readSession(secret: Buffer, token: string, nowMs = Date.now()): string | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  if (!body || !signature) return null;
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const actual = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (actual.length !== wanted.length || !timingSafeEqual(actual, wanted)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionBody;
    if (!parsed.uid || typeof parsed.exp !== "number" || parsed.exp <= nowMs) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}
