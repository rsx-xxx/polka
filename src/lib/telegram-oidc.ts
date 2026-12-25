import crypto from "node:crypto";
import { getAppBaseUrl } from "@/lib/telegram";

const OIDC_ISSUER = "https://oauth.telegram.org";
const OIDC_AUTH_ENDPOINT = "https://oauth.telegram.org/auth";
const OIDC_TOKEN_ENDPOINT = "https://oauth.telegram.org/token";
const OIDC_JWKS_URI = "https://oauth.telegram.org/.well-known/jwks.json";

export const OIDC_COOKIE_NAME = "polka_tg_oidc";

export interface TelegramOidcClaims {
  /** Opaque OpenID subject. Not the Telegram user ID, which is `id`. */
  sub: string;
  id?: number | string;
  name?: string;
  preferred_username?: string;
  picture?: string;
  iss: string;
  aud: string | string[];
  exp: number;
  iat?: number;
}

interface JwkKey extends crypto.JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

let cachedJwks: { keys: JwkKey[]; fetchedAt: number } | null = null;
const JWKS_TTL_MS = 60 * 60 * 1000;

export function getTelegramOidcConfig(): { clientId: string; clientSecret: string } | null {
  const clientId = (process.env.TELEGRAM_OIDC_CLIENT_ID || "").trim();
  const clientSecret = (process.env.TELEGRAM_OIDC_CLIENT_SECRET || "").trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function isTelegramOidcConfigured(): boolean {
  return getTelegramOidcConfig() !== null;
}

export function buildOidcRedirectUri(): string {
  return `${getAppBaseUrl()}/api/auth/telegram/callback`;
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function buildTelegramOidcAuthUrl(params: {
  clientId: string;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL(OIDC_AUTH_ENDPOINT);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", buildOidcRedirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid profile telegram:bot_access");
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export async function exchangeTelegramOidcCode(params: {
  code: string;
  codeVerifier: string;
}): Promise<{ idToken: string } | { error: string }> {
  const cfg = getTelegramOidcConfig();
  if (!cfg) return { error: "Telegram OIDC is not configured" };

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: buildOidcRedirectUri(),
    code_verifier: params.codeVerifier,
    client_id: cfg.clientId,
  });

  const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64");
  try {
    const res = await fetch(OIDC_TOKEN_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basic}`,
      },
      body: body.toString(),
      signal: AbortSignal.timeout(10000),
    });
    const data = (await res.json()) as {
      id_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!res.ok || !data.id_token) {
      return { error: data.error_description || data.error || `Token exchange failed (${res.status})` };
    }
    return { idToken: data.id_token };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Network error" };
  }
}

async function getJwks(forceRefresh = false): Promise<JwkKey[]> {
  if (!forceRefresh && cachedJwks && Date.now() - cachedJwks.fetchedAt < JWKS_TTL_MS) {
    return cachedJwks.keys;
  }
  const res = await fetch(OIDC_JWKS_URI, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`JWKS fetch failed (${res.status})`);
  const data = (await res.json()) as { keys?: JwkKey[] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  cachedJwks = { keys, fetchedAt: Date.now() };
  return keys;
}

function decodeJwtPart<T>(part: string): T | null {
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export async function verifyTelegramIdToken(
  idToken: string,
  expectedClientId: string,
  jwksOverride?: JwkKey[]
): Promise<TelegramOidcClaims | null> {
  const parts = idToken.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  const header = decodeJwtPart<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeJwtPart<TelegramOidcClaims>(payloadB64);
  if (!header?.alg || !payload?.sub) return null;

  if (payload.iss !== OIDC_ISSUER) return null;
  const audMatch = Array.isArray(payload.aud)
    ? payload.aud.includes(expectedClientId)
    : payload.aud === expectedClientId;
  if (!audMatch) return null;

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp < now - 30) return null;
  if (typeof payload.iat === "number" && payload.iat > now + 60) return null;

  const findKey = (keys: JwkKey[]) =>
    keys.find((k) => (!header.kid || k.kid === header.kid) && (!k.alg || k.alg === header.alg));

  let keys = jwksOverride ?? (await getJwks(false));
  let jwk = findKey(keys);
  if (!jwk && !jwksOverride) {
    keys = await getJwks(true);
    jwk = findKey(keys);
  }
  if (!jwk) return null;

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf8");
  const signature = Buffer.from(sigB64, "base64url");
  const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });

  let valid = false;
  if (header.alg === "RS256") {
    valid = crypto.verify("sha256", signingInput, publicKey, signature);
  } else if (header.alg === "ES256") {
    valid = crypto.verify("sha256", signingInput, { key: publicKey, dsaEncoding: "ieee-p1363" }, signature);
  } else if (header.alg === "EdDSA") {
    valid = crypto.verify(null, signingInput, publicKey, signature);
  } else {
    return null;
  }

  return valid ? payload : null;
}
