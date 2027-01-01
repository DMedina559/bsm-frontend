import test from "node:test";
import assert from "node:assert/strict";
import {
  formatByteValue,
  isSafeSettingPath,
  isSafeUrl,
  sortServers,
  settingField,
  validatePluginSchema,
  isValidXuid,
} from "@bedrock-server-manager/domain";

test("formats metrics and validates URLs, XUIDs, and setting paths", () => {
  assert.match(formatByteValue(1024), /1/);
  assert.equal(isSafeUrl("https://example.com"), true);
  assert.equal(isSafeUrl("javascript:alert(1)"), false);
  assert.equal(isSafeSettingPath("web.port"), true);
  assert.equal(isSafeSettingPath("__proto__.polluted"), false);
  assert.ok(settingField("web.port").label);
  assert.deepEqual(
    sortServers([{ name: "b" }, { name: "a" }], "name").map((s) => s.name),
    ["a", "b"],
  );
  assert.equal(isValidXuid("2535412345678901"), true);
});

test("validates Plugin UI schemas without browser globals", () => {
  const result = validatePluginSchema({
    type: "Card",
    props: { title: "Status" },
    children: [{ type: "Text", props: { content: "Ready" } }],
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});
