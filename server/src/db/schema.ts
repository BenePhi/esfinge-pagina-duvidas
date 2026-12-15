// Drizzle schema (Postgres) da Esfinge — conversão fiel do schema SQLite
// original do artefato Muse: mesmas tabelas, mesmas colunas, mesmos
// enums e defaults; só o dialeto mudou (serial no lugar de autoincrement,
// timestamp com defaultNow() no lugar de timestamp_ms), como a arena fez.
//
// Uma linha de `questions` é cada pergunta que um aluno deixa: nasce
// `pending` (invisível à turma), só vira pública quando o professor
// publica a resposta (`answered`); o que nunca deve aparecer é
// `dismissed`. Nada é semeado: o mural começa vazio.

import { boolean, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const questions = pgTable("questions", {
  id: serial("id").primaryKey(),
  studentName: text("student_name").notNull(),
  // RA (registro acadêmico): só identificação. Fica guardado para o
  // professor conferir com a lista oficial da turma na fila de moderação
  // — NUNCA é devolvido pela ação pública do mural.
  studentRa: text("student_ra").notNull().default(""),
  // Porta do Convidado (15/12/2026): quem escreveu — aluno da turma
  // (nome + RA) ou visitante (nome + função, sem RA). As linhas antigas
  // nascem "student" pelo default; visitante guarda a função em
  // `guestRole` (Professor(a), Coordenação ou Convidado(a)).
  authorKind: text("author_kind", { enum: ["student", "guest"] })
    .notNull()
    .default("student"),
  guestRole: text("guest_role").notNull().default(""),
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
  // Porta do Convidado: visitante também sugere (nome + função, sem RA).
  authorKind: text("author_kind", { enum: ["student", "guest"] })
    .notNull()
    .default("student"),
  guestRole: text("guest_role").notNull().default(""),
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

// Fórum dos Viajantes (Página 9): a sala onde os próprios alunos abrem os
// temas e discutem entre si — diferente do Mural, onde quem responde é a
// Esfinge. Um tópico nasce `pending` (fila da moderação, invisível) e só
// aparece quando o professor aprova; idem para cada resposta. `kind`:
//  - tópico "student": aberto por um aluno (nome + RA, como nas perguntas);
//  - tópico "seed": a pergunta-semente lançada pela Esfinge (autora
//    "A Esfinge"), já nasce aprovada — é o professor quem a publica pela
//    ação própria, depois de aprovar o texto nos bastidores.
// O fórum começa VAZIO por desenho: nenhuma linha é semeada aqui.
export const forumTopics = pgTable("forum_topics", {
  id: serial("id").primaryKey(),
  studentName: text("student_name").notNull(),
  // RA: só identificação, para a conferência do professor na moderação —
  // NUNCA devolvido pelas ações públicas do fórum (nem no ranking).
  studentRa: text("student_ra").notNull().default(""),
  // Porta do Convidado: tópico de visitante (nome + função, sem RA)
  // passa pela mesma moderação, sai com o selo VISITANTE e NÃO pontua.
  authorKind: text("author_kind", { enum: ["student", "guest"] })
    .notNull()
    .default("student"),
  guestRole: text("guest_role").notNull().default(""),
  classCode: text("class_code").notNull().default(""),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  kind: text("kind", { enum: ["student", "seed"] }).notNull().default("student"),
  status: text("status", { enum: ["pending", "approved", "dismissed"] })
    .notNull()
    .default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
});

// Respostas do Fórum. `kind`:
//  - "student": resposta de um aluno (vale 5 pontos quando aprovada;
//    +10 se o professor a marcar como Intervenção de Ouro — `isGold`);
//  - "sphinx": a provocação da Esfinge — a mediação dela NÃO responde,
//    só lança novas perguntas; nasce aprovada pela ação própria.
// Uma resposta só aparece (e só pontua) se ela E o tópico estiverem
// aprovados: descartar o tópico apaga a discussão inteira da vista pública.
export const forumReplies = pgTable("forum_replies", {
  id: serial("id").primaryKey(),
  topicId: integer("topic_id")
    .notNull()
    .references(() => forumTopics.id),
  studentName: text("student_name").notNull(),
  studentRa: text("student_ra").notNull().default(""),
  // Porta do Convidado: resposta de visitante (nome + função, sem RA),
  // mesma moderação, selo VISITANTE ao publicar e zero pontos.
  authorKind: text("author_kind", { enum: ["student", "guest"] })
    .notNull()
    .default("student"),
  guestRole: text("guest_role").notNull().default(""),
  classCode: text("class_code").notNull().default(""),
  body: text("body").notNull(),
  kind: text("kind", { enum: ["student", "sphinx"] }).notNull().default("student"),
  isGold: boolean("is_gold").notNull().default(false),
  status: text("status", { enum: ["pending", "approved", "dismissed"] })
    .notNull()
    .default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
});
