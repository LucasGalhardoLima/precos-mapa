export interface WriteMode {
  apply: boolean;
  force: boolean;
  expect: number | null;
}

export function parseWriteMode(argv: string[]): WriteMode {
  throw new Error("not implemented");
}

export function assertExpected(actual: number, expect: number | null): void {
  throw new Error("not implemented");
}

export function timestampedBackupPath(dir: string, base: string, now: Date): string {
  throw new Error("not implemented");
}
