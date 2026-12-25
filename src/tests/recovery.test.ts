import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { passkeys, recoveryCodes, recoveryLinks, users } from "@/db/schema";
import {
  canRemoveAuthMethod,
  consumeRecoveryCode,
  consumeRecoveryLink,
  countUnusedRecoveryCodes,
  createRecoveryLink,
  generateRecoveryCodes,
} from "@/lib/recovery";

describe("Account recovery & last-method guard", () => {
  let adminId: number;
  let memberId: number;

  beforeEach(() => {
    db.delete(recoveryLinks).run();
    db.delete(recoveryCodes).run();
    db.delete(passkeys).run();
    db.delete(users).run();

    const [admin] = db
      .insert(users)
      .values({
        username: "admin_rec",
        displayName: "Admin",
        telegramId: "1001",
        isAdmin: true,
      })
      .returning()
      .all();
    adminId = admin.id;

    const [member] = db
      .insert(users)
      .values({
        username: "member_rec",
        displayName: "Member",
        telegramId: "2002",
        isAdmin: false,
      })
      .returning()
      .all();
    memberId = member.id;
  });

  it("generates one-time recovery codes, consumes once, and rejects reuse", () => {
    const codes = generateRecoveryCodes(memberId, 4);
    expect(codes).toHaveLength(4);
    expect(countUnusedRecoveryCodes(memberId)).toBe(4);

    // Case- and dash-insensitive consumption
    const raw = codes[0].toLowerCase().replace("-", " ");
    const recovered = consumeRecoveryCode("member_rec", raw);
    expect(recovered?.id).toBe(memberId);
    expect(countUnusedRecoveryCodes(memberId)).toBe(3);

    // Cannot reuse the same code
    expect(consumeRecoveryCode("member_rec", codes[0])).toBeNull();
    // Wrong username fails
    expect(consumeRecoveryCode("admin_rec", codes[1])).toBeNull();
  });

  it("replaces previous unused recovery codes when regenerated", () => {
    const first = generateRecoveryCodes(memberId, 3);
    const second = generateRecoveryCodes(memberId, 3);
    expect(countUnusedRecoveryCodes(memberId)).toBe(3);
    expect(consumeRecoveryCode("member_rec", first[0])).toBeNull();
    expect(consumeRecoveryCode("member_rec", second[0])?.id).toBe(memberId);
  });

  it("creates single-use admin recovery links that expire and cannot be reused", () => {
    const { token } = createRecoveryLink(memberId, adminId, 60_000);
    const recovered = consumeRecoveryLink(token);
    expect(recovered?.id).toBe(memberId);
    expect(consumeRecoveryLink(token)).toBeNull();

    const expired = createRecoveryLink(memberId, adminId, -1_000);
    expect(consumeRecoveryLink(expired.token)).toBeNull();
  });

  it("blocks removing the last active auth method", () => {
    // Only Telegram linked, 0 passkeys -> cannot unlink Telegram
    expect(canRemoveAuthMethod(memberId, "telegram")).toBe(false);

    // Add 1 passkey -> can unlink Telegram OR delete passkey (since Telegram is linked)
    db.insert(passkeys)
      .values({ id: "pk-1", userId: memberId, publicKey: "pub1" })
      .run();
    expect(canRemoveAuthMethod(memberId, "telegram")).toBe(true);
    expect(canRemoveAuthMethod(memberId, "passkey")).toBe(true);

    // Unlink Telegram -> now only 1 passkey left, cannot delete it
    db.update(users).set({ telegramId: null }).run();
    expect(canRemoveAuthMethod(memberId, "passkey")).toBe(false);

    // Add 2nd passkey -> can delete one passkey
    db.insert(passkeys)
      .values({ id: "pk-2", userId: memberId, publicKey: "pub2" })
      .run();
    expect(canRemoveAuthMethod(memberId, "passkey")).toBe(true);
  });
});
