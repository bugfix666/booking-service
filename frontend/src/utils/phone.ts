/**
 * Formats Russian phone numbers as +7 (999) 123-45-67 after entry.
 * An 11-digit Russian trunk or country prefix is normalized to +7.
 * Explicit non-Russian international numbers remain editable as entered.
 */
export function formatPhoneInput(input: string): string {
  const trimmed = input.trim();
  const digits = input.replace(/\D/g, '');

  if (digits.length === 0) return '';

  if (digits.startsWith('00')) return input.replace(/[^\d+()\-\s]/g, '').slice(0, 24);

  const hasInternationalPrefix = trimmed.startsWith('+');
  const isExplicitRussian = hasInternationalPrefix && digits.startsWith('7');
  const isRussianLocal = !hasInternationalPrefix && (
    digits.length <= 10 || digits.startsWith('7') || digits.startsWith('8')
  );

  if (!isExplicitRussian && !isRussianLocal) {
    return input.replace(/[^\d+()\-\s]/g, '').slice(0, 24);
  }

  if (digits.length > 11) return input.replace(/[^\d+()\-\s]/g, '').slice(0, 24);

  let nationalDigits = digits;
  if (isExplicitRussian || (nationalDigits.length === 11 && (nationalDigits.startsWith('7') || nationalDigits.startsWith('8')))) {
    nationalDigits = nationalDigits.slice(1);
  }
  nationalDigits = nationalDigits.slice(0, 10);

  return formatRussianDigits('+7', nationalDigits);
}

/** Matches the server's accepted national and international phone formats. */
export function isValidPhoneInput(input: string): boolean {
  let value = input.trim().replace(/[\s().-]+/g, '');
  if (value.startsWith('00')) value = `+${value.slice(2)}`;
  if (/^\d{10}$/.test(value)) value = `+7${value}`;
  else if (/^8\d{10}$/.test(value)) value = `+7${value.slice(1)}`;
  else if (/^7\d{10}$/.test(value)) value = `+${value}`;
  else if (/^\d{10,15}$/.test(value)) value = `+${value}`;
  return /^\+[1-9]\d{8,14}$/.test(value) && (!value.startsWith('+7') || /^\+7\d{10}$/.test(value));
}

/** Preserve an initial 7 or 8 until the complete number disambiguates it. */
export function formatPhoneWhileTyping(input: string): string {
  const cleaned = input.replace(/[^\d+()\-\s]/g, '').slice(0, 24);
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return cleaned.trimStart().startsWith('+') ? '+' : '';
  if (cleaned.trimStart().startsWith('+')) {
    return digits.startsWith('7') ? formatPhoneInput(cleaned) : cleaned;
  }
  if (digits === '0' || digits.startsWith('00') || digits.length > 11) return cleaned;
  if (digits.startsWith('7') || digits.startsWith('8')) {
    return formatRussianDigits(digits[0], digits.slice(1));
  }
  return formatRussianDigits('+7', digits);
}

function formatRussianDigits(prefix: string, nationalDigits: string): string {
  const area = nationalDigits.slice(0, 3);
  const first = nationalDigits.slice(3, 6);
  const second = nationalDigits.slice(6, 8);
  const third = nationalDigits.slice(8, 10);

  let formatted = prefix;
  if (area.length > 0) formatted += ` (${area}`;
  if (area.length === 3) formatted += ')';
  if (first.length > 0) formatted += ` ${first}`;
  if (second.length > 0) formatted += `-${second}`;
  if (third.length > 0) formatted += `-${third}`;

  return formatted;
}

export function phoneCaretPosition(value: string, digitCount: number): number {
  if (digitCount <= 0) return value.startsWith('+7') ? 2 : (value === '+' ? 1 : 0);

  let seen = 0;
  for (let index = 0; index < value.length; index += 1) {
    if (/\d/.test(value[index])) {
      seen += 1;
      if (seen === digitCount) return index + 1;
    }
  }
  return value.length;
}

