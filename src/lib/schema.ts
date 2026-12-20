import { pgTable, serial, text, integer, timestamp, jsonb, boolean, primaryKey } from 'drizzle-orm/pg-core';

export const families = pgTable('families', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  loginCode: text('login_code').notNull().unique(),
  parentPinHash: text('parent_pin_hash').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  familyId: integer('family_id').references(() => families.id).notNull(),
  name: text('name').notNull(),
  klass: text('class').default('5').notNull(),
  preferredLanguage: text('preferred_language').default('English with Hindi support').notNull(),
});

export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id').references(() => students.id).notNull(),
  subject: text('subject').notNull(),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  endedAt: timestamp('ended_at'),
  flag: text('flag'), // one line for the parent when something needs a look; null = nothing to report
});

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id').references(() => sessions.id).notNull(),
  role: text('role').notNull(), // 'user' | 'assistant'
  content: text('content').notNull(),
  voiceUsed: boolean('voice_used').default(false).notNull(),
  uploadId: integer('upload_id'),       // homework photo attached to this turn
  tokensIn: integer('tokens_in').default(0).notNull(),      // fresh input + cache reads (budget counts this)
  tokensOut: integer('tokens_out').default(0).notNull(),
  tokensCacheRead: integer('tokens_cache_read').default(0).notNull(),
  tokensCacheWrite: integer('tokens_cache_write').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// One learning memory per student per subject, so maths progress isn't
// overwritten by an EVS session and topic caps aren't shared across subjects.
export const studentMemory = pgTable('student_memory', {
  studentId: integer('student_id').references(() => students.id).notNull(),
  subject: text('subject').default('maths').notNull(),
  summary: text('summary').default('').notNull(),
  weakTopics: jsonb('weak_topics').$type<string[]>().default([]).notNull(),
  strongTopics: jsonb('strong_topics').$type<string[]>().default([]).notNull(),
  vocabLearned: jsonb('vocab_learned').$type<string[]>().default([]).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.studentId, t.subject] })]);

export const corpus = pgTable('corpus', {
  id: serial('id').primaryKey(),
  subject: text('subject').notNull(), // Subject key — see src/lib/subjects.ts
  klass: text('class').default('5').notNull(),
  chapter: text('chapter').notNull(), // sortable key e.g. 'ch01'
  title: text('title').notNull(),
  contentMd: text('content_md').notNull(),
  source: text('source').notNull(),
});

export const events = pgTable('events', {
  id: serial('id').primaryKey(),
  familyId: integer('family_id'),
  type: text('type').notNull(), // 'open' | 'login' | 'login_fail' | ...
  data: jsonb('data').$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const uploads = pgTable('uploads', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id').references(() => students.id).notNull(),
  kind: text('kind').default('homework').notNull(),
  mime: text('mime').notNull(),
  dataB64: text('data_b64').notNull(),   // compressed client-side (~100-300KB)
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const illustrations = pgTable('illustrations', {
  id: serial('id').primaryKey(),
  subject: text('subject').notNull(),
  chapter: text('chapter').notNull(),   // '' = general / unrouted
  concept: text('concept').notNull(),   // short label from the svg <title>
  svg: text('svg').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const ttsCache = pgTable('tts_cache', {
  hash: text('hash').primaryKey(),
  audioB64: text('audio_b64').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
