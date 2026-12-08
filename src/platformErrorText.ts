/**
 * What this channel reports UPWARD when a call to WhatsApp failed: to the kernel
 * as a send outcome and a roster's `statusDetail` / `statusCode`, and to operators as the connection state and the logout route of the admin page
 * (idaria ADR 0406).
 *
 * Three rules hold for every text here:
 *
 *  - **A stable code.** Lower snake case, one per failure class, never built
 *    from platform text. Where the contract has a `code` field, that field
 *    keeps its contract value; the code of this module rides in the sentence,
 *    so the operator finds the log line from what they see.
 *  - **A fixed sentence** written here, in English. It may carry the HTTP
 *    status. It never carries the platform's error text, a response body, a
 *    URL, a token or a platform id: the kernel hands these strings to models
 *    and into the operator UI.
 *  - **The original goes to the server log** under the same code
 *    ({@link logPlatformError}), from an allow-list of fields.
 */

export const PLATFORM_ERROR_TEXT = Object.freeze({
  send_failed: 'WhatsApp did not accept the message.',
  member_list_failed: 'The group members could not be read.',
  socket_failed: 'The connection to WhatsApp could not be opened.',
  logout_failed: 'The logout failed.',
} as const);

export type PlatformErrorCode = keyof typeof PLATFORM_ERROR_TEXT;

/** The HTTP status an error carries (`status` or `statusCode`), if it is a real one. */
export function platformErrorStatus(err: unknown): number | undefined {
  const record = (err ?? {}) as { status?: unknown; statusCode?: unknown };
  const status = typeof record.status === 'number' ? record.status : record.statusCode;
  return typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599 ? status : undefined;
}

/** The fixed sentence of `code`, with the code and, if known, the HTTP status. */
export function platformErrorText(code: PlatformErrorCode, status?: number): string {
  const reference = status !== undefined ? `HTTP ${String(status)}, code ${code}` : `code ${code}`;
  return `${PLATFORM_ERROR_TEXT[code]} (${reference})`;
}

const MAX_LOGGED_LENGTH = 500;

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_LOGGED_LENGTH);
}

/** One line of the allow-listed fields of an error, for the server log only. */
export function describeErrorForLog(err: unknown): string {
  const record = (err ?? {}) as Record<string, unknown>;
  const fields: string[] = [];
  if (err instanceof Error && err.name) fields.push(`name=${oneLine(err.name)}`);
  const status = platformErrorStatus(err);
  if (status !== undefined) fields.push(`status=${String(status)}`);
  const platformCode = record['code'];
  if (typeof platformCode === 'string' || typeof platformCode === 'number') fields.push(`platformCode=${oneLine(String(platformCode))}`);
  fields.push(`message=${oneLine(err instanceof Error ? err.message : String(err))}`);
  if (typeof record['platformDetail'] === 'string') fields.push(`detail=${oneLine(record['platformDetail'])}`);
  return fields.join(' ');
}

/**
 * Log the original failure under the code the kernel receives. `context` is
 * plugin-written (what was attempted), never platform text.
 */
export function logPlatformError(
  code: PlatformErrorCode,
  context: string,
  err: unknown,
  log: (line: string) => void = (line) => console.warn(line),
): void {
  log(`[whatsapp] ${code} ${context}: ${describeErrorForLog(err)}`);
}
