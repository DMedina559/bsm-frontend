export function validMetricUnits(value: any): any;
export function byteScale(
  bytes: any,
  preference: any,
): {
  unit: any;
  factor: any;
};
export function formatByteValue(
  bytes: any,
  preference?: string,
  precision?: number,
  rate?: boolean,
): string;
export const UNIT_OPTIONS: string[];
export namespace DEFAULT_METRIC_UNITS {
  let memory: string;
  let rate: string;
  let precision: number;
  let duration: string;
}
