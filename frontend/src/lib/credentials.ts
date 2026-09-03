const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "!@#$";

function pick(set: string) {
  return set[Math.floor(Math.random() * set.length)];
}

/** Generates a readable, sufficiently random temporary password for a newly
 * created portal account (student, parent, or teacher login). Used only in
 * this mock, frontend only build to simulate the credentials an onboarding
 * email would contain. */
export function generateTempPassword() {
  return `Ewe${pick(UPPER)}${pick(LOWER)}${pick(LOWER)}${pick(DIGITS)}${pick(DIGITS)}${pick(SYMBOLS)}`;
}
