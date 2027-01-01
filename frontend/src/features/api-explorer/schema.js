import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { buildOperationRegistry } from "@bedrock-server-manager/api-client/operationRegistry";

export function resolve(schema, value) {
  const seen = new Set();
  while (value?.$ref) {
    const ref = value.$ref;
    if (!ref.startsWith("#/") || seen.has(ref))
      throw new Error(`Unsupported reference: ${ref}`);
    seen.add(ref);
    value = ref
      .slice(2)
      .split("/")
      .reduce(
        (node, key) => node?.[key.replace(/~1/g, "/").replace(/~0/g, "~")],
        schema,
      );
    if (!value) throw new Error(`Missing reference: ${ref}`);
  }
  return value ?? {};
}

export function inspectSchema(schema) {
  if (
    !/^3\./.test(schema?.openapi) ||
    !schema.paths ||
    typeof schema.paths !== "object" ||
    Array.isArray(schema.paths)
  )
    throw new Error("Load an OpenAPI 3 JSON document with paths.");
  const registry = buildOperationRegistry(schema);
  return Object.entries(registry).map(([id, entry]) => {
    // Imported documents always execute against the configured BSM connection.
    if (/[\\?#]/.test(entry.path) || entry.path.startsWith("//"))
      throw new Error(`Unsupported API path: ${entry.path}`);
    const item = resolve(schema, schema.paths[entry.path]);
    const definition = resolve(schema, item[entry.method.toLowerCase()]);
    const parameters = new Map();
    for (const raw of [
      ...(item.parameters ?? []),
      ...(definition.parameters ?? []),
    ]) {
      const parameter = resolve(schema, raw);
      parameters.set(`${parameter.in}:${parameter.name}`, parameter);
    }
    return {
      ...entry,
      id,
      definition,
      parameters: [...parameters.values()],
      request: resolve(schema, definition.requestBody),
    };
  });
}

function primaryType(spec) {
  if (!spec) return undefined;
  if (Array.isArray(spec.type)) {
    return spec.type.find((item) => item !== "null") ?? spec.type[0];
  }
  return spec.type;
}

function findMediaEntry(content, target) {
  if (!content || typeof content !== "object") return null;
  if (content[target]) return { mediaType: target, entry: content[target] };
  for (const [key, entry] of Object.entries(content)) {
    if (key.split(";")[0].trim().toLowerCase() === target) {
      return { mediaType: key, entry };
    }
  }
  return null;
}

function inputValue(schema, spec, text) {
  let type = resolve(schema, spec);
  if (type.anyOf || type.oneOf)
    type = resolve(
      schema,
      (type.anyOf ?? type.oneOf).find((s) => s.type !== "null"),
    );
  const resolvedType = primaryType(type);
  if (resolvedType === "string" || !resolvedType) return text;
  return JSON.parse(text);
}

const EMPTY_SPEC = Object.freeze({});
const ajv = new Ajv({
  strict: false,
  allErrors: true,
  validateFormats: true,
});
addFormats(ajv);
const validators = new WeakMap();
function validateValue(schema, spec, value) {
  const targetSpec = spec ?? EMPTY_SPEC;
  let cache = validators.get(schema);
  if (!cache) {
    cache = new Map();
    validators.set(schema, cache);
  }
  let validate = cache.get(targetSpec);
  if (!validate) {
    validate = ajv.compile({
      ...targetSpec,
      components: schema.components,
      $defs: schema.$defs,
    });
    cache.set(targetSpec, validate);
  }
  if (!validate(value))
    throw new Error(
      validate.errors
        .map((error) => `${error.instancePath || "/"} ${error.message}`)
        .join("; "),
    );
}

export function isBinaryField(schema, raw) {
  const spec = resolve(schema, raw);
  if (
    spec.format === "binary" ||
    spec.contentMediaType === "application/octet-stream"
  )
    return true;
  const variants = spec.anyOf ?? spec.oneOf ?? [];
  return variants.some((item) => {
    const resolved = resolve(schema, item);
    return (
      resolved.format === "binary" ||
      resolved.contentMediaType === "application/octet-stream"
    );
  });
}

export function requestBodyMedia(operation) {
  const content = operation?.request?.content ?? {};
  for (const mediaType of [
    "application/json",
    "multipart/form-data",
    "application/x-www-form-urlencoded",
  ]) {
    const found = findMediaEntry(content, mediaType);
    if (found?.entry?.schema)
      return { mediaType: found.mediaType, schema: found.entry.schema };
  }
  const [firstType, firstValue] = Object.entries(content)[0] ?? [];
  return firstValue?.schema
    ? { mediaType: firstType, schema: firstValue.schema }
    : { mediaType: null, schema: null };
}

export function prepareCall(
  schema,
  operation,
  values,
  bodyText = "",
  files = {},
) {
  const options = { path: {}, query: {}, header: {} };
  for (const parameter of operation.parameters) {
    const key = `${parameter.in}:${parameter.name}`;
    const text = values[key] ?? "";
    if (text === "" && !parameter.required) continue;
    if (text === "") throw new Error(`Missing ${parameter.name}`);
    if (!Object.hasOwn(options, parameter.in))
      throw new Error(`Unsupported parameter location: ${parameter.in}`);
    const value = inputValue(schema, parameter.schema, text);
    validateValue(schema, parameter.schema, value);
    options[parameter.in][parameter.name] = value;
  }
  const media = operation.request.content ?? {};
  const jsonMedia = findMediaEntry(media, "application/json")?.entry;
  const formMedia =
    findMediaEntry(media, "multipart/form-data")?.entry ??
    findMediaEntry(media, "application/x-www-form-urlencoded")?.entry;
  if (jsonMedia) {
    if (bodyText.trim()) {
      options.body = JSON.parse(bodyText);
      validateValue(schema, jsonMedia.schema, options.body);
    } else if (operation.request.required)
      throw new Error("A request body is required.");
  } else if (formMedia) {
    const parsed = bodyText.trim() ? JSON.parse(bodyText) : {};
    const fields = objectFields(schema, formMedia.schema ?? EMPTY_SPEC);
    const payload = {};
    for (const [name, rawProp] of Object.entries(fields.properties ?? {})) {
      if (isBinaryField(schema, rawProp)) {
        const fileVal = files?.[name];
        const hasFile = Array.isArray(fileVal)
          ? fileVal.length > 0
          : fileVal instanceof Blob;
        if (!hasFile) {
          if (fields.required?.includes(name))
            throw new Error(`Missing file: ${name}`);
        } else {
          payload[name] = fileVal;
        }
      } else {
        const val = parsed?.[name];
        if (val === undefined || val === null || val === "") {
          if (fields.required?.includes(name))
            throw new Error(`Missing ${name}`);
        } else {
          validateValue(schema, rawProp, val);
          payload[name] = val;
        }
      }
    }
    if (Object.keys(payload).length > 0 || operation.request.required)
      options.body = payload;
  } else if (bodyText.trim()) {
    throw new Error("This operation does not accept a JSON body.");
  } else if (operation.request.required) {
    throw new Error("A request body is required.");
  }
  return options;
}

export function exampleValue(schema, raw, seen = new Set()) {
  if (raw?.$ref && seen.has(raw.$ref)) return null;
  const next = new Set(seen);
  if (raw?.$ref) next.add(raw.$ref);
  const spec = resolve(schema, raw);
  if (spec.example !== undefined) return spec.example;
  if (spec.default !== undefined) return spec.default;
  if (spec.const !== undefined) return spec.const;
  if (spec.enum) return spec.enum[0];
  if (spec.anyOf || spec.oneOf)
    return exampleValue(
      schema,
      (spec.anyOf ?? spec.oneOf).find((item) => item.type !== "null") ?? {},
      next,
    );
  const resolvedType = primaryType(spec);
  if (resolvedType === "object" || spec.properties)
    return Object.fromEntries(
      Object.entries(spec.properties ?? {})
        .filter(
          ([key, value]) => spec.required?.includes(key) && !value.readOnly,
        )
        .map(([key, value]) => [key, exampleValue(schema, value, next)]),
    );
  if (resolvedType === "array") return [];
  if (resolvedType === "boolean") return false;
  if (resolvedType === "integer" || resolvedType === "number")
    return spec.minimum ?? 0;
  return "";
}

export const pretty = (value) => JSON.stringify(value, null, 2) ?? "";
export function schemaType(schema, raw) {
  if (raw?.$ref)
    return raw.$ref.split("/").at(-1).replace(/~1/g, "/").replace(/~0/g, "~");
  const spec = resolve(schema, raw);
  if (spec.anyOf || spec.oneOf)
    return (spec.anyOf ?? spec.oneOf)
      .map((s) => schemaType(schema, s))
      .join(" | ");
  if (Array.isArray(spec.type)) return spec.type.join(" | ");
  if (spec.type === "array") return `${schemaType(schema, spec.items)}[]`;
  return spec.type ?? (spec.properties ? "object" : "JSON");
}
export function objectFields(schema, raw, seen = new Set()) {
  const spec = resolve(schema, raw);
  if (!spec || typeof spec !== "object" || seen.has(spec)) return {};
  const nextSeen = new Set(seen);
  nextSeen.add(spec);
  if (spec.allOf)
    return spec.allOf.reduce((acc, part) => {
      const item = objectFields(schema, part, nextSeen);
      return {
        ...acc,
        ...item,
        properties: { ...acc.properties, ...item.properties },
        required: [
          ...new Set([...(acc.required ?? []), ...(item.required ?? [])]),
        ],
      };
    }, spec);
  return spec;
}
