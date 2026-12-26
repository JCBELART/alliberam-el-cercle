// lib/validators.ts
// Validacions compartides entre el servidor (lib/validation.ts) i les
// pantalles de compra (web principal i /whatsapp).

const DNI_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';

function dniLetter(number: string): string {
  return DNI_LETTERS[Number(number) % 23] ?? '';
}

function cifControlDigits(body: string): { digit: string; letter: string } {
  let sum = 0;
  for (let index = 0; index < body.length; index += 1) {
    const digit = Number(body[index]);
    if (Number.isNaN(digit)) return { digit: '', letter: '' };
    if (index % 2 === 0) {
      const doubled = digit * 2;
      sum += Math.floor(doubled / 10) + (doubled % 10);
    } else {
      sum += digit;
    }
  }
  const control = (10 - (sum % 10)) % 10;
  return { digit: String(control), letter: 'JABCDEFGHI'[control] };
}

/**
 * Valida DNI, NIE i CIF espanyols amb la lletra o el dígit de control.
 */
export function isValidSpanishTaxId(value: string): boolean {
  const id = (value || '').toUpperCase().replace(/[\s.\-]/g, '');
  if (/^\d{8}[A-Z]$/.test(id)) {
    return dniLetter(id.slice(0, 8)) === id[8];
  }
  if (/^[XYZ]\d{7}[A-Z]$/.test(id)) {
    const prefix = id[0] === 'X' ? '0' : id[0] === 'Y' ? '1' : '2';
    return dniLetter(`${prefix}${id.slice(1, 8)}`) === id[8];
  }
  if (/^[A-Z]\d{7}[0-9A-J]$/.test(id)) {
    const { digit, letter } = cifControlDigits(id.slice(1, 8));
    return id[8] === digit || id[8] === letter;
  }
  return false;
}

/**
 * Telèfon espanyol de 9 xifres (fix o mòbil). També accepta números
 * internacionals en format +34 / 0034 o amb prefix internacional.
 */
export function isValidSpanishPhone(value: string): boolean {
  const raw = (value || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return false;

  let national = digits;
  if (national.startsWith('0034')) national = national.slice(4);
  else if (national.startsWith('34') && national.length === 11) national = national.slice(2);

  if (national.length === 9) return /^[6789]/.test(national);

  return (
    (raw.startsWith('+') || raw.startsWith('00')) &&
    digits.length >= 8 &&
    digits.length <= 15
  );
}

/** Nom i cognoms: almenys dues paraules. */
export function hasNameAndSurname(value: string): boolean {
  const parts = (value || '').trim().split(/\s+/).filter(Boolean);
  return parts.length >= 2 && parts.join('').length >= 4;
}

/** Adreça: mínim 5 caràcters i ha de contenir un número de carrer. */
export function hasStreetNumber(value: string): boolean {
  const text = (value || '').trim();
  return text.length >= 5 && /\d/.test(text);
}

const COMMON_DOMAINS = [
  'gmail.com',
  'hotmail.com',
  'hotmail.es',
  'outlook.com',
  'outlook.es',
  'yahoo.com',
  'yahoo.es',
  'icloud.com',
  'live.com',
  'msn.com',
  'telefonica.net',
  'terra.es',
];

function levenshtein(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix: number[][] = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (let row = 0; row < rows; row += 1) matrix[row][0] = row;
  for (let col = 0; col < cols; col += 1) matrix[0][col] = col;
  for (let row = 1; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      const cost = a[row - 1] === b[col - 1] ? 0 : 1;
      matrix[row][col] = Math.min(
        matrix[row - 1][col] + 1,
        matrix[row][col - 1] + 1,
        matrix[row - 1][col - 1] + cost
      );
    }
  }
  return matrix[rows - 1][cols - 1];
}

/**
 * Proposa una correcció si el domini del correu s'assembla molt a un de
 * habitual (per exemple hotmial.com → hotmail.com). No bloqueja mai l'enviament.
 */
export function suggestEmail(value: string): string | null {
  const email = (value || '').trim().toLowerCase();
  const at = email.lastIndexOf('@');
  if (at < 1 || at === email.length - 1) return null;

  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (COMMON_DOMAINS.includes(domain)) return null;

  let best: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const candidate of COMMON_DOMAINS) {
    const distance = levenshtein(domain, candidate);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }

  if (best && bestDistance > 0 && bestDistance <= 2) {
    return `${local}@${best}`;
  }
  return null;
}
