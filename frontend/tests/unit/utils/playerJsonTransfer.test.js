import { describe, it, expect } from "vitest";
import { BSM_JSON_VERSION } from "../../../src/utils/jsonEnvelope";
import {
  PLAYER_JSON_KINDS,
  buildPlayerExportEnvelope,
  parsePlayersImportJson,
} from "../../../src/utils/playerJsonTransfer";

describe("playerJsonTransfer", () => {
  it("builds and parses versioned global-players JSON envelopes including aliases, notes, and pending players", () => {
    const envelope = buildPlayerExportEnvelope(
      PLAYER_JSON_KINDS.GLOBAL_PLAYERS,
      [
        {
          name: "Steve",
          xuid: "2535412345678901",
          alias: "Stevie",
          notes: "Admin note",
        },
        { name: "Alex", xuid: "18446744073709551615" },
        { name: "PendingFriend", xuid: null, alias: "Pat" },
      ],
    );
    expect(envelope.version).toBe(BSM_JSON_VERSION);
    expect(envelope.kind).toBe("global-players");
    expect(envelope.players).toEqual([
      {
        name: "Steve",
        xuid: "2535412345678901",
        alias: "Stevie",
        notes: "Admin note",
      },
      { name: "Alex", xuid: "18446744073709551615" },
      { name: "PendingFriend", alias: "Pat" },
    ]);

    const parsed = parsePlayersImportJson(
      JSON.stringify(envelope),
      PLAYER_JSON_KINDS.GLOBAL_PLAYERS,
    );
    expect(parsed.errors).toEqual([]);
    expect(parsed.valid).toEqual([
      {
        name: "Steve",
        xuid: "2535412345678901",
        alias: "Stevie",
        notes: "Admin note",
      },
      { name: "Alex", xuid: "18446744073709551615" },
      { name: "PendingFriend", xuid: "", alias: "Pat" },
    ]);
  });

  it("rejects raw non-envelope arrays, wrong version, and wrong kind", () => {
    expect(() =>
      parsePlayersImportJson(
        JSON.stringify([{ name: "Steve", xuid: "123" }]),
        PLAYER_JSON_KINDS.GLOBAL_PLAYERS,
      ),
    ).toThrow(/version 1 BSM/);

    expect(() =>
      parsePlayersImportJson(
        JSON.stringify({ version: 2, kind: "global-players", players: [] }),
        PLAYER_JSON_KINDS.GLOBAL_PLAYERS,
      ),
    ).toThrow(/Unsupported JSON version/);

    expect(() =>
      parsePlayersImportJson(
        JSON.stringify({
          version: 1,
          kind: "bans",
          players: [{ name: "Steve", xuid: "123" }],
        }),
        PLAYER_JSON_KINDS.ALLOWLIST,
      ),
    ).toThrow(/Unexpected JSON kind/);
  });

  it("validates allowlist, permissions, and bans entries and reports partial errors", () => {
    const allowlistRes = parsePlayersImportJson(
      JSON.stringify({
        version: 1,
        kind: "allowlist",
        server: "Survival",
        players: [
          { name: "Steve", xuid: "123", ignoresPlayerLimit: true },
          { name: "BadXuid", xuid: "not-uint64" },
          { name: "BadFlag", ignoresPlayerLimit: "yes" },
        ],
      }),
      PLAYER_JSON_KINDS.ALLOWLIST,
    );
    expect(allowlistRes.valid).toEqual([
      { key: "steve", name: "Steve", xuid: "123", ignoresPlayerLimit: true },
    ]);
    expect(allowlistRes.errors).toHaveLength(2);

    const permRes = parsePlayersImportJson(
      JSON.stringify({
        version: 1,
        kind: "permissions",
        players: [
          { xuid: "123", permission: "OPERATOR" },
          { xuid: "456", name: "Alex", permission: "superadmin" },
        ],
      }),
      PLAYER_JSON_KINDS.PERMISSIONS,
      { resolveNameByXuid: (xuid) => (xuid === "123" ? "Steve" : "") },
    );
    expect(permRes.valid).toEqual([
      { key: "123", name: "Steve", xuid: "123", permission: "operator" },
    ]);
    expect(permRes.errors).toHaveLength(1);

    const bansRes = parsePlayersImportJson(
      JSON.stringify({
        version: 1,
        kind: "bans",
        players: [
          { xuid: "999", player_name: "Griefer", reason: "TNT" },
          { xuid: "18446744073709551616", name: "Overflow" },
        ],
      }),
      PLAYER_JSON_KINDS.BANS,
    );
    expect(bansRes.valid).toEqual([
      { key: "999", name: "Griefer", xuid: "999", reason: "TNT" },
    ]);
    expect(bansRes.errors).toHaveLength(1);
  });
});
