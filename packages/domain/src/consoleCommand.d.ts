export function hasControlCharacters(value: any): boolean;
export function sanitizeConsoleText(value: any): string;
export function quoteConsoleArg(value: any): string;
export function buildKickCommand(
  playerName: any,
  reason?: string,
): string | null;
export function buildTransferCommand(
  playerName: any,
  host: any,
  port: any,
): string | null;
