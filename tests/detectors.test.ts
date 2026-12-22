// Detector tests — run with: npm run test:detectors
// (Node 22+ strips TypeScript types natively, so this runs as-is.)
import {
  cardNetwork,
  findDetections,
  isValidAadhaar,
  isValidCard,
  luhnValidate,
  maskValue,
  verhoeffCheckDigit,
} from '../src/lib/detectors.ts';

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, detail = '') {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function typesIn(text: string): string[] {
  return findDetections(text).map((d) => d.type);
}

// Build a genuinely Verhoeff-valid Aadhaar from an 11-digit base.
const base = '23456789012';
const validAadhaar = base + verhoeffCheckDigit(base);
const spacedAadhaar = `${validAadhaar.slice(0, 4)} ${validAadhaar.slice(4, 8)} ${validAadhaar.slice(8)}`;
// Same number with the check digit broken.
const invalidAadhaar =
  validAadhaar.slice(0, 11) + String((Number(validAadhaar[11]) + 1) % 10);

console.log(`Generated valid Aadhaar for tests: ${spacedAadhaar}`);

console.log('\nAadhaar');
check('generated number passes Verhoeff validation', isValidAadhaar(validAadhaar));
check('plain 12-digit Aadhaar detected', typesIn(`Aadhaar: ${validAadhaar}`).join() === 'aadhaar');
check('spaced 4-4-4 Aadhaar detected', typesIn(`Aadhaar No. ${spacedAadhaar}`).join() === 'aadhaar');
check('invalid-checksum 12-digit number rejected', !isValidAadhaar(invalidAadhaar));
check(
  'invalid-checksum number produces no detection',
  findDetections(`Ref ${invalidAadhaar}`).filter((d) => d.type === 'aadhaar').length === 0,
);
check('12-digit number starting with 1 rejected (UIDAI rule)', !isValidAadhaar('123456789012'));

console.log('\nPAN / IFSC / email');
check('PAN detected', typesIn('PAN: AAAPL1234C').join() === 'pan');
check('company PAN detected', typesIn('PAN AAACC1234D').join() === 'pan');
check('IFSC detected', typesIn('IFSC SBIN0123456').join() === 'ifsc');
check('email detected', typesIn('Mail me at nitesh.babu@example.com please').join() === 'email');

console.log('\nMobile');
check('plain mobile detected', typesIn('Call 9876543210').join() === 'mobile');
check('+91 mobile detected', typesIn('Call +91 9876543210').join() === 'mobile');
check('+91 without space detected', typesIn('Call +919876543210').join() === 'mobile');
check('91-prefixed mobile detected', typesIn('Call 91-9876543210').join() === 'mobile');
check('5-5 split mobile detected', typesIn('Call 98765 43210').join() === 'mobile');
check('Bengaluru landline 080-12345678 not flagged as mobile', findDetections('Call 08012345678').length === 0);
check('10-digit number starting with 5 not flagged', findDetections('Ref 5876543210').length === 0);
check('trunk-zero mobile with label detected', typesIn('Mobile: 09876543210').join() === 'mobile');
check('trunk-zero mobile standalone detected', typesIn('09876543210').join() === 'mobile');
check('grouped trunk-zero mobile detected', typesIn('Call 0 98765 43210').join() === 'mobile');
check('+91 (0) mobile detected', typesIn('Mobile +91 (0)98765 43210').join() === 'mobile');
check('other mobile grouping detected', typesIn('Call 98 7654 3210').join() === 'mobile');
check('Ahmedabad landline shape not flagged bare', findDetections('07912345678').length === 0);
check('dashed Aadhaar detected', typesIn(`Aadhaar ${spacedAadhaar.replaceAll(' ', '-')}`).join() === 'aadhaar');
check('lowercase PAN detected', typesIn('pan aaapl1234c').join() === 'pan');
check('lowercase IFSC detected', typesIn('ifsc sbin0123456').join() === 'ifsc');

console.log('\nNo false positives / overlap handling');
check(
  'ordinary text has no detections',
  findDetections('The invoice total is 4500 rupees for 3 items dated 2026.').length === 0,
);
check(
  'order id and dates not flagged',
  findDetections('Order 123456 placed on 19/12/2026, amount Rs 1,299').length === 0,
);
const mixed = findDetections(
  `Aadhaar ${spacedAadhaar}, PAN AAAPL1234C, mobile +91 9876543210, IFSC HDFC0001234, email a.b@test.in`,
);
check(
  'mixed document finds all five types exactly once',
  mixed.length === 5 &&
    ['aadhaar', 'pan', 'mobile', 'ifsc', 'email'].every((t) =>
      mixed.some((d) => d.type === t),
    ),
  JSON.stringify(mixed),
);
check(
  'mobile pattern does not eat part of an Aadhaar',
  findDetections(spacedAadhaar).length === 1,
);

console.log('\nPayment cards (ATM / debit / credit)');
// Well-known Luhn-valid test numbers (not real cards).
check('Visa test number passes Luhn', luhnValidate('4111111111111111'));
check('plain Visa card detected', typesIn('Card 4111111111111111').join() === 'card');
check('grouped 4-4-4-4 Visa detected', typesIn('Card 4111 1111 1111 1111').join() === 'card');
check('dashed Mastercard detected', typesIn('Card 5555-5555-5555-4444').join() === 'card');
check('Amex 4-6-5 detected', typesIn('Amex 3782 822463 10005').join() === 'card');
check('RuPay card detected and labelled', typesIn('RuPay 6521 0000 0000 0007').join() === 'card' && cardNetwork('6521000000000007') === 'RuPay');
check('invalid Luhn rejected', !isValidCard('4111111111111112'));
check(
  'invalid Luhn produces no card detection',
  findDetections('Card 4111 1111 1111 1112').filter((d) => d.type === 'card').length === 0,
);
check('network labelled Visa', cardNetwork('4111111111111111') === 'Visa');
check('network labelled Mastercard', cardNetwork('5555555555554444') === 'Mastercard');
check('network labelled Amex', cardNetwork('378282246310005') === 'Amex');
check(
  'Aadhaar is not misdetected as a card',
  findDetections(`Aadhaar ${spacedAadhaar}`).every((d) => d.type === 'aadhaar'),
);
check(
  'card is not misdetected as Aadhaar/mobile',
  findDetections('Card 4111 1111 1111 1111').length === 1 &&
    findDetections('Card 4111 1111 1111 1111')[0].type === 'card',
);
check('12-digit number is never a card', !isValidCard(validAadhaar));
const mixed6 = findDetections(
  `Aadhaar ${spacedAadhaar}, card 4111 1111 1111 1111, PAN AAAPL1234C, mobile +91 9876543210, IFSC HDFC0001234, email a.b@test.in`,
);
check(
  'mixed document finds all six types exactly once',
  mixed6.length === 6 &&
    ['aadhaar', 'card', 'pan', 'mobile', 'ifsc', 'email'].every((t) =>
      mixed6.some((d) => d.type === t),
    ),
  JSON.stringify(mixed6),
);

console.log('\nMasking');
check('Aadhaar masked to last 4', maskValue('aadhaar', spacedAadhaar) === `XXXX XXXX ${validAadhaar.slice(-4)}`);
check('mobile masked to last 4', maskValue('mobile', '+91 9876543210') === 'XXXXXX3210');
check('email masked', maskValue('email', 'nitesh@example.com') === 'n***@example.com');
check('card masked with network and last 4', maskValue('card', '4111 1111 1111 1111') === 'Visa •••• 1111');

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
