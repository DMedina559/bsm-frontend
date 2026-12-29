import { expect, it } from "vitest";
import { fixtureResponse } from "../support/fixtures";
import { assertApiRequest, assertApiResponse } from "../support/apiContract";

const reads = [
  "/api/v1/account",
  "/api/v1/servers",
  "/api/v1/info",
  "/api/v1/themes",
  "/api/v1/plugins/pages",
  "/api/v1/plugins",
  "/api/v1/settings/get",
  "/api/v1/players/get",
  "/api/v1/users/list",
  "/api/v1/audit-log/list",
  "/api/v1/tasks/list",
  "/api/v1/downloads/list",
  "/api/v1/content/worlds",
  "/api/v1/content/addons",
  "/api/v1/logs/history?topic=app_log",
  ...[
    "settings/get",
    "properties/get",
    "allowlist/get",
    "permissions/get",
    "bans/get",
    "backups",
    "addons",
    "process_info",
  ].map((suffix) => `/api/v1/server/Survival/${suffix}`),
];
it.each(reads)("uses a backend-valid fixture for GET %s", (url) => {
  assertApiResponse(
    "GET",
    url,
    fixtureResponse(new URL(url, "http://bsm.test")),
  );
});
it("uses a backend-valid reauthentication fixture", () => {
  assertApiResponse(
    "POST",
    "/api/v1/auth/reauth",
    fixtureResponse(new URL("http://bsm.test/api/v1/auth/reauth")),
  );
});
it("rejects stale request fields, response wrappers and property value types", () => {
  expect(() =>
    assertApiRequest("POST", "/api/v1/server/Survival/addon/subpack", {
      pack_uuid: "pack",
      pack_type: "behavior",
      subpack_pack: "high",
    }),
  ).toThrow();
  expect(() =>
    assertApiResponse("GET", "/api/v1/server/Survival/backups", {
      status: "success",
      details: { all_backups: {} },
    }),
  ).toThrow();
  expect(() =>
    assertApiResponse("GET", "/api/v1/server/Survival/properties/get", {
      status: "success",
      properties: { "max-players": 20 },
      raw_content: "",
    }),
  ).toThrow();
});

it.each([400, 401, 403, 404, 409, 422, 500])(
  "uses the configured backend error model for HTTP %s",
  (status) => {
    assertApiResponse(
      "POST",
      "/api/v1/server/Survival/addon/subpack",
      {
        error: {
          code: "validation_error",
          message: "Invalid request.",
          details: {
            errors: [{ location: ["body", "subpack_name"], code: "missing" }],
          },
        },
      },
      status,
    );
  },
);
