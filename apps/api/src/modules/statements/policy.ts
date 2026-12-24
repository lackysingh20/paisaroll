/** Statement limits (PRD §6.13; statement-parser.md; SH §18.2). */
export const STATEMENT_POLICY = {
  /** 10 MB (statement-parser.md `PARSER_MAX_UPLOAD_BYTES`). */
  maxBytes: 10 * 1024 * 1024,
  /** The whole multipart request: the file plus a little room for the form fields. */
  maxRequestBytes: 10 * 1024 * 1024 + 64 * 1024,
  /** Every parse attempt counts, failures included (owner 2026-12-12). */
  uploadsPerDay: 5,
  /** PROPOSED: `Retry-After` while the member's last upload is still being read (at most 30 s). */
  busyRetrySeconds: 30,
  /** PROPOSED: a logged spend of the same amount within a day is "Looks like you already added this". */
  duplicateWithinDays: 1,
} as const;
