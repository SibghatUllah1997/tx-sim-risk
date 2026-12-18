/**
 * Compact JSON, one value per line (NDJSON). An array becomes one object
 * per element so a batch is a stream of reports instead of a wrapping
 * JSON array. A trailing newline is included whenever there is at least
 * one value, so the last line is greppable.
 */
export function stringifyJsonl(value: unknown): string {
  const items = Array.isArray(value) ? value : [value];
  if (items.length === 0) return '';
  return `${items.map((item) => JSON.stringify(item)).join('\n')}\n`;
}
