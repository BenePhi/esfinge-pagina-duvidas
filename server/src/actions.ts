// Actions da Esfinge — portação fiel de `server/src/actions.ts` do
// artefato Muse. Mesmos nomes, mesmos schemas Zod, mesmas descrições e
// a mesma semântica de cada handler; o que mudou é só a moldura:
//
//  - `defineAction` do SDK virou um objeto simples { request, response,
//    handler }, despachado por POST /api/actions (server.ts);
//  - `ctx.db` é a instância Drizzle/Postgres do servidor;
//  - `ctx.invalidateQueries()` some (quem invalida é o cliente, via
//    React Query, como o App já fazia também);
//  - `requireProfessor` não lê mais `ctx.viewer`: exige a credencial
//    própria do professor (sessão da Porta do Mestre ou a chave da
//    Iris), calculada pelo servidor a cada chamada. Sem credencial
//    válida, recusa SEMPRE — num site público não existe a exceção
//    "sem viewer" do desenho antigo.
//
// Flow: a student submits a question (name + class code + the doubt) and
// it lands in the moderation queue as `pending` — invisible to the class.
// The professor reviews the queue, writes the answer (prepared with Iris
// and approved by him) and publishes it; only then does the question
// appear on the public board. `getReport` summarises what arrived.

import { asc, desc, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { z } from "zod";
import * as schema from "./db/schema.js";

export class ActionError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface ActionCtx {
  db: NodePgDatabase<typeof schema>;
  isProfessor: boolean;
}

export interface ActionDef<Req extends z.ZodType = z.ZodType, Res extends z.ZodType = z.ZodType> {
  description: string;
  request: Req;
  response: Res;
  handler: (ctx: ActionCtx, args: z.output<Req>) => Promise<z.output<Res>>;
}

function defineAction<Req extends z.ZodType, Res extends z.ZodType>(
  def: ActionDef<Req, Res>,
): ActionDef<Req, Res> {
  return def;
}

// Moderation is the professor's area, enforced server-side: the queue and
// the report carry each student's RA (identification data kept only for
// his check against the official class list), and publishing/dismissing
// changes what the whole class sees. On the public site the gate is the
// professor's own credential (Master session cookie or Iris's admin key):
// no valid credential, no moderation — no exceptions.
function requireProfessor(ctx: ActionCtx) {
  if (!ctx.isProfessor) {
    throw new ActionError(403, "Área restrita: só o Prof. Bene acessa a moderação desta página.");
  }
}

// Public shape: what the whole class may see on the board. It carries the
// student's NAME only — the RA (registro acadêmico) is identification data
// and is never exposed publicly.
const publicQuestionShape = z.object({
  id: z.number(),
  studentName: z.string(),
  topic: z.string(),
  body: z.string(),
  answer: z.string().nullable(),
  status: z.enum(["pending", "answered", "dismissed"]),
  createdAt: z.string(),
  answeredAt: z.string().nullable(),
});

// Moderation shape: only the professor's queue uses it, and it adds the RA
// so he can check the question against his official class list.
const pendingQuestionShape = publicQuestionShape.extend({
  studentRa: z.string(),
  classCode: z.string(),
});

type QuestionRow = typeof schema.questions.$inferSelect;

function toPublicQuestion(row: QuestionRow): z.infer<typeof publicQuestionShape> {
  return {
    id: row.id,
    studentName: row.studentName,
    topic: row.topic,
    body: row.body,
    answer: row.answer,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    answeredAt: row.answeredAt ? row.answeredAt.toISOString() : null,
  };
}

function toPendingQuestion(row: QuestionRow): z.infer<typeof pendingQuestionShape> {
  return { ...toPublicQuestion(row), studentRa: row.studentRa, classCode: row.classCode };
}

export const Actions = {

  checkModerationAccess: defineAction({
    description:
      "Reports only whether the current caller is the professor (valid Master session or Iris's admin key), so the client can render the owner-only Moderação entry. Returns a single boolean — no student data, no queue content. Anonymous callers get false: the entry is a browser concern, and the moderation actions themselves keep their own requireProfessor gate.",
    request: z.object({}),
    response: z.object({ isOwner: z.boolean() }),
    async handler(ctx) {
      return { isOwner: ctx.isProfessor };
    },
  }),

  listAnswered: defineAction({
    description:
      "Lists the questions already answered and published on the public board, most recently answered first.",
    request: z.object({
      limit: z.number().int().positive().max(200).default(100),
    }),
    response: z.object({ questions: z.array(publicQuestionShape) }),
    async handler(ctx, args) {
      const db = ctx.db;
      const rows = await db
        .select()
        .from(schema.questions)
        .where(eq(schema.questions.status, "answered"))
        .orderBy(desc(schema.questions.answeredAt), desc(schema.questions.id))
        .limit(args.limit);
      return { questions: rows.map(toPublicQuestion) };
    },
  }),

  listPending: defineAction({
    description:
      "Lists the moderation queue: questions waiting for review and an answer, oldest first.",
    request: z.object({
      limit: z.number().int().positive().max(200).default(100),
    }),
    response: z.object({ questions: z.array(pendingQuestionShape) }),
    async handler(ctx, args) {
      requireProfessor(ctx);
      const db = ctx.db;
      const rows = await db
        .select()
        .from(schema.questions)
        .where(eq(schema.questions.status, "pending"))
        .orderBy(asc(schema.questions.createdAt), asc(schema.questions.id))
        .limit(args.limit);
      return { questions: rows.map(toPendingQuestion) };
    },
  }),

  submitQuestion: defineAction({
    description:
      "A student leaves a question for Iris with their full name and RA (academic registration, kept only for the professor's moderation check and never published); it enters the moderation queue and is not public until answered.",
    request: z.object({
      studentName: z.string().trim().min(1).max(80),
      studentRa: z.string().trim().min(1).max(30),
      classCode: z.string().trim().max(30).default(""),
      topic: z.string().trim().max(60).default(""),
      body: z.string().trim().min(3).max(1200),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db;
      const [inserted] = await db
        .insert(schema.questions)
        .values({
          studentName: args.studentName,
          studentRa: args.studentRa,
          classCode: args.classCode.toUpperCase(),
          topic: args.topic,
          body: args.body,
          status: "pending",
        })
        .returning();
      if (!inserted) {
        throw new Error("submitQuestion: insert returned no rows");
      }
      return { id: inserted.id };
    },
  }),

  publishAnswer: defineAction({
    description:
      "Publishes Iris's answer to a pending question, making the question and answer visible to the whole class on the public board.",
    request: z.object({
      id: z.number().int().positive(),
      answer: z.string().trim().min(1).max(4000),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      requireProfessor(ctx);
      const db = ctx.db;
      const [row] = await db
        .select()
        .from(schema.questions)
        .where(eq(schema.questions.id, args.id))
        .limit(1);
      if (!row) {
        throw new Error("Pergunta não encontrada.");
      }
      if (row.status !== "pending") {
        throw new Error("Esta pergunta já saiu da fila de moderação.");
      }
      await db
        .update(schema.questions)
        .set({ answer: args.answer, status: "answered", answeredAt: new Date() })
        .where(eq(schema.questions.id, args.id));
      return { ok: true };
    },
  }),

  dismissQuestion: defineAction({
    description:
      "Removes a pending question from the moderation queue without publishing it (duplicate, off-topic or already resolved in class).",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      requireProfessor(ctx);
      const db = ctx.db;
      const [row] = await db
        .select()
        .from(schema.questions)
        .where(eq(schema.questions.id, args.id))
        .limit(1);
      if (!row) {
        throw new Error("Pergunta não encontrada.");
      }
      if (row.status !== "pending") {
        throw new Error("Esta pergunta já saiu da fila de moderação.");
      }
      await db
        .update(schema.questions)
        .set({ status: "dismissed" })
        .where(eq(schema.questions.id, args.id));
      return { ok: true };
    },
  }),

  submitSuggestion: defineAction({
    description:
      "A student sends a PRIVATE suggestion or critique (full name + RA + text). It is never published anywhere: it goes only to the professor's private queue in the moderation area.",
    request: z.object({
      studentName: z.string().trim().min(1).max(80),
      studentRa: z.string().trim().min(1).max(30),
      studentEmail: z.string().trim().email().max(120),
      body: z.string().trim().min(3).max(1500),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db;
      const [inserted] = await db
        .insert(schema.suggestions)
        .values({ studentName: args.studentName, studentRa: args.studentRa, studentEmail: args.studentEmail, body: args.body, status: "pending" })
        .returning();
      if (!inserted) throw new Error("submitSuggestion: insert returned no rows");
      return { id: inserted.id };
    },
  }),

  listSuggestions: defineAction({
    description:
      "Lists the PRIVATE suggestions/critiques queue (professor only): suggestions waiting to be read, oldest first. Students never see this list.",
    request: z.object({
      limit: z.number().int().positive().max(200).default(100),
    }),
    response: z.object({
      suggestions: z.array(
        z.object({
          id: z.number(),
          studentName: z.string(),
          studentRa: z.string(),
          studentEmail: z.string(),
          body: z.string(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      requireProfessor(ctx);
      const db = ctx.db;
      const rows = await db
        .select()
        .from(schema.suggestions)
        .where(eq(schema.suggestions.status, "pending"))
        .orderBy(asc(schema.suggestions.createdAt), asc(schema.suggestions.id))
        .limit(args.limit);
      return {
        suggestions: rows.map((r) => ({
          id: r.id,
          studentName: r.studentName,
          studentRa: r.studentRa,
          studentEmail: r.studentEmail,
          body: r.body,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  archiveSuggestion: defineAction({
    description:
      "Archives a private suggestion after the professor has read it (professor only), removing it from the private queue. It was never public and stays invisible to students.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      requireProfessor(ctx);
      const db = ctx.db;
      const [row] = await db.select().from(schema.suggestions).where(eq(schema.suggestions.id, args.id)).limit(1);
      if (!row) throw new Error("Sugestão não encontrada.");
      if (row.status !== "pending") throw new Error("Esta sugestão já foi arquivada.");
      await db
        .update(schema.suggestions)
        .set({ status: "archived" })
        .where(eq(schema.suggestions.id, args.id));
      return { ok: true };
    },
  }),

  listMaterials: defineAction({
    description:
      "Lists the Biblioteca da Esfinge links (title, Sphinx guide phrase, category and Classroom URL), in the order they were added. Files themselves live in Google Classroom; this page only points to them.",
    request: z.object({}),
    response: z.object({
      materials: z.array(
        z.object({
          id: z.number(),
          title: z.string(),
          description: z.string(),
          category: z.enum(["cronograma", "consulta", "download"]),
          url: z.string(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx) {
      const db = ctx.db;
      const rows = await db
        .select()
        .from(schema.materials)
        .orderBy(asc(schema.materials.id));
      return {
        materials: rows.map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          category: r.category,
          url: r.url,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  addMaterial: defineAction({
    description:
      "Adds a link to the Biblioteca da Esfinge (professor only). The file stays in Google Classroom; only the link, title, guide phrase and category are stored here.",
    request: z.object({
      title: z.string().trim().min(1).max(120),
      description: z.string().trim().max(300).default(""),
      category: z.enum(["cronograma", "consulta", "download"]).default("consulta"),
      url: z.string().trim().url().max(2000),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireProfessor(ctx);
      const db = ctx.db;
      const [inserted] = await db
        .insert(schema.materials)
        .values({ title: args.title, description: args.description, category: args.category, url: args.url })
        .returning();
      if (!inserted) throw new Error("addMaterial: insert returned no rows");
      return { id: inserted.id };
    },
  }),

  updateMaterial: defineAction({
    description:
      "Edits a Biblioteca da Esfinge link (professor only): title, guide phrase, category or Classroom URL.",
    request: z.object({
      id: z.number().int().positive(),
      title: z.string().trim().min(1).max(120),
      description: z.string().trim().max(300).default(""),
      category: z.enum(["cronograma", "consulta", "download"]),
      url: z.string().trim().url().max(2000),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      requireProfessor(ctx);
      const db = ctx.db;
      const [row] = await db.select().from(schema.materials).where(eq(schema.materials.id, args.id)).limit(1);
      if (!row) throw new Error("Material não encontrado.");
      await db
        .update(schema.materials)
        .set({ title: args.title, description: args.description, category: args.category, url: args.url })
        .where(eq(schema.materials.id, args.id));
      return { ok: true };
    },
  }),

  deleteMaterial: defineAction({
    description: "Removes a link from the Biblioteca da Esfinge (professor only). The file in Google Classroom is untouched.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      requireProfessor(ctx);
      const db = ctx.db;
      const [row] = await db.select().from(schema.materials).where(eq(schema.materials.id, args.id)).limit(1);
      if (!row) throw new Error("Material não encontrado.");
      await db.delete(schema.materials).where(eq(schema.materials.id, args.id));
      return { ok: true };
    },
  }),

  getReport: defineAction({
    description:
      "Summarises the questions box for the professor: totals waiting and answered, who asked, and which topics and class codes recur.",
    request: z.object({}),
    response: z.object({
      pendingCount: z.number(),
      answeredCount: z.number(),
      dismissedCount: z.number(),
      askers: z.array(z.object({ name: z.string(), ra: z.string(), classCode: z.string(), count: z.number() })),
      topics: z.array(z.object({ topic: z.string(), count: z.number() })),
      classes: z.array(z.object({ classCode: z.string(), count: z.number() })),
    }),
    async handler(ctx) {
      requireProfessor(ctx);
      const db = ctx.db;
      const rows = await db.select().from(schema.questions);
      const live = rows.filter((r) => r.status !== "dismissed");

      const askerMap = new Map<string, { name: string; ra: string; classCode: string; count: number }>();
      for (const r of live) {
        const key = `${r.studentName.toLowerCase()}|${r.studentRa}`;
        const entry = askerMap.get(key);
        if (entry) entry.count += 1;
        else askerMap.set(key, { name: r.studentName, ra: r.studentRa, classCode: r.classCode, count: 1 });
      }
      const topicMap = new Map<string, number>();
      for (const r of live) {
        if (r.topic) topicMap.set(r.topic, (topicMap.get(r.topic) ?? 0) + 1);
      }
      const classMap = new Map<string, number>();
      for (const r of live) {
        if (r.classCode) classMap.set(r.classCode, (classMap.get(r.classCode) ?? 0) + 1);
      }

      return {
        pendingCount: rows.filter((r) => r.status === "pending").length,
        answeredCount: rows.filter((r) => r.status === "answered").length,
        dismissedCount: rows.filter((r) => r.status === "dismissed").length,
        askers: [...askerMap.values()].sort((a, b) => b.count - a.count).slice(0, 10),
        topics: [...topicMap.entries()]
          .map(([topic, count]) => ({ topic, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10),
        classes: [...classMap.entries()]
          .map(([classCode, count]) => ({ classCode, count }))
          .sort((a, b) => b.count - a.count),
      };
    },
  }),
};
