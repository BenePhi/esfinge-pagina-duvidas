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

/* ----------------------------------------------------- Porta do Convidado
   Duas portas na identificação (desenho aprovado pelo Prof. Bene em
   15/12/2026): o ALUNO entra com nome completo + RA, participa de tudo
   e pontua; o VISITANTE (professor, coordenação, convidado) entra com
   nome completo + função, SEM RA — vê todas as páginas e pode
   participar apenas de Perguntar à Esfinge, Fala viajante e Fórum.
   Todo conteúdo carrega a marca do autor (authorKind + guestRole): o
   visitante aparece com o selo VISITANTE/CONVIDADO e NUNCA pontua —
   ranking, relatório e barra do ciclo contam só autores "student". */

export const GUEST_ROLES = ["Professor(a)", "Coordenação", "Convidado(a)"] as const;

const authorIdentityFields = {
  authorKind: z.enum(["student", "guest"]).default("student"),
  guestRole: z.enum(GUEST_ROLES).optional(),
};

/* A regra da porta, valendo nos quatro envios (pergunta, sugestão,
   tópico e resposta do fórum): aluno sem RA não entra; visitante sem
   função declarada também não. O RA do aluno segue obrigatório — só
   quem entra pela porta do visitante é que não tem RA para dar. */
function refineAuthorIdentity(
  val: { authorKind: "student" | "guest"; guestRole?: (typeof GUEST_ROLES)[number]; studentRa?: string },
  ctx: { addIssue: (issue: { code: "custom"; path: string[]; message: string }) => void },
) {
  if (val.authorKind === "guest") {
    if (!val.guestRole) {
      ctx.addIssue({
        code: "custom",
        path: ["guestRole"],
        message: "Quem entra como visitante precisa dizer a sua função: professor(a), coordenação ou convidado(a).",
      });
    }
  } else if (val.studentRa !== undefined && val.studentRa.trim() === "") {
    ctx.addIssue({
      code: "custom",
      path: ["studentRa"],
      message: "Aluno entra com o nome completo e o RA — é o RA que abre a porta com o nome.",
    });
  }
}

// Public shape: what the whole class may see on the board. It carries the
// student's NAME only — the RA (registro acadêmico) is identification data
// and is never exposed publicly.
const publicQuestionShape = z.object({
  id: z.number(),
  studentName: z.string(),
  authorKind: z.enum(["student", "guest"]),
  guestRole: z.string(),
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
    authorKind: row.authorKind,
    guestRole: row.guestRole,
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

/* ---------------------------------------------------------- Fórum dos
   Viajantes: shapes e a conta da participação. Os pontos são DERIVADOS
   das linhas aprovadas (nada de contador guardado): tópico de aluno
   aprovado = 10, resposta de aluno aprovada = 5, Intervenção de Ouro
   = +10. Sementes e provocações são da Esfinge e não pontuam; resposta
   só conta se o tópico dela também estiver aprovado (descartar o
   tópico encerra a discussão inteira). O shape público leva só nome —
   o RA fica nos shapes de moderação/relatório, como no Mural. */

export const FORUM_POINTS = { topic: 10, reply: 5, gold: 10 } as const;

/* O alvo do ciclo no Fórum: 30 pontos fecham a nota da atividade do
   ciclo (pontos ÷ 3, teto 10 — a mesma conta do relatório). */
export const FORUM_CYCLE_TARGET = 30 as const;

/* Os ciclos do Fórum, pelas datas das provas no calendário da
   disciplina — sempre no fuso America/Sao_Paulo (UTC-3, sem horário de
   verão): ciclo 1 até a NP1 (17/03/2027, inclusive); ciclo 2 de
   18/03/2027 até a NP2 (09/06/2027, inclusive). Depois da NP2, a
   jornada do Fórum está encerrada e o que vale é o total do ciclo 2.
   O recorte é pelo approvedAt: um item conta no ciclo em que o
   professor o liberou. */
export function forumCurrentCycle(now: Date): {
  cycle: 1 | 2;
  closed: boolean;
  range: { from?: Date; to?: Date };
} {
  const spToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const cycle2 = {
    from: new Date("2027-03-18T00:00:00.000-03:00"),
    to: new Date("2027-06-09T23:59:59.999-03:00"),
  };
  if (spToday <= "2027-03-17") {
    return { cycle: 1, closed: false, range: { to: new Date("2027-03-17T23:59:59.999-03:00") } };
  }
  if (spToday <= "2027-06-09") {
    return { cycle: 2, closed: false, range: cycle2 };
  }
  return { cycle: 2, closed: true, range: cycle2 };
}

const publicForumReplyShape = z.object({
  id: z.number(),
  studentName: z.string(),
  authorKind: z.enum(["student", "guest"]),
  guestRole: z.string(),
  body: z.string(),
  kind: z.enum(["student", "sphinx"]),
  isGold: z.boolean(),
  createdAt: z.string(),
  approvedAt: z.string().nullable(),
});

const publicForumTopicShape = z.object({
  id: z.number(),
  studentName: z.string(),
  authorKind: z.enum(["student", "guest"]),
  guestRole: z.string(),
  title: z.string(),
  body: z.string(),
  kind: z.enum(["student", "seed"]),
  createdAt: z.string(),
  approvedAt: z.string().nullable(),
  replies: z.array(publicForumReplyShape),
});

const pendingForumTopicShape = z.object({
  id: z.number(),
  studentName: z.string(),
  studentRa: z.string(),
  authorKind: z.enum(["student", "guest"]),
  guestRole: z.string(),
  classCode: z.string(),
  title: z.string(),
  body: z.string(),
  kind: z.enum(["student", "seed"]),
  createdAt: z.string(),
});

const pendingForumReplyShape = z.object({
  id: z.number(),
  topicId: z.number(),
  topicTitle: z.string(),
  studentName: z.string(),
  studentRa: z.string(),
  authorKind: z.enum(["student", "guest"]),
  guestRole: z.string(),
  classCode: z.string(),
  body: z.string(),
  isGold: z.boolean(),
  createdAt: z.string(),
});

type ForumTopicRow = typeof schema.forumTopics.$inferSelect;
type ForumReplyRow = typeof schema.forumReplies.$inferSelect;

function toPublicForumReply(row: ForumReplyRow): z.infer<typeof publicForumReplyShape> {
  return {
    id: row.id,
    studentName: row.studentName,
    authorKind: row.authorKind,
    guestRole: row.guestRole,
    body: row.body,
    kind: row.kind,
    isGold: row.isGold,
    createdAt: row.createdAt.toISOString(),
    approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
  };
}

function toPublicForumTopic(row: ForumTopicRow): Omit<z.infer<typeof publicForumTopicShape>, "replies"> {
  return {
    id: row.id,
    studentName: row.studentName,
    authorKind: row.authorKind,
    guestRole: row.guestRole,
    title: row.title,
    body: row.body,
    kind: row.kind,
    createdAt: row.createdAt.toISOString(),
    approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
  };
}

function toPendingForumTopic(row: ForumTopicRow): z.infer<typeof pendingForumTopicShape> {
  return {
    id: row.id,
    studentName: row.studentName,
    studentRa: row.studentRa,
    authorKind: row.authorKind,
    guestRole: row.guestRole,
    classCode: row.classCode,
    title: row.title,
    body: row.body,
    kind: row.kind,
    createdAt: row.createdAt.toISOString(),
  };
}

function toPendingForumReply(row: ForumReplyRow): Omit<z.infer<typeof pendingForumReplyShape>, "topicTitle"> {
  return {
    id: row.id,
    topicId: row.topicId,
    studentName: row.studentName,
    studentRa: row.studentRa,
    authorKind: row.authorKind,
    guestRole: row.guestRole,
    classCode: row.classCode,
    body: row.body,
    isGold: row.isGold,
    createdAt: row.createdAt.toISOString(),
  };
}

export interface ForumParticipationEntry {
  name: string;
  ra: string;
  classCode: string;
  topics: number;
  replies: number;
  golds: number;
  points: number;
}

async function forumParticipation(
  db: ActionCtx["db"],
  range?: { from?: Date; to?: Date },
): Promise<ForumParticipationEntry[]> {
  const topics = await db
    .select()
    .from(schema.forumTopics)
    .where(eq(schema.forumTopics.status, "approved"));
  const replies = await db
    .select()
    .from(schema.forumReplies)
    .where(eq(schema.forumReplies.status, "approved"));
  const approvedTopicIds = new Set(topics.map((t) => t.id));
  const inRange = (approvedAt: Date | null): boolean => {
    if (!range) return true;
    if (!approvedAt) return false;
    if (range.from && approvedAt < range.from) return false;
    if (range.to && approvedAt > range.to) return false;
    return true;
  };
  const byStudent = new Map<string, ForumParticipationEntry>();
  const entryFor = (name: string, ra: string, classCode: string): ForumParticipationEntry => {
    const key = `${name.toLowerCase()}|${ra}`;
    const existing = byStudent.get(key);
    if (existing) return existing;
    const created: ForumParticipationEntry = { name, ra, classCode, topics: 0, replies: 0, golds: 0, points: 0 };
    byStudent.set(key, created);
    return created;
  };
  for (const t of topics) {
    // Só ALUNO pontua: tópico de visitante (authorKind "guest") entra na
    // conversa, mas fica fora daqui — e, por consequência, fora do
    // ranking, do relatório e da barra do ciclo.
    if (t.kind !== "student" || t.authorKind !== "student" || !inRange(t.approvedAt)) continue;
    const e = entryFor(t.studentName, t.studentRa, t.classCode);
    e.topics += 1;
    e.points += FORUM_POINTS.topic;
  }
  for (const r of replies) {
    if (r.kind !== "student" || r.authorKind !== "student" || !approvedTopicIds.has(r.topicId) || !inRange(r.approvedAt)) continue;
    const e = entryFor(r.studentName, r.studentRa, r.classCode);
    e.replies += 1;
    e.points += FORUM_POINTS.reply;
    if (r.isGold) {
      e.golds += 1;
      e.points += FORUM_POINTS.gold;
    }
  }
  return [...byStudent.values()];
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
      "A traveller leaves a question for the Esfinge: a student with full name and RA (academic registration, kept only for the professor's moderation check and never published), or a GUEST through the Porta do Convidado (full name + role, no RA). It enters the moderation queue and is not public until answered; a guest's published question carries the Visitante seal and role.",
    request: z
      .object({
        studentName: z.string().trim().min(1).max(80),
        studentRa: z.string().trim().max(30).default(""),
        ...authorIdentityFields,
        classCode: z.string().trim().max(30).default(""),
        topic: z.string().trim().max(60).default(""),
        body: z.string().trim().min(3).max(1200),
      })
      .superRefine(refineAuthorIdentity),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db;
      const [inserted] = await db
        .insert(schema.questions)
        .values({
          studentName: args.studentName,
          studentRa: args.authorKind === "guest" ? "" : args.studentRa,
          authorKind: args.authorKind,
          guestRole: args.authorKind === "guest" ? (args.guestRole ?? "") : "",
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

  editAnsweredQuestion: defineAction({
    description:
      "Edits the text (question body and/or published answer) of an ALREADY answered question on the public board — professor only. Used to correct wording or remove backstage notes from published texts. Never deletes the record and never changes who asked, when, or its status.",
    request: z.object({
      id: z.number().int().positive(),
      body: z.string().trim().min(3).max(1200).optional(),
      answer: z.string().trim().min(1).max(4000).optional(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      requireProfessor(ctx);
      if (args.body === undefined && args.answer === undefined) {
        throw new Error("Nada para editar: envie o novo texto da pergunta e/ou da resposta.");
      }
      const db = ctx.db;
      const [row] = await db
        .select()
        .from(schema.questions)
        .where(eq(schema.questions.id, args.id))
        .limit(1);
      if (!row) {
        throw new Error("Pergunta não encontrada.");
      }
      if (row.status !== "answered") {
        throw new Error("Só é possível editar perguntas já publicadas no Mural.");
      }
      const patch: { body?: string; answer?: string } = {};
      if (args.body !== undefined) patch.body = args.body;
      if (args.answer !== undefined) patch.answer = args.answer;
      await db.update(schema.questions).set(patch).where(eq(schema.questions.id, args.id));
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
      "A traveller sends a PRIVATE suggestion or critique (student: full name + RA; guest: full name + role, no RA — plus the e-mail for the professor's reply). It is never published anywhere: it goes only to the professor's private queue in the moderation area, with the CONVIDADO seal on guest entries.",
    request: z
      .object({
        studentName: z.string().trim().min(1).max(80),
        studentRa: z.string().trim().max(30).default(""),
        ...authorIdentityFields,
        studentEmail: z.string().trim().email().max(120),
        body: z.string().trim().min(3).max(1500),
      })
      .superRefine(refineAuthorIdentity),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db;
      const [inserted] = await db
        .insert(schema.suggestions)
        .values({
          studentName: args.studentName,
          studentRa: args.authorKind === "guest" ? "" : args.studentRa,
          authorKind: args.authorKind,
          guestRole: args.authorKind === "guest" ? (args.guestRole ?? "") : "",
          studentEmail: args.studentEmail,
          body: args.body,
          status: "pending",
        })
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
          authorKind: z.enum(["student", "guest"]),
          guestRole: z.string(),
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
          authorKind: r.authorKind,
          guestRole: r.guestRole,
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

  /* ------------------------------------------------------ Fórum dos
     Viajantes (Página 9): os alunos abrem os temas e discutem entre si;
     a Esfinge media só com perguntas (provocações) e lança as sementes.
     Tudo nasce `pending` na fila da moderação — como no Mural, nada
     aparece sem o professor liberar. Pontos de participação (desenho do
     Prof. Bene): tópico aprovado 10, resposta aprovada 5, Intervenção
     de Ouro (resposta destacada por ele) +10. A nota do ciclo, no
     relatório, é pontos ÷ 3 com teto 10. O RA segue a regra da casa:
     só na fila e no relatório do professor — nunca no fórum público
     nem no ranking. */

  listForumTopics: defineAction({
    description:
      "Lists the Fórum dos Viajantes as students see it: approved topics (newest first), each with its approved replies in order. Public shape — names only, never the RA. Seed topics (kind 'seed') are authored by 'A Esfinge'; her provocations appear as replies of kind 'sphinx'.",
    request: z.object({
      limit: z.number().int().positive().max(100).default(50),
    }),
    response: z.object({ topics: z.array(publicForumTopicShape) }),
    async handler(ctx, args) {
      const db = ctx.db;
      const topicRows = await db
        .select()
        .from(schema.forumTopics)
        .where(eq(schema.forumTopics.status, "approved"))
        .orderBy(desc(schema.forumTopics.approvedAt), desc(schema.forumTopics.id))
        .limit(args.limit);
      if (topicRows.length === 0) return { topics: [] };
      const replyRows = await db
        .select()
        .from(schema.forumReplies)
        .where(eq(schema.forumReplies.status, "approved"))
        .orderBy(asc(schema.forumReplies.approvedAt), asc(schema.forumReplies.id));
      const byTopic = new Map<number, ForumReplyRow[]>();
      for (const r of replyRows) {
        const list = byTopic.get(r.topicId);
        if (list) list.push(r);
        else byTopic.set(r.topicId, [r]);
      }
      return {
        topics: topicRows.map((t) => ({
          ...toPublicForumTopic(t),
          replies: (byTopic.get(t.id) ?? []).map(toPublicForumReply),
        })),
      };
    },
  }),

  getForumRanking: defineAction({
    description:
      "The public Ranking dos Viajantes: participation points per student (approved topic 10, approved reply 5, Golden Intervention +10), highest first. Names and points only — the RA never appears here.",
    request: z.object({}),
    response: z.object({
      ranking: z.array(
        z.object({
          name: z.string(),
          points: z.number(),
          topics: z.number(),
          replies: z.number(),
          golds: z.number(),
        }),
      ),
    }),
    async handler(ctx) {
      const entries = await forumParticipation(ctx.db);
      return {
        ranking: entries
          .map(({ name, points, topics, replies, golds }) => ({ name, points, topics, replies, golds }))
          .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name)),
      };
    },
  }),

  getMyForumCycle: defineAction({
    description:
      "The student's own Fórum dos Viajantes bar: how many participation points THEY have in the current cycle (approved items only, counted by approval date in America/Sao_Paulo — cycle 1 until the NP1 on 17/03/2027, cycle 2 from 18/03/2027 until the NP2 on 09/06/2027; after that, the closed journey answers with the cycle-2 total). Target is 30 points (the cycle grade is points ÷ 3, capped at 10). The student identifies with full name + RA exactly as in their submissions; the RA is used only to find their own items and is never returned. No match means 0 points, never an error.",
    request: z.object({
      studentName: z.string().trim().min(1).max(80),
      studentRa: z.string().trim().min(1).max(30),
    }),
    response: z.object({
      points: z.number(),
      cycle: z.number().int(),
      target: z.literal(FORUM_CYCLE_TARGET),
      note: z.number(),
      closed: z.boolean(),
    }),
    async handler(ctx, args) {
      const { cycle, closed, range } = forumCurrentCycle(new Date());
      const entries = await forumParticipation(ctx.db, range);
      const mine = entries.find(
        (e) => e.ra === args.studentRa && e.name.toLowerCase() === args.studentName.toLowerCase(),
      );
      const points = mine?.points ?? 0;
      return {
        points,
        cycle,
        target: FORUM_CYCLE_TARGET,
        note: Math.min(10, Math.round((points / 3) * 10) / 10),
        closed,
      };
    },
  }),

  submitForumTopic: defineAction({
    description:
      "A traveller opens a new topic in the Fórum dos Viajantes: a student with full name + RA (kept only for the professor's moderation check), or a GUEST (full name + role, no RA). It enters the moderation queue as pending — invisible until the professor approves it. An approved student topic scores 10 points; an approved GUEST topic is published with the VISITANTE seal and scores nothing.",
    request: z
      .object({
        studentName: z.string().trim().min(1).max(80),
        studentRa: z.string().trim().max(30).default(""),
        ...authorIdentityFields,
        classCode: z.string().trim().max(30).default(""),
        title: z.string().trim().min(3).max(120),
        body: z.string().trim().min(3).max(1500),
      })
      .superRefine(refineAuthorIdentity),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db;
      const [inserted] = await db
        .insert(schema.forumTopics)
        .values({
          studentName: args.studentName,
          studentRa: args.authorKind === "guest" ? "" : args.studentRa,
          authorKind: args.authorKind,
          guestRole: args.authorKind === "guest" ? (args.guestRole ?? "") : "",
          classCode: args.classCode.toUpperCase(),
          title: args.title,
          body: args.body,
          kind: "student",
          status: "pending",
        })
        .returning();
      if (!inserted) throw new Error("submitForumTopic: insert returned no rows");
      return { id: inserted.id };
    },
  }),

  submitForumReply: defineAction({
    description:
      "A traveller replies to a topic already published in the Fórum dos Viajantes: a student with full name + RA (moderation-only), or a GUEST (full name + role, no RA). The reply enters the moderation queue as pending — invisible until the professor approves it. An approved student reply scores 5 points; an approved GUEST reply is published with the VISITANTE seal and scores nothing.",
    request: z
      .object({
        topicId: z.number().int().positive(),
        studentName: z.string().trim().min(1).max(80),
        studentRa: z.string().trim().max(30).default(""),
        ...authorIdentityFields,
        classCode: z.string().trim().max(30).default(""),
        body: z.string().trim().min(3).max(1500),
      })
      .superRefine(refineAuthorIdentity),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db;
      const [topic] = await db
        .select()
        .from(schema.forumTopics)
        .where(eq(schema.forumTopics.id, args.topicId))
        .limit(1);
      if (!topic || topic.status !== "approved") {
        throw new Error("Este tópico ainda não está no fórum.");
      }
      const [inserted] = await db
        .insert(schema.forumReplies)
        .values({
          topicId: args.topicId,
          studentName: args.studentName,
          studentRa: args.authorKind === "guest" ? "" : args.studentRa,
          authorKind: args.authorKind,
          guestRole: args.authorKind === "guest" ? (args.guestRole ?? "") : "",
          classCode: args.classCode.toUpperCase(),
          body: args.body,
          kind: "student",
          status: "pending",
        })
        .returning();
      if (!inserted) throw new Error("submitForumReply: insert returned no rows");
      return { id: inserted.id };
    },
  }),

  listForumPending: defineAction({
    description:
      "The Fórum dos Viajantes moderation queue (professor only): pending topics and pending replies, oldest first, WITH each student's RA for his check against the official class list. Replies carry their topic's title for context.",
    request: z.object({
      limit: z.number().int().positive().max(200).default(100),
    }),
    response: z.object({
      topics: z.array(pendingForumTopicShape),
      replies: z.array(pendingForumReplyShape),
    }),
    async handler(ctx, args) {
      requireProfessor(ctx);
      const db = ctx.db;
      const topicRows = await db
        .select()
        .from(schema.forumTopics)
        .where(eq(schema.forumTopics.status, "pending"))
        .orderBy(asc(schema.forumTopics.createdAt), asc(schema.forumTopics.id))
        .limit(args.limit);
      const replyRows = await db
        .select()
        .from(schema.forumReplies)
        .where(eq(schema.forumReplies.status, "pending"))
        .orderBy(asc(schema.forumReplies.createdAt), asc(schema.forumReplies.id))
        .limit(args.limit);
      const titleById = new Map<number, string>();
      if (replyRows.length > 0) {
        const allTopics = await db.select().from(schema.forumTopics);
        for (const t of allTopics) titleById.set(t.id, t.title);
      }
      return {
        topics: topicRows.map(toPendingForumTopic),
        replies: replyRows.map((r) => ({
          ...toPendingForumReply(r),
          topicTitle: titleById.get(r.topicId) ?? "(tópico removido)",
        })),
      };
    },
  }),

  approveForumTopic: defineAction({
    description:
      "Approves a pending forum topic (professor only), publishing it in the Fórum dos Viajantes and scoring 10 participation points for its author — student authors only: a guest's topic is published with the VISITANTE seal and scores nothing.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      requireProfessor(ctx);
      const db = ctx.db;
      const [row] = await db.select().from(schema.forumTopics).where(eq(schema.forumTopics.id, args.id)).limit(1);
      if (!row) throw new Error("Tópico não encontrado.");
      if (row.status !== "pending") throw new Error("Este tópico já saiu da fila de moderação.");
      await db
        .update(schema.forumTopics)
        .set({ status: "approved", approvedAt: new Date() })
        .where(eq(schema.forumTopics.id, args.id));
      return { ok: true };
    },
  }),

  dismissForumTopic: defineAction({
    description:
      "Removes a forum topic from public view (professor only): works from the moderation queue (pending) and also takes down an already-published topic — its replies disappear with it and stop scoring.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      requireProfessor(ctx);
      const db = ctx.db;
      const [row] = await db.select().from(schema.forumTopics).where(eq(schema.forumTopics.id, args.id)).limit(1);
      if (!row) throw new Error("Tópico não encontrado.");
      if (row.status === "dismissed") throw new Error("Este tópico já foi descartado.");
      await db
        .update(schema.forumTopics)
        .set({ status: "dismissed" })
        .where(eq(schema.forumTopics.id, args.id));
      return { ok: true };
    },
  }),

  approveForumReply: defineAction({
    description:
      "Approves a pending forum reply (professor only), publishing it under its topic and scoring 5 participation points for its author (visible once the topic itself is published) — student authors only: a guest's reply is published with the VISITANTE seal and scores nothing.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      requireProfessor(ctx);
      const db = ctx.db;
      const [row] = await db.select().from(schema.forumReplies).where(eq(schema.forumReplies.id, args.id)).limit(1);
      if (!row) throw new Error("Resposta não encontrada.");
      if (row.status !== "pending") throw new Error("Esta resposta já saiu da fila de moderação.");
      await db
        .update(schema.forumReplies)
        .set({ status: "approved", approvedAt: new Date() })
        .where(eq(schema.forumReplies.id, args.id));
      return { ok: true };
    },
  }),

  dismissForumReply: defineAction({
    description:
      "Removes a forum reply (professor only): from the moderation queue (pending) or from public view if already published — it stops scoring either way.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      requireProfessor(ctx);
      const db = ctx.db;
      const [row] = await db.select().from(schema.forumReplies).where(eq(schema.forumReplies.id, args.id)).limit(1);
      if (!row) throw new Error("Resposta não encontrada.");
      if (row.status === "dismissed") throw new Error("Esta resposta já foi descartada.");
      await db
        .update(schema.forumReplies)
        .set({ status: "dismissed" })
        .where(eq(schema.forumReplies.id, args.id));
      return { ok: true };
    },
  }),

  setReplyGold: defineAction({
    description:
      "Marks or unmarks a student's forum reply as an Intervenção de Ouro (professor only) — his highlight for a reply that made the class think. A golden reply scores +10 extra participation points for its author.",
    request: z.object({ id: z.number().int().positive(), gold: z.boolean() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      requireProfessor(ctx);
      const db = ctx.db;
      const [row] = await db.select().from(schema.forumReplies).where(eq(schema.forumReplies.id, args.id)).limit(1);
      if (!row) throw new Error("Resposta não encontrada.");
      if (row.kind !== "student") throw new Error("Só respostas de alunos podem ser Intervenção de Ouro.");
      if (row.authorKind !== "student") throw new Error("Respostas de visitantes não pontuam — não recebem Intervenção de Ouro.");
      if (row.status === "dismissed") throw new Error("Esta resposta foi descartada.");
      await db
        .update(schema.forumReplies)
        .set({ isGold: args.gold })
        .where(eq(schema.forumReplies.id, args.id));
      return { ok: true };
    },
  }),

  publishSeedTopic: defineAction({
    description:
      "Publishes a pergunta-semente in the Fórum dos Viajantes (professor only): a topic authored by 'A Esfinge', born approved — her challenge that opens a discussion cycle, tied to the week's lesson and SKEPSIS cards.",
    request: z.object({
      title: z.string().trim().min(3).max(120),
      body: z.string().trim().min(3).max(1500),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireProfessor(ctx);
      const db = ctx.db;
      const [inserted] = await db
        .insert(schema.forumTopics)
        .values({
          studentName: "A Esfinge",
          studentRa: "",
          classCode: "",
          title: args.title,
          body: args.body,
          kind: "seed",
          status: "approved",
          approvedAt: new Date(),
        })
        .returning();
      if (!inserted) throw new Error("publishSeedTopic: insert returned no rows");
      return { id: inserted.id };
    },
  }),

  publishProvocation: defineAction({
    description:
      "Publishes a provocation by the Esfinge inside a forum topic (professor only): her mediation never answers — it asks new questions, to whoever opened the topic and to anyone who wants to join. Born approved, authored by 'A Esfinge'.",
    request: z.object({
      topicId: z.number().int().positive(),
      body: z.string().trim().min(3).max(1500),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireProfessor(ctx);
      const db = ctx.db;
      const [topic] = await db
        .select()
        .from(schema.forumTopics)
        .where(eq(schema.forumTopics.id, args.topicId))
        .limit(1);
      if (!topic) throw new Error("Tópico não encontrado.");
      if (topic.status === "dismissed") throw new Error("Este tópico foi descartado.");
      const [inserted] = await db
        .insert(schema.forumReplies)
        .values({
          topicId: args.topicId,
          studentName: "A Esfinge",
          studentRa: "",
          classCode: "",
          body: args.body,
          kind: "sphinx",
          status: "approved",
          approvedAt: new Date(),
        })
        .returning();
      if (!inserted) throw new Error("publishProvocation: insert returned no rows");
      return { id: inserted.id };
    },
  }),

  getForumReport: defineAction({
    description:
      "The Fórum dos Viajantes report for the professor: per student (with RA for his class-list check), approved topics, approved replies, Golden Interventions, participation points and the cycle grade (points ÷ 3, capped at 10). Optional from/to ISO dates bound the cycle by approval date. Also returns the queue totals.",
    request: z.object({
      from: z.string().trim().max(40).optional(),
      to: z.string().trim().max(40).optional(),
    }),
    response: z.object({
      pendingTopics: z.number(),
      pendingReplies: z.number(),
      approvedTopics: z.number(),
      approvedReplies: z.number(),
      students: z.array(
        z.object({
          name: z.string(),
          ra: z.string(),
          classCode: z.string(),
          topics: z.number(),
          replies: z.number(),
          golds: z.number(),
          points: z.number(),
          nota: z.number(),
        }),
      ),
    }),
    async handler(ctx, args) {
      requireProfessor(ctx);
      const db = ctx.db;
      const parseBound = (value: string | undefined, label: string): Date | undefined => {
        if (!value) return undefined;
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) throw new Error(`Data inválida em ${label}: ${value}`);
        return d;
      };
      const from = parseBound(args.from, "from");
      const to = parseBound(args.to, "to");
      const range = from || to ? { from, to } : undefined;
      const entries = await forumParticipation(db, range);
      const allTopics = await db.select().from(schema.forumTopics);
      const allReplies = await db.select().from(schema.forumReplies);
      return {
        pendingTopics: allTopics.filter((t) => t.status === "pending").length,
        pendingReplies: allReplies.filter((r) => r.status === "pending").length,
        approvedTopics: allTopics.filter((t) => t.status === "approved").length,
        approvedReplies: allReplies.filter((r) => r.status === "approved").length,
        students: entries
          .map((e) => ({ ...e, nota: Math.min(10, Math.round((e.points / 3) * 10) / 10) }))
          .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name)),
      };
    },
  }),
};
