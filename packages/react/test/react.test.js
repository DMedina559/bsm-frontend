import test from "node:test";
import assert from "node:assert/strict";
import * as reactHooks from "@bedrock-server-manager/react";

test("exports all platform-agnostic hooks without browser globals", () => {
  assert.equal(typeof reactHooks.useStableCallback, "function");
  assert.equal(typeof reactHooks.useOperationsStore, "function");
  assert.equal(typeof reactHooks.useServerSnapshot, "function");
  assert.equal(typeof reactHooks.useMetricFormatter, "function");
  assert.equal(typeof reactHooks.useTimeFormatter, "function");
  assert.equal(typeof reactHooks.useLiveSubscription, "function");
});
