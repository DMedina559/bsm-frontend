export function normalizeServerCardFields(value: any): {
  version: true;
  port: true;
  lastPlayer: true;
  storage: true;
  worldIcon: true;
  quickActions: true;
};
export function validateServerCardFields(value: any): boolean;
export const SERVER_CARD_FIELD_ITEMS: {
  key: string;
  label: string;
  description: string;
  mandatory: boolean;
}[];
export const OPTIONAL_SERVER_CARD_FIELD_KEYS: string[];
export const DEFAULT_SERVER_CARD_FIELDS: Readonly<{
  version: true;
  port: true;
  lastPlayer: true;
  storage: true;
  worldIcon: true;
  quickActions: true;
}>;
