const HTTP_METHODS = [
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
];

const PARAMETER_LOCATIONS = ["query", "header", "path", "cookie"];
const IDENTIFIER_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const UNSIGNED_INT_RE = /^(?:0|[1-9]\d*)$/;

function formatPropertyKey(key) {
  return IDENTIFIER_RE.test(key) ? key : JSON.stringify(key);
}

function formatResponseKey(key) {
  return UNSIGNED_INT_RE.test(key) || IDENTIFIER_RE.test(key)
    ? key
    : JSON.stringify(key);
}

function escapeJsDoc(text) {
  return String(text).replaceAll("*/", "*\\/");
}

function formatJsDoc(lines) {
  const cleaned = lines
    .flatMap((line) => String(line).split(/\r?\n/))
    .map((line) => escapeJsDoc(line.trim()))
    .filter(Boolean);
  if (!cleaned.length) return "";
  if (cleaned.length === 1) return `/** ${cleaned[0]} */\n`;
  return `/**\n${cleaned.map((line) => ` * ${line}`).join("\n")}\n */\n`;
}

function schemaJsDoc(schema) {
  if (!schema || typeof schema !== "object") return "";
  const lines = [];
  if (schema.title) lines.push(schema.title);
  if (schema.description) lines.push(`@description ${schema.description}`);
  if (schema.format) lines.push(`Format: ${schema.format}`);
  if (schema.default !== undefined) {
    const value =
      typeof schema.default === "string"
        ? schema.default
        : JSON.stringify(schema.default);
    lines.push(value ? `@default ${value}` : "@default");
  }
  return formatJsDoc(lines);
}

function decodePointerSegment(segment) {
  return decodeURIComponent(
    segment.replaceAll("~1", "/").replaceAll("~0", "~"),
  );
}

function resolvePointer(spec, ref) {
  if (typeof ref !== "string" || !ref.startsWith("#/")) return undefined;
  let current = spec;
  for (const segment of ref.slice(2).split("/")) {
    if (current == null || typeof current !== "object") return undefined;
    current = current[decodePointerSegment(segment)];
  }
  return current;
}

function refToType(ref) {
  if (typeof ref !== "string") return "unknown";
  if (ref.startsWith("#/components/schemas/")) {
    const name = decodePointerSegment(
      ref.slice("#/components/schemas/".length),
    );
    return `components["schemas"][${JSON.stringify(name)}]`;
  }
  if (ref.startsWith("#/$defs/")) {
    const name = decodePointerSegment(ref.slice("#/$defs/".length));
    return `$defs[${JSON.stringify(name)}]`;
  }
  if (ref.startsWith("#/components/")) {
    const [section, ...rest] = ref
      .slice("#/components/".length)
      .split("/")
      .map(decodePointerSegment);
    if (section && rest.length === 1) {
      return `components[${JSON.stringify(section)}][${JSON.stringify(rest[0])}]`;
    }
  }
  return "unknown";
}

function emitLiteral(value) {
  if (value === null) return "null";
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(emitLiteral).join(", ")}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value).map(
      ([k, v]) => `${formatPropertyKey(k)}: ${emitLiteral(v)};`,
    );
    return `{ ${entries.join(" ")} }`;
  }
  return "unknown";
}

function isSimpleType(typeStr) {
  const trimmed = typeStr.trim();
  if (!trimmed) return true;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "(" || ch === "{" || ch === "[" || ch === "<") {
      depth++;
    } else if (ch === ")" || ch === "}" || ch === "]" || ch === ">") {
      depth--;
    } else if (depth === 0 && (ch === "|" || ch === "&")) {
      return false;
    }
  }
  return true;
}

function hasTopLevelUnion(typeStr) {
  const trimmed = typeStr.trim();
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "(" || ch === "{" || ch === "[" || ch === "<") {
      depth++;
    } else if (ch === ")" || ch === "}" || ch === "]" || ch === ">") {
      depth--;
    } else if (depth === 0 && ch === "|") {
      return true;
    }
  }
  return false;
}

function wrapForArray(typeStr) {
  return isSimpleType(typeStr) ? typeStr : `(${typeStr})`;
}

function wrapForIntersection(typeStr) {
  return hasTopLevelUnion(typeStr) ? `(${typeStr})` : typeStr;
}

function dedupeTypes(types) {
  const seen = new Set();
  const result = [];
  for (const type of types) {
    if (!seen.has(type)) {
      seen.add(type);
      result.push(type);
    }
  }
  return result;
}

function collectDiscriminatorOverrides(spec) {
  const overrides = new Map();

  function addOverride(schemaName, propertyName, value) {
    if (!overrides.has(schemaName)) overrides.set(schemaName, new Map());
    const props = overrides.get(schemaName);
    if (!props.has(propertyName)) props.set(propertyName, new Set());
    props.get(propertyName).add(value);
  }

  function visit(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (
      node.discriminator &&
      typeof node.discriminator === "object" &&
      typeof node.discriminator.propertyName === "string" &&
      node.discriminator.mapping &&
      typeof node.discriminator.mapping === "object"
    ) {
      const propName = node.discriminator.propertyName;
      for (const [discValue, ref] of Object.entries(
        node.discriminator.mapping,
      )) {
        if (
          typeof ref === "string" &&
          ref.startsWith("#/components/schemas/")
        ) {
          const schemaName = decodePointerSegment(
            ref.slice("#/components/schemas/".length),
          );
          addOverride(schemaName, propName, discValue);
        }
      }
    }
    for (const value of Object.values(node)) {
      if (value && typeof value === "object") visit(value);
    }
  }

  visit(spec);
  return overrides;
}

function emitObjectSchema(schema, ctx, discriminatorProps = null) {
  const properties =
    schema.properties && typeof schema.properties === "object"
      ? schema.properties
      : null;
  const required = new Set(
    Array.isArray(schema.required) ? schema.required : [],
  );
  const propKeys = properties ? Object.keys(properties) : [];
  const extraDiscProps = discriminatorProps
    ? [...discriminatorProps.keys()].filter((k) => !propKeys.includes(k))
    : [];
  const hasExplicitProps = propKeys.length > 0 || extraDiscProps.length > 0;
  const additional = schema.additionalProperties;

  if (!hasExplicitProps) {
    if (additional === false) return "Record<string, never>";
    if (additional && typeof additional === "object") {
      return `{\n[key: string]: ${emitSchema(additional, ctx)};\n}`;
    }
    return "{\n[key: string]: unknown;\n}";
  }

  const lines = [];
  for (const key of propKeys) {
    const propSchema = properties[key];
    const discValues = discriminatorProps?.get(key);
    const isRequired = required.has(key) || Boolean(discValues);
    const doc = schemaJsDoc(propSchema);
    const valueType = discValues
      ? [...discValues].map(emitLiteral).join(" | ")
      : emitSchema(propSchema, ctx);
    lines.push(
      `${doc}${formatPropertyKey(key)}${isRequired ? "" : "?"}: ${valueType};`,
    );
  }
  for (const key of extraDiscProps) {
    const discValues = discriminatorProps.get(key);
    lines.push(
      `${formatPropertyKey(key)}: ${[...discValues].map(emitLiteral).join(" | ")};`,
    );
  }

  const objectType = `{\n${lines.join("\n")}\n}`;
  if (additional === true) {
    return `${objectType} & {\n[key: string]: unknown;\n}`;
  }
  if (additional && typeof additional === "object") {
    return `${objectType} & {\n[key: string]: ${emitSchema(additional, ctx)};\n}`;
  }
  return objectType;
}

function emitTypedSchema(typeName, schema, ctx, discriminatorProps = null) {
  switch (typeName) {
    case "string":
      return "string";
    case "number":
    case "integer":
      return "number";
    case "boolean":
      return "boolean";
    case "null":
      return "null";
    case "array": {
      if (Array.isArray(schema.prefixItems)) {
        const tupleItems = schema.prefixItems.map((item) =>
          emitSchema(item, ctx),
        );
        if (schema.items && typeof schema.items === "object") {
          tupleItems.push(
            `...${wrapForArray(emitSchema(schema.items, ctx))}[]`,
          );
        }
        return `[${tupleItems.join(", ")}]`;
      }
      if (schema.items !== undefined) {
        return `${wrapForArray(emitSchema(schema.items, ctx))}[]`;
      }
      return "unknown[]";
    }
    case "object":
      return emitObjectSchema(schema, ctx, discriminatorProps);
    default:
      return "unknown";
  }
}

function emitSchema(schema, ctx, discriminatorProps = null) {
  if (schema === true) return "unknown";
  if (schema === false) return "never";
  if (!schema || typeof schema !== "object") return "unknown";

  const applyNullable = (typeStr) => {
    if (schema.nullable !== true) return typeStr;
    if (typeStr === "null" || /(?:^|\|\s*)null(?:\s*\||$)/.test(typeStr)) {
      return typeStr;
    }
    return `${typeStr} | null`;
  };

  if (typeof schema.$ref === "string") {
    return applyNullable(refToType(schema.$ref));
  }

  if (Object.prototype.hasOwnProperty.call(schema, "const")) {
    return applyNullable(emitLiteral(schema.const));
  }

  if (Array.isArray(schema.enum)) {
    if (!schema.enum.length) return "never";
    const union = dedupeTypes(schema.enum.map(emitLiteral)).join(" | ");
    return applyNullable(union);
  }

  const intersectionParts = [];

  if (Array.isArray(schema.allOf) && schema.allOf.length) {
    for (const member of schema.allOf) {
      intersectionParts.push(wrapForIntersection(emitSchema(member, ctx)));
    }
  }

  if (Array.isArray(schema.anyOf) && schema.anyOf.length) {
    const union = dedupeTypes(
      schema.anyOf.map((member) => emitSchema(member, ctx)),
    ).join(" | ");
    intersectionParts.push(wrapForIntersection(union));
  }

  if (Array.isArray(schema.oneOf) && schema.oneOf.length) {
    const union = dedupeTypes(
      schema.oneOf.map((member) => emitSchema(member, ctx)),
    ).join(" | ");
    intersectionParts.push(wrapForIntersection(union));
  }

  const hasObjectFields =
    Boolean(schema.properties) ||
    schema.additionalProperties !== undefined ||
    Boolean(discriminatorProps);
  const hasArrayFields =
    schema.items !== undefined || Array.isArray(schema.prefixItems);

  if (Array.isArray(schema.type)) {
    const union = dedupeTypes(
      schema.type.map((t) =>
        emitTypedSchema(t, schema, ctx, discriminatorProps),
      ),
    ).join(" | ");
    intersectionParts.push(wrapForIntersection(union));
  } else if (typeof schema.type === "string") {
    if (
      schema.type !== "object" ||
      hasObjectFields ||
      intersectionParts.length === 0
    ) {
      intersectionParts.push(
        wrapForIntersection(
          emitTypedSchema(schema.type, schema, ctx, discriminatorProps),
        ),
      );
    }
  } else if (hasObjectFields) {
    intersectionParts.push(
      wrapForIntersection(emitObjectSchema(schema, ctx, discriminatorProps)),
    );
  } else if (hasArrayFields) {
    intersectionParts.push(
      wrapForIntersection(emitTypedSchema("array", schema, ctx)),
    );
  }

  if (!intersectionParts.length) {
    return applyNullable("unknown");
  }

  const combined =
    intersectionParts.length === 1
      ? intersectionParts[0].replace(/^\((.*)\)$/, (_, inner) =>
          hasTopLevelUnion(inner) && schema.nullable === true
            ? inner
            : intersectionParts[0],
        )
      : intersectionParts.join(" & ");

  // Unwrap redundant outer parens when there is a single union with no intersection.
  if (
    intersectionParts.length === 1 &&
    combined.startsWith("(") &&
    combined.endsWith(")") &&
    !isSimpleType(combined.slice(1, -1))
  ) {
    return applyNullable(combined.slice(1, -1));
  }

  return applyNullable(combined);
}

function resolveParameters(rawParams, ctx) {
  if (!Array.isArray(rawParams)) return [];
  const resolved = [];
  for (const param of rawParams) {
    if (!param || typeof param !== "object") continue;
    const target =
      typeof param.$ref === "string"
        ? resolvePointer(ctx.spec, param.$ref)
        : param;
    if (target && typeof target === "object" && target.name && target.in) {
      resolved.push(target);
    }
  }
  return resolved;
}

function mergeParameters(pathParams, opParams, ctx) {
  const merged = new Map();
  for (const param of resolveParameters(pathParams, ctx)) {
    merged.set(`${param.in}:${param.name}`, param);
  }
  for (const param of resolveParameters(opParams, ctx)) {
    merged.set(`${param.in}:${param.name}`, param);
  }
  return [...merged.values()];
}

function emitParametersBlock(params, ctx) {
  const grouped = new Map(PARAMETER_LOCATIONS.map((loc) => [loc, []]));
  for (const param of params) {
    if (grouped.has(param.in)) grouped.get(param.in).push(param);
  }

  const lines = [];
  for (const loc of PARAMETER_LOCATIONS) {
    const entries = grouped.get(loc);
    if (!entries.length) {
      lines.push(`${loc}?: never;`);
      continue;
    }
    const anyRequired = entries.some(
      (param) => param.required === true || loc === "path",
    );
    const fields = entries.map((param) => {
      const isRequired = param.required === true || loc === "path";
      const doc = param.description
        ? formatJsDoc([`@description ${param.description}`])
        : "";
      const paramType = param.schema
        ? emitSchema(param.schema, ctx)
        : "unknown";
      return `${doc}${formatPropertyKey(param.name)}${isRequired ? "" : "?"}: ${paramType};`;
    });
    lines.push(`${loc}${anyRequired ? "" : "?"}: {\n${fields.join("\n")}\n};`);
  }
  return `parameters: {\n${lines.join("\n")}\n};`;
}

function emitRequestBody(rawRequestBody, ctx) {
  if (!rawRequestBody || typeof rawRequestBody !== "object") {
    return "requestBody?: never;";
  }
  const rb =
    typeof rawRequestBody.$ref === "string"
      ? resolvePointer(ctx.spec, rawRequestBody.$ref)
      : rawRequestBody;
  if (!rb || typeof rb !== "object" || !rb.content) {
    return "requestBody?: never;";
  }
  const mediaEntries = Object.entries(rb.content).map(([mediaType, media]) => {
    const typeStr =
      media && typeof media === "object" && media.schema !== undefined
        ? emitSchema(media.schema, ctx)
        : "unknown";
    return `${JSON.stringify(mediaType)}: ${typeStr};`;
  });
  const required = rb.required === true;
  return `requestBody${required ? "" : "?"}: {\ncontent: {\n${mediaEntries.join("\n")}\n};\n};`;
}

function emitResponses(rawResponses, ctx) {
  if (!rawResponses || typeof rawResponses !== "object") {
    return "responses: Record<string, never>;";
  }
  const entries = Object.entries(rawResponses).map(([status, rawResp]) => {
    const resp =
      rawResp && typeof rawResp === "object" && typeof rawResp.$ref === "string"
        ? resolvePointer(ctx.spec, rawResp.$ref)
        : rawResp;
    const doc =
      resp && typeof resp === "object" && resp.description
        ? formatJsDoc([`@description ${resp.description}`])
        : "";
    const headersLines = ["[name: string]: unknown;"];
    if (resp && typeof resp === "object" && resp.headers) {
      for (const [headerName, rawHeader] of Object.entries(resp.headers)) {
        const header =
          rawHeader &&
          typeof rawHeader === "object" &&
          typeof rawHeader.$ref === "string"
            ? resolvePointer(ctx.spec, rawHeader.$ref)
            : rawHeader;
        if (!header || typeof header !== "object") continue;
        const headerType = header.schema
          ? emitSchema(header.schema, ctx)
          : "unknown";
        headersLines.unshift(
          `${formatPropertyKey(headerName)}${header.required ? "" : "?"}: ${headerType};`,
        );
      }
    }
    const contentEntries =
      resp && typeof resp === "object" && resp.content
        ? Object.entries(resp.content).map(([mediaType, media]) => {
            const typeStr =
              media && typeof media === "object" && media.schema !== undefined
                ? emitSchema(media.schema, ctx)
                : "unknown";
            return `${JSON.stringify(mediaType)}: ${typeStr};`;
          })
        : [];
    const contentBlock = contentEntries.length
      ? `content: {\n${contentEntries.join("\n")}\n};`
      : "content?: never;";
    return `${doc}${formatResponseKey(status)}: {\nheaders: {\n${headersLines.join("\n")}\n};\n${contentBlock}\n};`;
  });
  return `responses: {\n${entries.join("\n")}\n};`;
}

function emitOperationBody(pathParams, op, ctx) {
  const params = mergeParameters(pathParams, op.parameters, ctx);
  return `{\n${emitParametersBlock(params, ctx)}\n${emitRequestBody(op.requestBody, ctx)}\n${emitResponses(op.responses, ctx)}\n}`;
}

function operationJsDoc(op) {
  if (!op || typeof op !== "object") return "";
  const lines = [];
  if (op.summary) lines.push(op.summary);
  if (op.description) lines.push(`@description ${op.description}`);
  return formatJsDoc(lines);
}

/**
 * Emit a standalone TypeScript declaration string (`paths`, `webhooks`,
 * `components`, `$defs`, and `operations`) from a parsed OpenAPI 3.x document.
 */
export function emitContractDts(spec) {
  if (!spec || typeof spec !== "object") {
    throw new TypeError("OpenAPI document must be an object");
  }

  const ctx = {
    spec,
    discriminators: collectDiscriminatorOverrides(spec),
  };

  const operationEntries = [];
  const pathEntries = [];

  for (const [routePath, pathItem] of Object.entries(spec.paths ?? {})) {
    if (!pathItem || typeof pathItem !== "object") continue;
    const pathParamsBlock = emitParametersBlock(
      resolveParameters(pathItem.parameters, ctx),
      ctx,
    );
    const methodLines = [pathParamsBlock];

    for (const method of HTTP_METHODS) {
      const op = pathItem[method];
      if (!op || typeof op !== "object") {
        methodLines.push(`${method}?: never;`);
        continue;
      }
      const doc = operationJsDoc(op);
      if (typeof op.operationId === "string" && op.operationId.length > 0) {
        methodLines.push(
          `${doc}${method}: operations[${JSON.stringify(op.operationId)}];`,
        );
        operationEntries.push(
          `${formatPropertyKey(op.operationId)}: ${emitOperationBody(pathItem.parameters, op, ctx)};`,
        );
      } else {
        methodLines.push(
          `${doc}${method}: ${emitOperationBody(pathItem.parameters, op, ctx)};`,
        );
      }
    }

    pathEntries.push(
      `${JSON.stringify(routePath)}: {\n${methodLines.join("\n")}\n};`,
    );
  }

  const schemaEntries = Object.entries(spec.components?.schemas ?? {}).map(
    ([name, schema]) => {
      const doc = schemaJsDoc(schema);
      const discProps = ctx.discriminators.get(name) ?? null;
      return `${doc}${formatPropertyKey(name)}: ${emitSchema(schema, ctx, discProps)};`;
    },
  );

  const defsEntries = Object.entries(spec.$defs ?? {}).map(([name, schema]) => {
    const doc = schemaJsDoc(schema);
    return `${doc}${formatPropertyKey(name)}: ${emitSchema(schema, ctx)};`;
  });

  const defsBlock = defsEntries.length
    ? `export interface $defs {\n${defsEntries.join("\n")}\n}`
    : "export type $defs = Record<string, never>;";

  const schemasBlock = schemaEntries.length
    ? `schemas: {\n${schemaEntries.join("\n")}\n};`
    : "schemas: never;";

  return [
    `export interface paths {\n${pathEntries.join("\n")}\n}`,
    "export type webhooks = Record<string, never>;",
    `export interface components {\n${schemasBlock}\nresponses: never;\nparameters: never;\nrequestBodies: never;\nheaders: never;\npathItems: never;\n}`,
    defsBlock,
    `export interface operations {\n${operationEntries.join("\n")}\n}`,
    "",
  ].join("\n");
}
