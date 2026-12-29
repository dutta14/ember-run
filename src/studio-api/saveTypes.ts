/** The save protocol between the studio and its dev server (S1 architecture §5). Plain data, safe in the browser. */

export interface SaveChange {
  key: string;
  /** The value the studio believes is on disk; a different value there is a conflict. */
  from: number;
  to: number;
}

export interface SaveRequest {
  changes: SaveChange[];
}

/** One changed line in one file. */
export interface SaveLine {
  key: string;
  line: number;
  before: string;
  after: string;
}

export interface SaveFile {
  /** Repo-relative ('src/config/look/actors/fox.ts'). */
  path: string;
  lines: SaveLine[];
}

/** A key whose file no longer holds the value the studio started from. */
export interface SaveConflict {
  key: string;
  expected: number;
  found: number | null;
}

export interface SavePreview {
  ok: boolean;
  files: SaveFile[];
  conflicts: SaveConflict[];
  /** Keys that can't be written (unknown, not shown in the studio, or not a plain number in the file). */
  refused: { key: string; reason: string }[];
}

export type SaveResult = SavePreview & { written: boolean };
