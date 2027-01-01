export interface ServerSnapshotOptions {
  name: string;
  identity: unknown;
  sessionGeneration?: number;
}

export function useServerSnapshot<
  T extends { name: string } = Record<string, unknown> & { name: string },
>(options: ServerSnapshotOptions): T | undefined;
