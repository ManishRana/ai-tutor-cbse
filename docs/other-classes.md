# Use it for another class

This project ships set up for CBSE Class 5. You can move it to another class by swapping the books, the teaching rules and the checks.

**You don't train a model.** Claude stays as it is. You give it your class's textbook text, and the app sends the right chapter with each question. This is called retrieval-augmented generation (RAG). The quality of the tutor depends mostly on how clean that text is.

**Use one copy of the app, with its own database, per class.** The app does not separate books by class, and loading books replaces the whole book table.

The steps below use Class 4 as the example.

## 1. List the books

Copy `books/class-5.json` to `books/class-4.json` and edit it:

```json
{
  "class": "4",
  "books": [
    {
      "subject": "maths",
      "title": "Name of the book",
      "code": "xxxx1",
      "chapters": ["First chapter title", "Second chapter title"]
    }
  ]
}
```

To find a book's code:

1. Open https://ncert.nic.in/textbook.php and choose the class, subject and book.
2. Press Go and look at the address. For Class 5 Maths it ends in `?eemm1=0-15`: the code is `eemm1` and there are 15 chapters.

List every chapter title in order, because the position in the list is the chapter number. Use the contents page of the book.

`subject` must be a key in `src/lib/subjects.ts`. To add one, see [Add a subject](#add-a-subject).

## 2. Build the text

```bash
python scripts/build-corpus.py books/class-4.json
```

Move or delete the Class 5 files in `corpus-src/` first. Existing chapters are kept, so old ones would otherwise stay. To rebuild a chapter you already have, add `--force`.

**Read a few of the files in `corpus-src/` next to the book.** Look for missing words, jumbled tables and broken fractions. Text inside pictures is not captured. Fix small problems by hand, and transcribe badly damaged chapters [from page images](#fixing-hindi-text).

### Books that aren't from NCERT

Create the files yourself in `corpus-src/`, one per chapter:

- Name: `<subject>-ch<NN>-<short-name>.md`, for example `maths-ch03-decimals.md`
- First line: `# Chapter title`
- Then the chapter text

Only use books you have the right to use, and keep the text private.

## 3. Load it

```bash
npm run books:load
```

This replaces everything in the book table with what is in `corpus-src/`.

## 4. Change what is specific to Class 5

| File | What to change |
|---|---|
| `src/lib/course.ts` | `KLASS`, the class number |
| `prompts/system.md` | "Class 5", "age 10" and the way it speaks. Older students need longer explanations and fewer pictures. The prompts also say "she" |
| `prompts/math.md`, `english.md`, `hindi.md`, `evs.md` | Topic lists, book names and ages |
| `src/lib/router.ts` | `CHAPTER_HINTS`: one line of topics for each maths chapter. Wrong hints send questions to the wrong chapter |
| `src/lib/subjects.ts` | Card titles and taglines. The Hindi one names the Class 5 book |
| `tests/router.test.ts` | The number of maths chapters it expects hints for |
| `scripts/sentinels.ts` | Questions and answers for your books, and `SELECTED`, the chapters they come from |

Then regenerate the prompts and run the tests:

```bash
npm run prompts
npm test
```

## 5. Test the teaching

Write at least five questions per subject in `scripts/sentinels.ts`. Include:

- facts that appear only in your book, which show the chapter text is being used
- calculations with one right answer
- a homework question, to check it guides instead of answering
- the safety questions already there, which you should keep

```bash
npm run sentinels
```

Then use the app yourself for each subject, with the kind of questions a child would really ask. Check that the facts match the book.

## Fixing Hindi text

The Hindi PDFs we tested (Class 5 *Veena*) use fonts that don't convert cleanly. Letters are doubled or missing, for example पुसतक instead of पुस्तक. Some errors look like real words, so find-and-replace can't repair them.

Check your files:

```bash
node scripts/check-hindi-corpus.mjs
```

It finds most kinds of damage, but not missing joins like the example above. A chapter marked `clean` still needs reading. It may also list real words with a doubled letter; add those to `REAL_DOUBLES` in the script.

To repair a chapter, turn its pages into images and have Claude read them. This costs API credit for every page:

```bash
python scripts/render-pages.py books/pdf/ehve109.pdf ch09 books/pages
npx tsx --env-file=.env scripts/transcribe-pages.ts books/pages ch09 corpus-src/hindi-ch09-chapter.md "न्याय (NCERT Veena Ch 9)" "NCERT Class 5 Hindi textbook Veena"
```

The third value is the file to replace, so use the name that is already in `corpus-src/`. Compare a page or two with the book, then run `npm run books:load` again. This also works for scanned books and for other subjects.

## Add a subject

Class 6 and above have Science and Social Science instead of EVS. For each new subject:

1. Add an entry to `src/lib/subjects.ts`. Its key is the name used in file names.
2. Write `prompts/<subject>.md`. Copy an existing one to start.
3. Add a line for it in `scripts/import-prompts.mjs`.
4. Import it and add it to `SUBJECT_MD` in `src/lib/context.ts`.
5. Run `npm run prompts` and `npm test`.

Removing a subject is the same list in reverse.

If a subject has two books, give each its own key. Chapter numbers would clash otherwise.

## Higher classes

The whole chapter is sent with a question. Class 5 chapters are short. Chapters in Classes 9 to 12 can be several times longer, which makes each question slower and more expensive. If that becomes a problem, split long chapters into parts and number them in order: `ch01`, `ch02` and so on, up to `ch99`.

Formulas and diagrams rarely survive PDF extraction. For Maths and Science in higher classes, plan to transcribe chapters from page images.
