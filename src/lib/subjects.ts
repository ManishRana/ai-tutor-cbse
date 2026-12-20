// One registry for everything subject-flavoured: keys, labels, colours.
// To add a subject, follow the list in docs/other-classes.md.
export const SUBJECTS = {
  maths: {
    title: 'Maths', emoji: '🔢',
    grad: 'from-sky-400 to-blue-600', shadow: 'shadow-blue-600/20',
    tag: 'Numbers, puzzles & quick tricks', doodles: ['÷', '+'],
  },
  vocabulary: {
    title: 'Word Wizard', emoji: '🪄',
    grad: 'from-fuchsia-400 to-violet-600', shadow: 'shadow-violet-600/20',
    tag: 'New words & their magic meanings', doodles: ['अ', 'Zz'],
  },
  english: {
    title: 'English', emoji: '📖',
    grad: 'from-amber-400 to-orange-600', shadow: 'shadow-orange-600/20',
    tag: 'Stories, poems & grammar', doodles: ['Aa', '?!'],
  },
  hindi: {
    title: 'हिंदी', emoji: '🦚',
    grad: 'from-rose-400 to-pink-600', shadow: 'shadow-pink-600/20',
    tag: 'वीणा की कहानियाँ और कविताएँ', doodles: ['क', 'ह'],
  },
  evs: {
    title: 'EVS', emoji: '🌍',
    grad: 'from-emerald-400 to-teal-600', shadow: 'shadow-teal-600/20',
    tag: 'The world around us', doodles: ['✺', '✦'],
  },
} as const;

export type Subject = keyof typeof SUBJECTS;
export const SUBJECT_KEYS = Object.keys(SUBJECTS) as Subject[];
export const isSubject = (s: string): s is Subject => s in SUBJECTS;
