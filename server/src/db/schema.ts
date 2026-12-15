// Drizzle schema (Postgres) da Esfinge — conversão fiel do schema SQLite
// original do artefato Muse: mesmas tabelas, mesmas colunas, mesmos
// enums e defaults; só o dialeto mudou (serial no lugar de autoincrement,
// timestamp com defaultNow() no lugar de timestamp_ms), como a arena fez.
//
// Uma linha de `questions` é cada pergunta que um aluno deixa: nasce
// `pending` (invisível à turma), só vira pública quando o professor
// publica a resposta (`answered`); o que nunca deve aparecer é
// `dismissed`. Nada é semeado: o mural começa vazio.

import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const questions = pgTable("questions", {
  id: serial("id").primaryKey(),
  studentName: text("student_name").notNull(),
  // RA (registro acadêmico): só identificação. Fica guardado para o
  // professor conferir com a lista oficial da turma na fila de moderação
  // — NUNCA é devolvido pela ação pública do mural.
  studentRa: text("student_ra").notNull().default(""),
  classCode: text("class_code").notNull().default(""),
  topic: text("topic").notNull().default(""),
  body: text("body").notNull(),
  answer: text("answer"),
  status: text("status", { enum: ["pending", "answered", "dismissed"] })
    .notNull()
    .default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  answeredAt: timestamp("answered_at", { withTimezone: true }),
});

// Sugestões e críticas dos alunos: canal PRIVADO. Nunca aparecem no mural
// nem em área visível aos alunos — ficam numa fila que só o professor lê
// (na Moderação), até ele arquivar. Nome e RA acompanham para ele saber
// quem falou; o e-mail serve à devolutiva dele. Nada disso é publicado.
export const suggestions = pgTable("suggestions", {
  id: serial("id").primaryKey(),
  studentName: text("student_name").notNull(),
  studentRa: text("student_ra").notNull().default(""),
  studentEmail: text("student_email").notNull().default(""),
  body: text("body").notNull(),
  status: text("status", { enum: ["pending", "archived"] })
    .notNull()
    .default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Biblioteca da Esfinge: apenas LINKS para o Google Classroom — os
// arquivos moram lá e toda alteração acontece lá. Esta tabela guarda só
// título, frase-guia da Esfinge, categoria e URL. Nada é semeado: a
// biblioteca começa vazia e o professor cadastra cada link pela Moderação.
export const materials = pgTable("materials", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  category: text("category", { enum: ["cronograma", "consulta", "download"] })
    .notNull()
    .default("consulta"),
  url: text("url").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
