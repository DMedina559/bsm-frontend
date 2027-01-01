/** Only user changes belong in writes; reported state is never submitted. */
export function changedSettings(
  settings: any,
  savedSnapshot: any,
): [string, any][];
export function isSafeSettingPath(path: any): boolean;
export function updateSetting(object: any, path: any, value: any): any;
export function flattenSettings(object: any, prefix?: string): {};
