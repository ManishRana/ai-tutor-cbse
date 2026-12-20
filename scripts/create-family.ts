// Adds one family with one child and prints the login code.
//   npm run family -- --child Asha --pin 4821 [--family "Rao family"]
import 'dotenv/config';
import { randomInt } from 'node:crypto';
import { parseArgs } from 'node:util';
import { db } from '../src/lib/db';
import { families, students } from '../src/lib/schema';
import { hashPin } from '../src/lib/auth';
import { KLASS } from '../src/lib/course';

const { values } = parseArgs({ options: { child: { type: 'string' }, pin: { type: 'string' }, family: { type: 'string' } } });
const { child, pin } = values;
if (!child || !pin || !/^\d{4,8}$/.test(pin)) {
  console.error('usage: npm run family -- --child Asha --pin 4821 [--family "Rao family"]   (PIN: 4-8 digits)');
  process.exit(1);
}

// no 0/O or 1/I: a child types this
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const block = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

async function main(childName: string, parentPin: string) {
  const loginCode = `${block()}-${block()}`;
  const [fam] = await db.insert(families)
    .values({ name: values.family ?? `${childName}'s family`, loginCode, parentPinHash: hashPin(parentPin) }).returning();
  await db.insert(students).values({ familyId: fam.id, name: childName, klass: KLASS });
  console.log(`created. login code: ${loginCode}  (parent PIN: the one you chose)`);
}
main(child, pin).catch(e => { console.error(e); process.exit(1); });
