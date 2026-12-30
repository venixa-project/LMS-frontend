/**
 * Shared input sanitization and format validation helpers for LMS forms.
 */

/** Strip letters and invalid characters from phone inputs while typing, capping digits (10 domestic, 15 with +country code). */
export function sanitizePhoneInput(value: string): string {
  const cleaned = value.replace(/[^\d+\s()-]/g, '').replace(/(?!^)\+/g, '');
  const maxDigits = cleaned.trimStart().startsWith('+') ? 15 : 10;
  let digitCount = 0;
  let result = '';
  for (const ch of cleaned) {
    if (/\d/.test(ch)) {
      if (digitCount >= maxDigits) continue;
      digitCount += 1;
    }
    result += ch;
  }
  return result;
}

/** Validate a phone number (no letters; 10 digits domestic, or 10-15 digits with +country code). */
export function isValidPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (!/^\+?[\d\s()-]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) {
    return digits.length >= 10 && digits.length <= 15;
  }
  return digits.length === 10;
}

/** Validate common email addresses, including plus-address aliases. */
export function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /^[A-Za-z0-9](?:[A-Za-z0-9._+-]*[A-Za-z0-9])?@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(
    trimmed
  ) && /\.[A-Za-z]{2,}$/.test(trimmed);
}

/** Validate an HTTP/HTTPS URL with a valid domain host. */
export function isValidUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname.includes('.') &&
      !/\s/.test(trimmed)
    );
  } catch {
    return false;
  }
}

/** Sanitize uppercase alphanumeric identifiers (CIN, PAN, GSTIN, Company Code). */
export function sanitizeUpperCode(value: string, allowHyphen = false): string {
  const upper = value.toUpperCase();
  return allowHyphen
    ? upper.replace(/[^A-Z0-9-]/g, '')
    : upper.replace(/[^A-Z0-9]/g, '');
}

/** Validate Indian CIN (21 chars) or structured alphanumeric registration number with digits. */
export function isValidCinOrRegistration(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  // Standard 21-char Indian CIN: e.g. U72200KA2023PTC123456
  if (/^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/.test(trimmed)) return true;
  // Structured registration no.: uppercase alphanumeric/hyphens, 6-25 chars, must include at least one digit
  return /^[A-Z0-9][A-Z0-9-]{4,23}[A-Z0-9]$/.test(trimmed) && /\d/.test(trimmed);
}

/** Validate Indian PAN (ABCDE1234F) or structured Tax ID with digits. */
export function isValidPanOrTaxId(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/^[A-Z]{5}\d{4}[A-Z]$/.test(trimmed)) return true;
  return /^[A-Z0-9][A-Z0-9-]{4,18}[A-Z0-9]$/.test(trimmed) && /\d/.test(trimmed);
}

/** Validate Indian 15-char GSTIN or structured VAT ID with digits. */
export function isValidGstinOrVat(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(trimmed)) return true;
  return /^[A-Z0-9][A-Z0-9-]{6,18}[A-Z0-9]$/.test(trimmed) && /\d/.test(trimmed);
}

/** Validate postal / ZIP / PIN code (4-10 chars, includes at least one digit). */
export function isValidPostalCode(value: string): boolean {
  const trimmed = value.trim();
  return /^[A-Za-z0-9][A-Za-z0-9\s-]{2,8}[A-Za-z0-9]$/.test(trimmed) && /\d/.test(trimmed);
}

/** Validate timezone string (disallows spaces around '/'). */
export function isValidTimezone(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/\s\/\s|\s\/|\/\s/.test(trimmed)) return false;
  return (
    /^[A-Za-z_]+\/[A-Za-z_+-]+(?:\s*\([^)]+\))?$/.test(trimmed) ||
    /^UTC(?:[+-]\d{1,2}(?::\d{2})?)?$/.test(trimmed)
  );
}

/** Return today's local date as YYYY-MM-DD. */
export function getLocalTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Return true if a YYYY-MM-DD date string is strictly before today (local time). */
export function isDateInPast(dateStr: string): boolean {
  if (!dateStr) return false;
  return dateStr < getLocalTodayStr();
}

/** Return true if a YYYY-MM-DD date + optional HH:MM time is in the past (local time). */
export function isDateTimeInPast(dateStr: string, timeStr?: string): boolean {
  if (!dateStr) return false;
  const today = getLocalTodayStr();
  if (dateStr < today) return true;
  if (dateStr > today || !timeStr) return false;
  const now = new Date();
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return timeStr < currentTime;
}
