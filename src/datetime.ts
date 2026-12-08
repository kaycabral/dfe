/**
 * Formats an instant as a local date-time with a fixed UTC offset, the format
 * fiscal layouts use (`AAAA-MM-DDThh:mm:ssTZD`), e.g. 2026-12-08T10:00:00-04:00.
 */
export function formatDateTime(instant: Date, offsetMinutes: number): string {
  const local = new Date(instant.getTime() + offsetMinutes * 60_000);
  const date = local.toISOString().slice(0, 19);
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  const hours = String(Math.floor(abs / 60)).padStart(2, "0");
  const minutes = String(abs % 60).padStart(2, "0");
  return `${date}${sign}${hours}:${minutes}`;
}
