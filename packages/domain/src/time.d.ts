export function validTimezone(value: any): boolean;
export function browserTimezone(): string;
export function resolveDisplayTimezone(
  mode: any,
  applicationTimezone: any,
): any;
export function parseInstant(value: any, unit?: string): Date | null;
export function formatTimestamp(
  value: any,
  {
    timezone,
    kind,
    unit,
    fallback,
  }?: {
    timezone?: string | undefined;
    kind?: string | undefined;
    unit?: string | undefined;
    fallback?: string | undefined;
  },
): any;
export function timestampDetails(value: any, unit: any): string;
export function formatRelativeTime(
  value: any,
  {
    fallback,
    unit,
    now,
  }?: {
    fallback?: string | undefined;
    unit?: string | undefined;
    now?: number | undefined;
  },
): any;
export function formatDuration(
  seconds: any,
  {
    fallback,
  }?: {
    fallback?: string | undefined;
  },
): string;
