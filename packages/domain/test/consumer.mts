import {
  PLUGIN_UI_SCHEMA_VERSION,
  formatByteValue,
  isSafeSettingPath,
  isSafeUrl,
  settingField,
  validatePluginSchema,
} from "@bedrock-server-manager/domain";
import { buildPluginPageJsonSchema } from "@bedrock-server-manager/domain/pluginUi";

const bytes: string = formatByteValue(2048);
const safe: boolean = isSafeUrl("https://example.com");
const validPath: boolean = isSafeSettingPath("web.port");
const field = settingField("web.port");
const schema = buildPluginPageJsonSchema();
const result = validatePluginSchema({ type: "text", content: "Hi" });

void PLUGIN_UI_SCHEMA_VERSION;
void bytes;
void safe;
void validPath;
void field;
void schema;
void result;
