import test from "node:test";
import assert from "node:assert/strict";
import { emitContractDts } from "../../packages/api-client/scripts/openapi-to-dts.mjs";

test("emitContractDts handles primitives, refs, combinators, discriminators, and operations", () => {
  const output = emitContractDts({
    openapi: "3.1.0",
    paths: {
      "/api/items/{item_id}": {
        get: {
          operationId: "get_item",
          summary: "Get Item",
          parameters: [
            {
              name: "item_id",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
            {
              name: "verbose",
              in: "query",
              required: false,
              schema: { anyOf: [{ type: "boolean" }, { type: "null" }] },
            },
          ],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Item" },
                },
              },
            },
          },
        },
        post: {
          operationId: "create_item",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Item" },
              },
            },
          },
          responses: {
            204: { description: "No Content" },
          },
        },
      },
    },
    components: {
      schemas: {
        JsonValue: {},
        KindA: {
          type: "object",
          properties: {
            kind: { const: "a", default: "a", type: "string" },
            value: { type: "integer" },
          },
          required: ["value"],
        },
        KindB: {
          type: "object",
          properties: {
            kind: { const: "b", default: "b", type: "string" },
            tags: { type: "array", items: { type: "string" } },
          },
          required: ["tags"],
        },
        Item: {
          type: "object",
          properties: {
            id: { type: "string" },
            "dot.key": { type: ["string", "null"] },
            status: { enum: ["active", "archived"], type: "string" },
            payload: {
              oneOf: [
                { $ref: "#/components/schemas/KindA" },
                { $ref: "#/components/schemas/KindB" },
              ],
              discriminator: {
                propertyName: "kind",
                mapping: {
                  a: "#/components/schemas/KindA",
                  b: "#/components/schemas/KindB",
                },
              },
            },
            meta: {
              type: "object",
              additionalProperties: { $ref: "#/components/schemas/JsonValue" },
            },
          },
          required: ["id", "status"],
        },
      },
    },
  });

  assert.match(output, /export interface paths \{/);
  assert.match(output, /export interface components \{/);
  assert.match(output, /export interface operations \{/);
  assert.match(output, /JsonValue: unknown;/);
  // Discriminator properties are promoted to required literal types for union narrowing.
  assert.match(output, /KindA: \{[\s\S]*kind: "a";/);
  assert.match(output, /KindB: \{[\s\S]*kind: "b";/);
  assert.match(output, /"dot\.key"\?: string \| null;/);
  assert.match(output, /status: "active" \| "archived";/);
  assert.match(output, /query\?: \{\nverbose\?: boolean \| null;\n\};/);
  assert.match(output, /path: \{\nitem_id: string;\n\};/);
  assert.match(
    output,
    /requestBody: \{\ncontent: \{\n"application\/json": components\["schemas"\]\["Item"\];/,
  );
  assert.match(output, /204: \{[\s\S]*content\?: never;/);
});
