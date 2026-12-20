import { describe, it, expect } from 'vitest';
import { toSpeakable } from '../src/lib/speakable';

describe('toSpeakable', () => {
  it('strips markdown headings and emphasis', () => {
    expect(toSpeakable('## Explanation\n**4/5 is bigger.**')).toBe('Explanation\n4 by 5 is bigger.');
  });
  it('converts math symbols to English words', () => {
    expect(toSpeakable('12 ÷ 6 = 2')).toBe('12 divided by 6 equals 2');
    expect(toSpeakable('6 × 7 = 42')).toBe('6 times 7 equals 42');
    expect(toSpeakable('1 + 2 + 3 = 6')).toBe('1 plus 2 plus 3 equals 6');
    expect(toSpeakable('100 - 37 = 63')).toBe('100 minus 37 equals 63');
  });
  it('speaks fractions Indian-style', () => {
    expect(toSpeakable('So 12/18 = 2/3')).toBe('So 12 by 18 equals 2 by 3');
  });
  it('does not mangle hyphenated words or dates', () => {
    expect(toSpeakable('well-known fact')).toBe('well-known fact');
  });
  it('keeps Hindi text intact', () => {
    expect(toSpeakable('**हिंदी में**: 4/5 बड़ा है')).toBe('हिंदी में: 4 by 5 बड़ा है');
  });
  it('drops code blocks and emoji', () => {
    expect(toSpeakable('Look:\n```\n■■■■□\n```\nGreat job! 🌟')).toBe('Look:\nGreat job!');
  });
  it('adds pause breaks between sentences', () => {
    expect(toSpeakable('One step done. Now the next one! Ready?')).toBe('One step done.\nNow the next one!\nReady?');
  });
  it('turns arrows and standalone dashes into pauses', () => {
    expect(toSpeakable('12/18 -> 2/3')).toBe('12 by 18.\n2 by 3');
    expect(toSpeakable('Step 1 → think')).toBe('Step 1.\nthink');
    expect(toSpeakable('Delhi — Mumbai')).toBe('Delhi.\nMumbai');
    expect(toSpeakable('roti - chawal')).toBe('roti.\nchawal');
  });
  it('digit-adjacent dash stays minus, never a pause', () => {
    expect(toSpeakable('50 - 20')).toBe('50 minus 20');
  });
});

import { englishNumbersToWords } from '../src/lib/speakable';

describe('englishNumbersToWords (applied per line, only lines without Devanagari)', () => {
  it('converts integers in English lines to English words', () => {
    expect(englishNumbersToWords('45 rounds to 50')).toBe('forty-five rounds to fifty');
    expect(englishNumbersToWords('86,400 seconds in a day')).toBe('eighty-six thousand four hundred seconds in a day');
    expect(englishNumbersToWords('12 by 18 equals 2 by 3')).toBe('twelve by eighteen equals two by three');
  });
  it('leaves Hindi lines untouched so Hindi voice reads Hindi numbers', () => {
    expect(englishNumbersToWords('12 of 18 at start\nहिंदी में 12 और 18 वही रहें')).toBe('twelve of eighteen at start\nहिंदी में 12 और 18 वही रहें');
  });
  it('handles decimals and big Indian numbers', () => {
    expect(englishNumbersToWords('2.5 is half of 5')).toBe('two point five is half of five');
    expect(englishNumbersToWords('1,00,000 is 1 lakh')).toBe('one lakh is one lakh');
  });
  it('zero and teens', () => {
    expect(englishNumbersToWords('0 then 13 then 19')).toBe('zero then thirteen then nineteen');
  });
});

describe('markdown tables become mathematical speech', () => {
  it('reads a place-value chart as value + place name', () => {
    const md = '| TTh | Th | H | T | O |\n|---|---|---|---|---|\n| 8 | 6 | 4 | 0 | 0 |';
    expect(toSpeakable(md)).toBe('8 ten thousands, 6 thousands, 4 hundreds, 0 tens, 0 ones');
  });
  it('reads multiple data rows as separate sentences', () => {
    const md = '| H | T | O |\n|---|---|---|\n| 1 | 2 | 9 |\n| 2 | 0 | 2 |';
    expect(toSpeakable(md)).toBe('1 hundreds, 2 tens, 9 ones.\n2 hundreds, 0 tens, 2 ones');
  });
  it('generic tables still read cell by cell with headers', () => {
    const md = '| City | Cost |\n|---|---|\n| Goa | 45,730 |';
    expect(toSpeakable(md)).toBe('Goa City, 45,730 Cost');
  });
});

describe('comparisons, powers, roots, percent', () => {
  it('speaks comparison signs instead of dropping them', () => {
    expect(toSpeakable('5 > 3')).toBe('5 is greater than 3');
    expect(toSpeakable('4/6 < 4/5')).toBe('4 by 6 is less than 4 by 5');
    expect(toSpeakable('7 ≠ 8')).toBe('7 is not equal to 8');
    expect(toSpeakable('x ≥ 2')).toBe('x is greater than or equal to 2');
  });
  it('does not double the "is" in a yes/no question', () => {
    expect(toSpeakable('Is 4/5 > 4/6?')).toBe('Is 4 by 5 greater than 4 by 6?');
    expect(toSpeakable('Is 3 ≠ 4?')).toBe('Is 3 not equal to 4?');
    expect(toSpeakable('So 5 > 3. Is 2 < 1?')).toBe('So 5 is greater than 3.\nIs 2 less than 1?');
    expect(toSpeakable('क्या 5 > 3 है?')).toBe('क्या 5 is greater than 3 है?');
  });
  it('keeps blockquote markers silent', () => {
    expect(toSpeakable('> Remember this')).toBe('Remember this');
  });
  it('reads squares, cubes and square roots', () => {
    expect(toSpeakable('5² = 25')).toBe('5 squared equals 25');
    expect(toSpeakable('2³ = 8')).toBe('2 cubed equals 8');
    expect(toSpeakable('√49 = 7')).toBe('square root of 49 equals 7');
  });
  it('reads percent and x-as-times between digits', () => {
    expect(toSpeakable('50% of 20')).toBe('50 percent of 20');
    expect(toSpeakable('3 x 4 = 12')).toBe('3 times 4 equals 12');
  });
  it('reads mixed numbers as whole and fraction', () => {
    expect(toSpeakable('4 1/2 kg')).toBe('4 and 1 by 2 kilograms');
  });
});

describe('units and rupees follow the line language', () => {
  it('expands units on English lines, singular for 1', () => {
    expect(toSpeakable('4kg = 4000 g')).toBe('4 kilograms equals 4000 grams');
    expect(toSpeakable('1 km is far')).toBe('1 kilometre is far');
    expect(toSpeakable('Pour 250 ml')).toBe('Pour 250 millilitres');
  });
  it('uses Hindi unit names on Hindi lines', () => {
    expect(toSpeakable('इसमें 2 kg चावल है')).toBe('इसमें 2 किलोग्राम चावल है');
  });
  it('never touches words that start with a unit letter', () => {
    expect(toSpeakable('2 lakh and 5 men')).toBe('2 lakh and 5 men');
  });
  it('speaks operators between quantities that carry units', () => {
    expect(toSpeakable('4000 g + 500 g = 4500 g')).toBe('4000 grams plus 500 grams equals 4500 grams');
    expect(toSpeakable('Is 4500 g > 4 kg?')).toBe('Is 4500 grams greater than 4 kilograms?');
    expect(toSpeakable('5 kg - 2 kg')).toBe('5 kilograms minus 2 kilograms');
  });
  it('never reads a list bullet on the next line as minus', () => {
    expect(toSpeakable('Total 4500 g\n- 4 kg is one part')).toBe('Total 4500 grams.\n4 kilograms is one part');
    expect(toSpeakable('Step 1\n- 2 apples')).toBe('Step 1.\n2 apples');
  });
  it('keeps the comma after an amount as a pause', () => {
    expect(toSpeakable('It costs ₹60, and more')).toBe('It costs 60 rupees, and more');
    expect(englishNumbersToWords('I have 60, you have 40')).toBe('I have sixty, you have forty');
  });
  it('reads rupees after the amount', () => {
    expect(toSpeakable('A pen costs ₹45')).toBe('A pen costs 45 rupees');
    expect(toSpeakable('Rs. 1,250 total')).toBe('1,250 rupees total');
    expect(toSpeakable('इसकी कीमत ₹10 है')).toBe('इसकी कीमत 10 रुपये है');
  });
});

describe('drawing reuse markers', () => {
  it('[[draw:N]] is never spoken', () => {
    expect(toSpeakable('Look! [[draw:7]] A jug.')).toBe('Look!\nA jug.');
  });
});
