# AI Tutor for CBSE Class 5

I'm Manish, proud dad of Maahi and Mahdav. I built this tutor for Maahi, who is in Class 5. It's in its testing phase: she uses it for her homework and revision, and it changes almost every week based on what she tells me.

## The story so far

Maahi learns best when someone asks her the right question instead of handing her the answer. Tuition rarely works that way, and the chatbots we tried just gave answers. They didn't know her NCERT books, and I couldn't see what she was learning. So in July 2026 I started building one for her.

**The first version ran on my own laptop.** I wanted it free and private, with nothing leaving the house. It didn't survive the hardware: the graphics card produced garbage, and running large models on the processor shut the laptop down three times. The idea was right; the approach wasn't.

**Then Y Combinator published ["The Primer"](https://www.ycombinator.com/rfs#the-primer)**, a request for a personal AI tutor for every child. It was what I'd been building at home, so I rebuilt it properly: Claude for the teaching, Sarvam AI for Hindi and English voice, and her real textbooks as the source.

**Most features exist because Maahi ran into something.** The voice read "##" aloud as "hashtag hashtag". Hindi numbers crept into English sentences. Long answers got skipped, so the tutor learned to draw. A homework sheet was easier to photograph than to type. Each of those became a fix, usually the same day.

It covers Maths, English, Hindi and EVS for Class 5. If you have a child in another class, [docs/other-classes.md](docs/other-classes.md) explains how to set it up for their books.

## Screenshots

| | |
|---|---|
| ![Home screen](docs/screenshots/home.jpg) <br> Choosing a subject | ![A tutor reply with a drawing](docs/screenshots/tutor-reply.jpg) <br> A tutor reply with a drawing, as parents see it |
| ![Voice mode](docs/screenshots/voice.jpg) <br> Voice mode | ![Parent view](docs/screenshots/parent.jpg) <br> What parents see |

## What it does

- **Teaches from the book.** Each question is matched to a textbook chapter, and that chapter's text goes to the model with the question.
- **Guides first.** It gives hints and lets the child try before showing a full solution.
- **Speaks and listens.** There is a full-screen voice mode, and any reply can be read aloud.
- **Helps with homework photos.** The child photographs a worksheet and picks one question to work on.
- **Draws.** Simple pictures appear inside explanations and are reused later.
- **Remembers.** It keeps strong topics, weak topics and new words for each subject.
- **Shows parents everything.** A PIN-protected page has transcripts, progress, photos, and a flag on sessions worth a look.

## What you need

| | Used for |
|---|---|
| Node.js 22.12+ or 24 | Running the app |
| Python 3.10+ | Building the book text, once |
| [Neon](https://neon.tech) Postgres database | All data. The app uses Neon's driver, so a plain local Postgres won't work |
| [Anthropic API key](https://console.anthropic.com) | Tutoring (Claude Opus 5), chapter matching and summaries (Claude Haiku 4.5) |
| [Sarvam AI key](https://dashboard.sarvam.ai) | Hindi and English voice. Without it, typing still works |

Anthropic and Sarvam charge for use. `DAILY_TOKEN_BUDGET` limits each family's tutoring per day, but not voice use. Set spending limits in both accounts too.

## Set it up

**1. Install**

```bash
git clone https://github.com/ManishRana/ai-tutor-cbse.git
cd ai-tutor-cbse
npm install
pip install -r requirements.txt
```

**2. Add your keys**

Copy `.env.example` to `.env` and fill it in. Run this twice to make values for `AUTH_SECRET` and `ADMIN_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`.env` is ignored by git. Keep it that way.

**3. Create the database tables**

```bash
npm run db:push
```

**4. Build and load the book text**

NCERT's text is not in this repository, because NCERT holds the copyright. This downloads the chapter PDFs from ncert.nic.in and turns them into text on your computer:

```bash
python scripts/build-corpus.py books/class-5.json
npm run books:load
```

NCERT's server often drops connections. If a chapter fails, run the first command again; finished chapters are kept.

The Hindi PDFs have a damaged text layer, so many Hindi words come out misspelled. The tutor works with them, but quotes badly. [Fixing Hindi text](docs/other-classes.md#fixing-hindi-text) explains the repair.

**5. Add a family**

```bash
npm run family -- --child Asha --pin 4821
```

It prints a login code for the child. The PIN opens the parent page.

**6. Start it**

```bash
npm run dev
```

Open http://localhost:3000 and enter the login code. The parent page is at `/parent`.

## Put it online

The app runs on [Vercel](https://vercel.com). Import your copy of the repository, add the same variables from `.env` to the project settings, and deploy. `vercel.json` places it in Mumbai; change the region if your users are elsewhere.

The microphone only works on `https` addresses and on `localhost`.

## Check your changes

```bash
npm test            # unit tests, free
npm run sentinels   # 40 real questions to the tutor, costs API credit
```

`npm run sentinels` checks correct answers, Hindi support and safe behaviour. It needs the book text from step 4. Replies vary between runs, so repeat a failure before trusting it: `SENTINEL_ONLY` and `SENTINEL_REPEAT` are explained in `scripts/sentinels.ts`.

After editing anything in `prompts/`, run `npm run prompts`. The app reads the generated copy.

## How a question is answered

1. The child picks a chapter, or Claude Haiku picks the one that fits the question.
2. The app builds the prompt: teaching rules, the list of chapters, the full text of that one chapter, and the child's learning memory.
3. Claude Opus replies, and the reply appears as it is written.
4. When the session ends, Haiku updates the memory and decides whether to flag the session for the parent.

This is retrieval by chapter. There are no embeddings and no vector database, and no model is trained. The chapter part of the prompt is cached, which keeps repeat questions cheap.

| Folder | Contents |
|---|---|
| `prompts/` | How the tutor teaches, overall and per subject |
| `books/` | Book codes and chapter titles for each class |
| `corpus-src/` | Book text you build (not in git) |
| `src/lib/` | Prompt building, chapter matching, memory, speech |
| `src/app/` | Pages and API routes |
| `scripts/` | Book building, family setup, checks |

## Before other people's children use it

- Read [privacy.md](privacy.md) and change it to match how you run the service. You are responsible for parental consent and for the data you hold.
- Each login code can spend your API credit. Share codes only with people you know.
- An AI tutor can be wrong. Tell parents, and look at the transcripts yourself.

## Licence

The code is under the [MIT License](LICENSE): use it, change it and share it, as long as you keep the copyright notice. The licence does not cover NCERT's books.

## Book content

Textbook names and text belong to NCERT. This project is not affiliated with NCERT or CBSE. Do not publish the files you build in `corpus-src/` or `books/pdf/`.
