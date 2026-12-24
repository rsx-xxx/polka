import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildTelegramOidcAuthUrl,
  generatePkcePair,
  verifyTelegramIdToken,
} from "@/lib/telegram-oidc";

function signJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKey: crypto.KeyObject,
  alg: "RS256" | "ES256"
): string {
  const h = Buffer.from(JSON.stringify(header)).toString("base64url");
  const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const data = Buffer.from(`${h}.${p}`, "utf8");
  const sig =
    alg === "RS256"
      ? crypto.sign("sha256", data, privateKey)
      : crypto.sign("sha256", data, { key: privateKey, dsaEncoding: "ieee-p1363" });
  return `${h}.${p}.${sig.toString("base64url")}`;
}

describe("Telegram OIDC", () => {
  it("generates valid PKCE S256 pair and auth URL", () => {
    const { codeVerifier, codeChallenge } = generatePkcePair();
    expect(codeVerifier.length).toBeGreaterThanOrEqual(43);
    const expected = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
    expect(codeChallenge).toBe(expected);

    const url = new URL(
      buildTelegramOidcAuthUrl({ clientId: "12345", state: "st1", codeChallenge })
    );
    expect(url.origin + url.pathname).toBe("https://oauth.telegram.org/auth");
    expect(url.searchParams.get("client_id")).toBe("12345");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("scope")).toContain("openid");
    expect(url.searchParams.get("scope")).toContain("telegram:bot_access");
  });

  it("verifies RS256 and ES256 ID tokens and rejects tampered/expired/wrong-aud tokens", async () => {
    const rsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const ec = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
    const jwks = [
      { ...(rsa.publicKey.export({ format: "jwk" }) as crypto.JsonWebKey), kid: "r1", alg: "RS256" },
      { ...(ec.publicKey.export({ format: "jwk" }) as crypto.JsonWebKey), kid: "e1", alg: "ES256" },
    ];
    const now = Math.floor(Date.now() / 1000);
    const base = {
      iss: "https://oauth.telegram.org",
      aud: "9113911751",
      sub: "139686941",
      preferred_username: "rsx_xxx",
      iat: now,
      exp: now + 300,
    };

    const rsTok = signJwt({ alg: "RS256", kid: "r1" }, base, rsa.privateKey, "RS256");
    const ecTok = signJwt({ alg: "ES256", kid: "e1" }, base, ec.privateKey, "ES256");

    const v1 = await verifyTelegramIdToken(rsTok, "9113911751", jwks);
    expect(v1?.sub).toBe("139686941");
    expect(v1?.preferred_username).toBe("rsx_xxx");

    const v2 = await verifyTelegramIdToken(ecTok, "9113911751", jwks);
    expect(v2?.sub).toBe("139686941");

    // Wrong audience
    expect(await verifyTelegramIdToken(rsTok, "other-client", jwks)).toBeNull();
    // Expired
    const expTok = signJwt({ alg: "RS256", kid: "r1" }, { ...base, exp: now - 120 }, rsa.privateKey, "RS256");
    expect(await verifyTelegramIdToken(expTok, "9113911751", jwks)).toBeNull();
    // Tampered
    const tampered = rsTok.slice(0, -4) + "AAAA";
    expect(await verifyTelegramIdToken(tampered, "9113911751", jwks)).toBeNull();
  });
});
