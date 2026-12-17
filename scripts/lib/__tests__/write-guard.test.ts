import { describe, expect, it } from "vitest";
import { assertExpected, parseWriteMode, timestampedBackupPath } from "../write-guard";

describe("parseWriteMode", () => {
  it("defaults to a dry run: a plain invocation never writes", () => {
    expect(parseWriteMode([])).toEqual({ apply: false, force: false, expect: null });
  });

  it("treats the legacy --dry-run flag as the default, not as an error", () => {
    expect(parseWriteMode(["--dry-run"]).apply).toBe(false);
  });

  it("refuses --dry-run together with --apply", () => {
    expect(() => parseWriteMode(["--dry-run", "--apply"])).toThrow(/--dry-run/);
  });

  it("writes only with an explicit --apply", () => {
    expect(parseWriteMode(["--apply"])).toEqual({ apply: true, force: false, expect: null });
  });

  it("refuses --force without --apply (force alone must not look like it did something)", () => {
    expect(() => parseWriteMode(["--force"])).toThrow(/--force.*--apply/);
  });

  it("refuses --apply --force without --expect=N", () => {
    expect(() => parseWriteMode(["--apply", "--force"])).toThrow(/--expect/);
  });

  it("accepts --apply --force --expect=N", () => {
    expect(parseWriteMode(["--apply", "--force", "--expect=42"])).toEqual({ apply: true, force: true, expect: 42 });
  });

  it("rejects a malformed --expect", () => {
    expect(() => parseWriteMode(["--apply", "--force", "--expect=abc"])).toThrow(/--expect/);
  });
});

describe("assertExpected", () => {
  it("passes when the counts match", () => {
    expect(() => assertExpected(10, 10)).not.toThrow();
  });
  it("aborts when the count changed since the dry run", () => {
    expect(() => assertExpected(11, 10)).toThrow(/--expect=11/);
  });
  it("aborts when --expect was not given", () => {
    expect(() => assertExpected(11, null)).toThrow(/--expect=11/);
  });
});

describe("timestampedBackupPath", () => {
  it("gives different names to runs at different times so a second run cannot overwrite the first backup", () => {
    const a = timestampedBackupPath("/x", ".scrape-refine-backup", new Date("2026-12-17T10:00:00Z"));
    const b = timestampedBackupPath("/x", ".scrape-refine-backup", new Date("2026-12-17T10:00:01Z"));
    expect(a).not.toBe(b);
    expect(a).toBe("/x/.scrape-refine-backup-20261217T100000Z.csv");
  });
});
