import { toSpeakable, englishNumbersToWords } from '../src/lib/speakable';

// Prints what the voice will actually say for a tutor reply, as the hi-IN
// path does it (toSpeakable, then English number words on English lines).
const sample = process.argv[2] ?? `**4 1/2 kg = 4500 g** 🎉
- 4 kg = 4000 g
- 1/2 kg = 500 g
So 4000 g + 500 g = 4500 g. Is 4500 g > 4 kg? Yes!
A 1 kg bag of rice costs Rs. 60, and 25% off saves ₹15.
**हिंदी में:** 4 kg में 4000 g होते हैं, और कीमत ₹60 है।`;

console.log(englishNumbersToWords(toSpeakable(sample)));
