export interface TimeFormatter {
  timezone: string | undefined;
  format: (value: unknown, options?: Record<string, unknown>) => string;
  date: (value: unknown) => string;
  time: (value: unknown) => string;
  details: (value: unknown, options?: Record<string, unknown>) => unknown;
}

export function useTimeFormatter(timezone?: string): TimeFormatter;
