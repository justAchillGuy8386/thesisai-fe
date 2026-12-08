/**
 * Parse backend ISO timestamps safely as UTC (handling naive UTC strings lacking 'Z')
 * and format them consistently in Vietnam timezone (Asia/Ho_Chi_Minh, UTC+7).
 */
export function parseUtcDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  if (!trimmed) return null;
  const hasExplicitTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed);
  const normalized = hasExplicitTz ? trimmed : `${trimmed}Z`;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatVnDateTime(dateStr: string | null | undefined): string {
  const d = parseUtcDate(dateStr);
  if (!d) return dateStr ?? "";
  return d.toLocaleDateString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatVnDateShort(dateStr: string | null | undefined): string {
  const d = parseUtcDate(dateStr);
  if (!d) return "";
  return d.toLocaleDateString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatVnDayMonth(dateStr: string | null | undefined): string {
  const d = parseUtcDate(dateStr);
  if (!d) return "";
  return d.toLocaleDateString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
  });
}

