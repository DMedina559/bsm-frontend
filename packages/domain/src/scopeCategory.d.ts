/**
 * Maps a permission/scope string or role name to its color category.
 *
 * @param {string} scope - The permission scope (e.g. "servers:lifecycle", "tokens:manage") or role ("admin")
 * @returns {string} The category identifier used for color coordination
 */
export function getScopeCategory(scope: string): string;
