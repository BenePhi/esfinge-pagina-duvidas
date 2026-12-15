/**
 * Carga dos dados do artefato Muse no banco novo (Neon) — Etapa 5 do
 * plano de migração. NÃO roda sozinho no deploy: é um passo explícito,
 * executado pela Iris com o Prof. Bene presente, na virada.
 *
 * A ENTRADA é um arquivo JSON exportado do artefato Muse PELAS AÇÕES
 * dele (nunca por leitura direta do app.db):
 *
 *   {
 *     "questions":  [ { "studentName": "...", "studentRa": "...",
 *                       "classCode": "...", "topic": "...", "body": "...",
 *                       "answer": "..." | null,
 *                       "status": "pending" | "answered" | "dismissed",
 *                       "createdAt": "<ISO>", "answeredAt": "<ISO>" | null } ],
 *     "materials":  [ { "title": "...", "description": "...",
 *                       "category": "cronograma" | "consulta" | "download",
 *                       "url": "https://...", "createdAt": "<ISO>" } ],
 *     "suggestions":[ { "studentName": "...", "studentRa": "...",
 *                       "studentEmail": "...", "body": "...",
 *                       "status": "pending" | "archived",
 *                       "createdAt": "<ISO>" } ]
 *   }
 *
 * Como montar a exportação (no artefato Muse, pelo canal da Iris):
 *   - perguntas respondidas: ação `listAnswered` (shape público — sem RA;
 *     para a carga fiel com RA, usar a fila/relatório da Moderação);
 *   - materiais: ação `listMaterials`;
 *   - sugestões: conferir a fila privada (`listSuggestions`) e o registro
 *     das arquivadas com o professor.
 *
 * Uso:
 *   DATABASE_URL=... npx tsx scripts/seed-from-export.ts export.json
 *   (ou `npm run seed:from-export -- export.json` na pasta server)
 *
 * Segurança: por padrão o script RECUSA rodar se qualquer tabela já tiver
 * linhas (para nunca duplicar a carga). Use --force só com a certeza de
 * que quer acrescentar aos dados existentes.
 */
import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { getDb } from "../src/db/index.js";
import { materials, questions, suggestions } from "../src/db/schema.js";
import { runMigrations } from "../src/migrate.js";

interface ExportFile {
  questions?: Array<{
    studentName: string;
    studentRa?: string;
    classCode?: string;
    topic?: string;
    body: string;
    answer?: string | null;
    status: "pending" | "answered" | "dismissed";
    createdAt: string;
    answeredAt?: string | null;
  }>;
  materials?: Array<{
    title: string;
    description?: string;
    category: "cronograma" | "consulta" | "download";
    url: string;
    createdAt: string;
  }>;
  suggestions?: Array<{
    studentName: string;
    studentRa?: string;
    studentEmail?: string;
    body: string;
    status: "pending" | "archived";
    createdAt: string;
  }>;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  const force = args.includes("--force");
  if (!file) {
    console.error("Uso: tsx scripts/seed-from-export.ts <export.json> [--force]");
    process.exit(2);
  }

  const data = JSON.parse(await readFile(file, "utf8")) as ExportFile;
  await runMigrations();
  const db = getDb();

  const counts = async () => {
    const [q] = await db.select({ n: sql<number>`count(*)::int` }).from(questions);
    const [m] = await db.select({ n: sql<number>`count(*)::int` }).from(materials);
    const [s] = await db.select({ n: sql<number>`count(*)::int` }).from(suggestions);
    return { q: q?.n ?? 0, m: m?.n ?? 0, s: s?.n ?? 0 };
  };

  const before = await counts();
  if (!force && (before.q > 0 || before.m > 0 || before.s > 0)) {
    console.error(
      `Carga recusada: o banco já tem dados (perguntas=${before.q}, materiais=${before.m}, sugestões=${before.s}). Use --force só se for intencional.`,
    );
    process.exit(1);
  }

  for (const q of data.questions ?? []) {
    await db.insert(questions).values({
      studentName: q.studentName,
      studentRa: q.studentRa ?? "",
      classCode: q.classCode ?? "",
      topic: q.topic ?? "",
      body: q.body,
      answer: q.answer ?? null,
      status: q.status,
      createdAt: new Date(q.createdAt),
      answeredAt: q.answeredAt ? new Date(q.answeredAt) : null,
    });
  }
  for (const m of data.materials ?? []) {
    await db.insert(materials).values({
      title: m.title,
      description: m.description ?? "",
      category: m.category,
      url: m.url,
      createdAt: new Date(m.createdAt),
    });
  }
  for (const s of data.suggestions ?? []) {
    await db.insert(suggestions).values({
      studentName: s.studentName,
      studentRa: s.studentRa ?? "",
      studentEmail: s.studentEmail ?? "",
      body: s.body,
      status: s.status,
      createdAt: new Date(s.createdAt),
    });
  }

  const after = await counts();
  console.log(
    `Carga ok: perguntas ${before.q}→${after.q}, materiais ${before.m}→${after.m}, sugestões ${before.s}→${after.s}. Confira os mesmos totais no artefato Muse (esperado na virada: 3 / 1 / 2).`,
  );
  process.exit(0);
}

main().catch((e) => {
  console.error("Carga falhou:", e);
  process.exit(1);
});
