// Sensitive-data detectors for Indian documents.
// Pure functions with no imports, so they can be unit-tested in Node
// and reused unchanged in the browser.

export type DetectionType = 'aadhaar' | 'card' | 'pan' | 'mobile' | 'email' | 'ifsc';

export interface Detection {
  type: DetectionType;
  /** The exact matched text. */
  value: string;
  /** Start offset in the searched text. */
  index: number;
  /** End offset (exclusive) in the searched text. */
  end: number;
}

export const DETECTION_LABELS: Record<DetectionType, string> = {
  aadhaar: 'Aadhaar number',
  card: 'ATM / debit / credit card',
  pan: 'PAN',
  mobile: 'Mobile number',
  email: 'Email address',
  ifsc: 'IFSC code',
};

// ---------------------------------------------------------------------------
// Verhoeff checksum (used by Aadhaar)
// ---------------------------------------------------------------------------

const VERHOEFF_D: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

const VERHOEFF_INV: number[] = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

/** True if the digit string (including its final check digit) is Verhoeff-valid. */
export function verhoeffValidate(digits: string): boolean {
  let c = 0;
  const reversed = digits.split('').reverse();
  for (let i = 0; i < reversed.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][Number(reversed[i])]];
  }
  return c === 0;
}

/** Compute the Verhoeff check digit to append to a digit string. */
export function verhoeffCheckDigit(digitsWithoutCheck: string): string {
  let c = 0;
  const reversed = digitsWithoutCheck.split('').reverse();
  for (let i = 0; i < reversed.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[(i + 1) % 8][Number(reversed[i])]];
  }
  return String(VERHOEFF_INV[c]);
}

/**
 * Aadhaar: 12 digits, first digit 2-9, last digit is a Verhoeff check digit.
 * The checksum check is what stops random 12-digit numbers (order IDs,
 * account numbers) from being flagged.
 */
export function isValidAadhaar(value: string): boolean {
  const digits = value.replace(/[\s-]/g, '');
  if (!/^[2-9]\d{11}$/.test(digits)) return false;
  return verhoeffValidate(digits);
}


// ---------------------------------------------------------------------------
// Payment cards (ATM / debit / credit)
// ---------------------------------------------------------------------------

/** Luhn checksum used by payment cards. */
export function luhnValidate(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Card network from the leading digits, where identifiable. */
export function cardNetwork(value: string): string {
  const d = value.replace(/\D/g, '');
  if (/^4/.test(d)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'Mastercard';
  if (/^3[47]/.test(d)) return 'Amex';
  if (/^(60|65|81|82|508)/.test(d)) return 'RuPay';
  if (/^6/.test(d)) return 'Discover/RuPay';
  return 'Card';
}

export function isValidCard(value: string): boolean {
  const digits = value.replace(/[\s-]/g, '');
  // A 12-digit number is never a card (and may be an Aadhaar).
  if (digits.length < 13 || digits.length > 19) return false;
  return luhnValidate(digits);
}

// ---------------------------------------------------------------------------
// Patterns
// ---------------------------------------------------------------------------

// 4-4-4 spaced form or plain 12 digits; first digit 2-9 (UIDAI rule).
const AADHAAR_RE =
  /(?<!\d)[2-9]\d{3}[ \t\u00A0-]\d{4}[ \t\u00A0-]\d{4}(?!\d)|(?<!\d)[2-9]\d{11}(?!\d)/g;

// PAN: 5 letters, 4 digits, 1 letter. The 4th letter encodes the holder
// type (P=person, C=company, H=HUF, F=firm, A=AOP, T=trust, B=BOI,
// L=local authority, J=juridical person, G=government), which we validate
// to cut false positives on random uppercase codes.
const PAN_RE = /(?<![A-Za-z0-9])[A-Za-z]{3}[PCHFATBLJGpchtatbljg][A-Za-z][0-9]{4}[A-Za-z](?![A-Za-z0-9])/g;

// IFSC: 4 bank letters, a literal 0, then 6 alphanumeric branch characters.
const IFSC_RE = /(?<![A-Za-z0-9])[A-Za-z]{4}0[A-Za-z0-9]{6}(?![A-Za-z0-9])/g;

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

// Indian mobile: 10 digits starting 6-9. Real documents write these
// many ways — plain, 5-5 split, other groupings, +91 / 91 prefixes —
// so separators between digit groups are flexible while the digit
// count is exact. Lookarounds stop it matching inside longer numbers
// (e.g. the tail of an Aadhaar or account number).
const MOBILE_RE =
  /(?<!\d)(?:\+91|\(\+91\))[ \t-]?\(?0?\)?[ \t-]?[6-9](?:[ \t-]?\d){9}(?!\d)|(?<!\d)91[ \t-][6-9](?:[ \t-]?\d){9}(?!\d)|(?<!\d)[6-9](?:[ \t-]?\d){9}(?!\d)/g;

// Trunk-zero form (09876543210). Structurally this overlaps landlines
// (080 + 8 digits is a Bengaluru landline; 0 + a mobile starting 80
// looks identical). For a redaction tool, leaking a mobile is worse
// than masking a landline, so trunk-zero numbers are accepted unless
// they match a known landline shape (0 + STD code) with no label
// saying otherwise.
const MOBILE_TRUNK_RE = /(?<!\d)0[ \t-]?[6-9](?:[ \t-]?\d){9}(?!\d)/g;

function isTrunkMobile(value: string, index: number, text: string): boolean {
  if (/^0[ \t-][6-9]\d{4}[ \t-]\d{5}$/.test(value)) return true;
  const before = text.slice(Math.max(0, index - 40), index);
  // A label that says "mobile" settles it, whatever the digits look like.
  if (/(mobile|whatsapp|mob\.?|cell)[^0-9+]{0,24}$/i.test(before)) return true;
  // A generic phone/contact label counts too, unless the digits are a
  // known landline shape (0 + STD code, e.g. 080 Bengaluru, 011 Delhi).
  const digits = value.replace(/\D/g, '');
  const landlineShape =
    /^0(11|22|33|44|20|40|79|80|141|172|261|271|281|291|341|381|422|431|451|461|471|481|484|521|522|532|551|571|581|612|641|651|661|671|681|701|712|721|731|741|751|761|771|781|801|811|821|831|841|851|861|871|881|891)/.test(
      digits,
    );
  if (landlineShape) {
    return /(phone|contact|call|tel\.?)[^0-9+]{0,24}$/i.test(before) &&
      !/^0(11|22|33|44|20|40|79|80)/.test(digits);
  }
  return true;
}

// Payment card: 13-19 digits, plain, grouped 4-4-4-4 (spaces or dashes),
// or Amex 4-6-5. Luhn validation in collect() rejects look-alikes.
const CARD_RE =
  /(?<!\d)(?:\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{1,7}|\d{4}[ -]\d{6}[ -]\d{5}|\d{13,19})(?!\d)/g;

interface Candidate extends Detection {
  priority: number;
}

function collect(
  text: string,
  re: RegExp,
  type: DetectionType,
  priority: number,
  validate?: (value: string, index: number, text: string) => boolean,
): Candidate[] {
  const out: Candidate[] = [];
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const value = m[0];
    if (validate && !validate(value, m.index, text)) continue;
    out.push({ type, value, index: m.index, end: m.index + value.length, priority });
  }
  return out;
}

/**
 * Find all sensitive values in a block of text. Overlapping matches are
 * resolved by priority (Aadhaar first, so a mobile pattern never eats part
 * of an Aadhaar number), then by length.
 */
export function findDetections(text: string): Detection[] {
  const candidates: Candidate[] = [
    ...collect(text, AADHAAR_RE, 'aadhaar', 0, isValidAadhaar),
    ...collect(text, CARD_RE, 'card', 1, isValidCard),
    ...collect(text, PAN_RE, 'pan', 2),
    ...collect(text, IFSC_RE, 'ifsc', 3),
    ...collect(text, EMAIL_RE, 'email', 4),
    ...collect(text, MOBILE_RE, 'mobile', 5),
    ...collect(text, MOBILE_TRUNK_RE, 'mobile', 5, isTrunkMobile),
  ];

  candidates.sort(
    (a, b) =>
      a.priority - b.priority ||
      b.end - b.index - (a.end - a.index) ||
      a.index - b.index,
  );

  const accepted: Candidate[] = [];
  for (const cand of candidates) {
    const overlaps = accepted.some((a) => cand.index < a.end && a.index < cand.end);
    if (!overlaps) accepted.push(cand);
  }

  return accepted
    .sort((a, b) => a.index - b.index)
    .map(({ type, value, index, end }) => ({ type, value, index, end }));
}

/** Partially masked form for display, e.g. "XXXX XXXX 1234". */
export function maskValue(type: DetectionType, value: string): string {
  switch (type) {
    case 'aadhaar': {
      const digits = value.replace(/\D/g, '');
      return `XXXX XXXX ${digits.slice(-4)}`;
    }
    case 'card': {
      const digits = value.replace(/\D/g, '');
      return `${cardNetwork(value)} •••• ${digits.slice(-4)}`;
    }
    case 'pan':
      return `${value.slice(0, 2)}XXX${value.slice(5, 9)}X`;
    case 'mobile': {
      const digits = value.replace(/\D/g, '').slice(-10);
      return `XXXXXX${digits.slice(-4)}`;
    }
    case 'email': {
      const [local, domain] = value.split('@');
      return `${local.slice(0, 1)}***@${domain}`;
    }
    case 'ifsc':
      return `${value.slice(0, 4)}0XXXXXX`;
  }
}
