/**
 * Roteiro de testes da Esfinge hospedada — roda o app DE VERDADE
 * (Express + ações + migrações Drizzle) contra um Postgres REAL de
 * bancada (binários do pacote embedded-postgres, devDependency só de
 * teste; cluster descartável em /tmp). O alvo de produção é o Neon
 * (Postgres real) via DATABASE_URL — mesmo motor, mesma fiação; muda
 * só o endereço.
 *
 * Uso: npm test (na raiz ou em server/). Sai com código 1 se algo falhar.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

process.env.MASTER_EMAIL = "Mestre@Teste.phi";
process.env.MASTER_PASSWORD = "senha-forte-de-teste";
process.env.ADMIN_API_KEY = "chave-admin-de-teste";
process.env.SESSION_SECRET = "segredo-de-sessao-de-teste";

// ------------------------------------------------------------ bancada
// Postgres real, binários do pacote @embedded-postgres/linux-x64 (trazido
// pela devDependency embedded-postgres, usada aqui só como fornecedora
// dos binários). O cluster roda como o usuário `postgres` do sistema:
// tentativas anteriores com pg-mem (sem getTypeParser) e com o modo
// createPostgresUser da lib (pwfile ilegível para o initdb) falharam —
// registrado no RELATORIO-PORTACAO.md.
const binDir = [
  process.env.ESFINGE_PG_BIN_DIR,
  fileURLToPath(new URL("../node_modules/@embedded-postgres/linux-x64/native/bin", import.meta.url)),
  fileURLToPath(new URL("../../node_modules/@embedded-postgres/linux-x64/native/bin", import.meta.url)),
].find((d): d is string => !!d && existsSync(join(d, "initdb")));
if (!binDir) throw new Error("Binários do Postgres de bancada não encontrados (pacote @embedded-postgres/linux-x64).");
if (!execSync("id postgres || true").toString().includes("postgres")) {
  execSync("useradd -m postgres || true");
}
const benchDir = mkdtempSync(join(tmpdir(), "esfinge-pg-"));
execSync(`chown postgres:postgres ${benchDir}`);
const asPg = (cmd: string) => execSync(`su postgres -c '${cmd}'`, { stdio: "pipe" });
const benchPort = 55000 + Math.floor(Math.random() * 4000);
asPg(`${binDir}/initdb -D ${benchDir} -U postgres --auth=trust --lc-messages=C`);
asPg(`${binDir}/pg_ctl -D ${benchDir} -o "-p ${benchPort} -k ${tmpdir()}" -l ${benchDir}.log -w start`);
{
  // O pacote de binários não traz createdb/psql — o banco nasce por SQL.
  const { Client } = await import("pg");
  const admin = new Client({ host: "127.0.0.1", port: benchPort, user: "postgres", database: "postgres" });
  await admin.connect();
  await admin.query("CREATE DATABASE esfinge_test");
  await admin.end();
}
process.env.DATABASE_URL = `postgresql://postgres@127.0.0.1:${benchPort}/esfinge_test`;
console.log(`✓ bancada Postgres no ar (127.0.0.1:${benchPort}/esfinge_test)`);

const { runMigrations } = await import("../src/migrate.js");
const { createApp } = await import("../src/server.js");

await runMigrations();
console.log("✓ migrações aplicadas na bancada (questions, materials, suggestions, forum_topics, forum_replies)");

const server = createApp().listen(0);
const port = (server.address() as { port: number }).port;
const base = `http://127.0.0.1:${port}`;

// ------------------------------------------------------------ cliente HTTP
let cookie = "";
async function call(
  action: string,
  args: unknown,
  opts: { adminKey?: string; useCookie?: boolean } = {},
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.adminKey) headers["x-admin-key"] = opts.adminKey;
  if (opts.useCookie && cookie) headers["cookie"] = cookie;
  const res = await fetch(`${base}/api/actions`, {
    method: "POST",
    headers,
    body: JSON.stringify({ action, args }),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

let passed = 0;
function ok(name: string) {
  passed += 1;
  console.log(`✓ ${name}`);
}

// ------------------------------------------------- (a) páginas e o rito
{
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<div id="root">/);
  const jsPath = /\/assets\/index-[^"]+\.js/.exec(html)?.[0];
  assert.ok(jsPath, "bundle JS referenciado no HTML");
  const js = await (await fetch(`${base}${jsPath}`)).text();
  for (const marker of [
    "Quem és",
    "Sala dos Mestres",
    "Mural de Dúvidas",
    "Perguntar à Esfinge",
    "SKEPSIS",
    "Biblioteca da Esfinge",
    "Quem é o Prof. Bene",
    "Fala, viajante",
    "Fórum dos Viajantes",
    "A cada resposta, brotam novas perguntas",
    "Ranking da jornada",
    "Sou aluno",
    "Sou visitante",
    "porta do visitante",
    "participa da conversa, sem pontuar",
    "VISITANTE",
    "Os sonhos são a estrada real para o inconsciente",
    "Missão do teu guardião",
    "Continuar",
  ]) {
    assert.ok(js.includes(marker), `bundle contém: ${marker}`);
  }
  assert.ok(!js.includes("toque em qualquer lugar para continuar"), "encontro sem dispensa por toque no fundo");
  ok("(a) página servida com as 9 páginas do aluno, falas/missões dos mestres e o encontro que só sai no Continuar");
}

// -------------------------------------- (b) pergunta cai pendente, some do mural
const pergunta = await call("submitQuestion", {
  studentName: "Aluna Teste da Silva",
  studentRa: "RA-TESTE-123",
  classCode: "psi-2027",
  topic: "Inconsciente",
  body: "Esfinge, o que é o inconsciente para Freud?",
});
assert.equal(pergunta.status, 200);
const questionId = pergunta.data.id as number;
assert.ok(questionId > 0);
{
  const mural = await call("listAnswered", {});
  assert.equal(mural.status, 200);
  assert.equal(mural.data.questions.length, 0, "mural vazio enquanto pendente");
  ok("(b) pergunta enviada cai PENDENTE e NÃO aparece no mural");
}

// ------------------------------- (c) sem Mestre: moderação recusada, sem rastro
{
  const access = await call("checkModerationAccess", {});
  assert.deepEqual(access.data, { isOwner: false });
  const protegidas: Array<[string, unknown]> = [
    ["listPending", {}],
    ["publishAnswer", { id: questionId, answer: "x" }],
    ["dismissQuestion", { id: questionId }],
    ["listSuggestions", {}],
    ["archiveSuggestion", { id: 1 }],
    ["addMaterial", { title: "x", url: "https://exemplo.com" }],
    ["updateMaterial", { id: 1, title: "x", category: "consulta", url: "https://exemplo.com" }],
    ["deleteMaterial", { id: 1 }],
    ["getReport", {}],
  ];
  for (const [action, args] of protegidas) {
    const r = await call(action, args);
    assert.equal(r.status, 403, `${action} sem credencial → 403 (veio ${r.status})`);
  }
  const errada = await call("listPending", {}, { adminKey: "chave-errada" });
  assert.equal(errada.status, 403);
  ok("(c) sem login do Mestre: checkModerationAccess=false e as 9 ações protegidas recusam (403), inclusive com chave errada");
}

// ------------------------------------------ (d) Porta do Mestre: o ciclo todo
{
  const bad = await fetch(`${base}/api/auth/enter-master`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "Mestre@Teste.phi", password: "senha-errada" }),
  });
  assert.equal(bad.status, 401, "senha errada → 401");

  const login = await fetch(`${base}/api/auth/enter-master`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "mestre@teste.phi", password: "senha-forte-de-teste" }),
  });
  assert.equal(login.status, 200, "e-mail em outra caixa + senha certa → 200");
  const setCookie = login.headers.get("set-cookie") ?? "";
  assert.match(setCookie, /esfinge_master_session=/);
  assert.match(setCookie, /HttpOnly/);
  cookie = setCookie.split(";")[0]!;

  const access = await call("checkModerationAccess", {}, { useCookie: true });
  assert.deepEqual(access.data, { isOwner: true });

  const fila = await call("listPending", {}, { useCookie: true });
  assert.equal(fila.data.questions.length, 1);
  assert.equal(fila.data.questions[0].studentRa, "RA-TESTE-123", "RA visível só na fila");
  assert.equal(fila.data.questions[0].classCode, "PSI-2027", "código da turma normalizado");

  const pub = await call("publishAnswer", { id: questionId, answer: "Resposta da Esfinge, aprovada pelo Mestre." }, { useCookie: true });
  assert.equal(pub.status, 200);

  const mural = await call("listAnswered", {});
  assert.equal(mural.data.questions.length, 1);
  assert.equal(mural.data.questions[0].studentName, "Aluna Teste da Silva");
  assert.ok(!JSON.stringify(mural.data).includes("RA-TESTE-123"), "RA fora do shape público");
  assert.ok(!("studentRa" in mural.data.questions[0]), "sem campo studentRa no mural");
  ok("(d1) Porta do Mestre abre (401 na errada, cookie HttpOnly na certa); publicar → mural público SEM o RA");

  // Descartar
  const q2 = await call("submitQuestion", { studentName: "Aluno Descartado", studentRa: "RA-9", body: "Pergunta duplicada, pode descartar." });
  const dis = await call("dismissQuestion", { id: q2.data.id }, { useCookie: true });
  assert.equal(dis.status, 200);
  const fila2 = await call("listPending", {}, { useCookie: true });
  assert.equal(fila2.data.questions.length, 0);
  const mural2 = await call("listAnswered", {});
  assert.equal(mural2.data.questions.length, 1, "descartada não entra no mural");
  ok("(d2) descartar tira da fila e nunca publica");

  // Sugestões privadas
  const sug = await call("submitSuggestion", {
    studentName: "Viajante Crítico",
    studentRa: "RA-77",
    studentEmail: "viajante@exemplo.com",
    body: "A página podia ter um atalho para a Biblioteca.",
  });
  assert.equal(sug.status, 200);
  const lista = await call("listSuggestions", {}, { useCookie: true });
  assert.equal(lista.data.suggestions.length, 1);
  assert.equal(lista.data.suggestions[0].studentEmail, "viajante@exemplo.com");
  const arc = await call("archiveSuggestion", { id: sug.data.id }, { useCookie: true });
  assert.equal(arc.status, 200);
  const lista2 = await call("listSuggestions", {}, { useCookie: true });
  assert.equal(lista2.data.suggestions.length, 0);
  ok("(d3) sugestão privada chega só à fila do Mestre (com e-mail) e arquiva");

  // Biblioteca: adicionar / editar / remover
  const mat = await call("addMaterial", {
    title: "Cronograma 2027/1",
    description: "O mapa da jornada, semana a semana.",
    category: "cronograma",
    url: "https://classroom.google.com/exemplo",
  }, { useCookie: true });
  assert.equal(mat.status, 200);
  const biblio = await call("listMaterials", {});
  assert.equal(biblio.data.materials.length, 1);
  assert.equal(biblio.data.materials[0].title, "Cronograma 2027/1");
  const upd = await call("updateMaterial", {
    id: mat.data.id, title: "Cronograma 2027/1 (atualizado)", description: "Versão revista.", category: "cronograma", url: "https://classroom.google.com/exemplo2",
  }, { useCookie: true });
  assert.equal(upd.status, 200);
  const biblio2 = await call("listMaterials", {});
  assert.equal(biblio2.data.materials[0].title, "Cronograma 2027/1 (atualizado)");
  const del = await call("deleteMaterial", { id: mat.data.id }, { useCookie: true });
  assert.equal(del.status, 200);
  const biblio3 = await call("listMaterials", {});
  assert.equal(biblio3.data.materials.length, 0);
  ok("(d4) Biblioteca: adicionar, editar e remover link pela Moderação; leitura pública ok");

  // Relatório
  const rep = await call("getReport", {}, { useCookie: true });
  assert.equal(rep.data.pendingCount, 0);
  assert.equal(rep.data.answeredCount, 1);
  assert.equal(rep.data.dismissedCount, 1);
  ok("(d5) relatório coerente: 0 pendentes, 1 respondida, 1 descartada");

  // Sair
  const out = await fetch(`${base}/api/auth/exit-master`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: "{}" });
  assert.equal(out.status, 200);
  cookie = (out.headers.get("set-cookie") ?? "").split(";")[0]!;
  const access2 = await call("checkModerationAccess", {}, { useCookie: true });
  assert.deepEqual(access2.data, { isOwner: false });
  ok("(d6) sair da área do Mestre encerra o acesso");
}

// ------------------------------------------ (e) canal da Iris: ADMIN_API_KEY
{
  const fila = await call("listPending", {}, { adminKey: "chave-admin-de-teste" });
  assert.equal(fila.status, 200, "Iris lê a fila com a chave");
  const q3 = await call("submitQuestion", { studentName: "Aluna da Iris", studentRa: "RA-IRIS-1", body: "Dúvida para a Iris publicar." });
  const pub = await call("publishAnswer", { id: q3.data.id, answer: "Publicada pela Iris, a pedido do Mestre." }, { adminKey: "chave-admin-de-teste" });
  assert.equal(pub.status, 200);
  const rep = await call("getReport", {}, { adminKey: "chave-admin-de-teste" });
  assert.equal(rep.data.answeredCount, 2);
  const sem = await call("getReport", {});
  assert.equal(sem.status, 403, "sem a chave, o canal da Iris também recusa");
  ok("(e) ADMIN_API_KEY opera a moderação pelo canal da Iris; sem ela, recusa");
}

// ------------------------------------- (f1) Fórum dos Viajantes: nasce vazio
{
  const topics = await call("listForumTopics", {});
  assert.deepEqual(topics.data, { topics: [] }, "fórum começa vazio, como desenhado");
  const ranking = await call("getForumRanking", {});
  assert.deepEqual(ranking.data, { ranking: [] });
  const report = await call("getForumReport", {}, { adminKey: "chave-admin-de-teste" });
  assert.equal(report.status, 200);
  assert.equal(report.data.students.length, 0);
  assert.equal(report.data.pendingTopics, 0);
  const semCred = await call("listForumPending", {});
  assert.equal(semCred.status, 403, "fila do fórum sem credencial recusa");
  const semCred2 = await call("getForumReport", {});
  assert.equal(semCred2.status, 403, "relatório do fórum sem credencial recusa");
  ok("(f1) Fórum nasce vazio; ranking vazio; ações de moderação do fórum recusam sem credencial");
}

// --------------------------- (f2) Fórum: tópico → moderação → pontos e ranking
let forumTopicId = 0;
let forumReplyId = 0;
{
  const sub = await call("submitForumTopic", {
    studentName: "Viajante Teste Um",
    studentRa: "RA-FORUM-1",
    classCode: "psi-2027",
    title: "O inconsciente pode ser conhecido?",
    body: "Se o inconsciente é o que não sabemos de nós, como a psicanálise diz conhecê-lo?",
  });
  assert.equal(sub.status, 200);
  forumTopicId = sub.data.id;

  const hidden = await call("listForumTopics", {});
  assert.equal(hidden.data.topics.length, 0, "tópico pendente não aparece no fórum");

  const queue = await call("listForumPending", {}, { adminKey: "chave-admin-de-teste" });
  assert.equal(queue.data.topics.length, 1);
  assert.equal(queue.data.topics[0].studentRa, "RA-FORUM-1", "RA só na fila do professor");
  assert.equal(queue.data.topics[0].classCode, "PSI-2027", "código da turma normalizado");

  const earlyReply = await call("submitForumReply", {
    topicId: forumTopicId,
    studentName: "Viajante Teste Dois",
    studentRa: "RA-FORUM-2",
    body: "Resposta cedo demais.",
  });
  assert.equal(earlyReply.status, 400, "não se responde a tópico ainda não publicado");

  const approve = await call("approveForumTopic", { id: forumTopicId }, { adminKey: "chave-admin-de-teste" });
  assert.equal(approve.status, 200);

  const rep = await call("submitForumReply", {
    topicId: forumTopicId,
    studentName: "Viajante Teste Dois",
    studentRa: "RA-FORUM-2",
    body: "Pelos sonhos e pelos atos falhos — é o que Freud chamaria de formações do inconsciente.",
  });
  assert.equal(rep.status, 200);
  forumReplyId = rep.data.id;

  const stillHidden = await call("listForumTopics", {});
  assert.equal(stillHidden.data.topics.length, 1);
  assert.equal(stillHidden.data.topics[0].replies.length, 0, "resposta pendente não aparece");

  const approveRep = await call("approveForumReply", { id: forumReplyId }, { adminKey: "chave-admin-de-teste" });
  assert.equal(approveRep.status, 200);
  const gold = await call("setReplyGold", { id: forumReplyId, gold: true }, { adminKey: "chave-admin-de-teste" });
  assert.equal(gold.status, 200);

  const visible = await call("listForumTopics", {});
  assert.equal(visible.data.topics.length, 1);
  assert.equal(visible.data.topics[0].replies.length, 1);
  assert.equal(visible.data.topics[0].replies[0].isGold, true);
  assert.ok(!JSON.stringify(visible.data).includes("RA-FORUM"), "payload público do fórum NÃO contém nenhum RA");

  const ranking = await call("getForumRanking", {});
  assert.equal(ranking.data.ranking.length, 2);
  assert.equal(ranking.data.ranking[0].name, "Viajante Teste Dois");
  assert.equal(ranking.data.ranking[0].points, 15, "resposta 5 + ouro 10 = 15");
  assert.equal(ranking.data.ranking[1].points, 10, "tópico aprovado = 10");
  assert.ok(!JSON.stringify(ranking.data).includes("RA-FORUM"), "ranking NÃO contém RA");

  const report = await call("getForumReport", {}, { adminKey: "chave-admin-de-teste" });
  const dois = report.data.students.find((s: any) => s.name === "Viajante Teste Dois");
  assert.equal(dois.points, 15);
  assert.equal(dois.nota, 5, "nota do ciclo = 15 ÷ 3 = 5,0");
  const um = report.data.students.find((s: any) => s.name === "Viajante Teste Um");
  assert.equal(um.nota, 3.3, "nota do ciclo = 10 ÷ 3 ≈ 3,3");
  ok("(f2) Fórum: tópico e resposta passam pela moderação, ouro vale +10, ranking e relatório batem — sem RA no público");
}

// --------------------- (f3) Fórum: semente e provocação da Esfinge; descarte
{
  const seed = await call("publishSeedTopic", {
    title: "Para que serve a Filosofia?",
    body: "Viajante, antes de todas as cartas: se a Filosofia não serve para nada, por que ela te incomoda?",
  }, { adminKey: "chave-admin-de-teste" });
  assert.equal(seed.status, 200);
  const prov = await call("publishProvocation", {
    topicId: forumTopicId,
    body: "E se o sonho de hoje fosse justamente sobre isso, viajante?",
  }, { adminKey: "chave-admin-de-teste" });
  assert.equal(prov.status, 200);

  const visible = await call("listForumTopics", {});
  const seedTopic = visible.data.topics.find((t: any) => t.id === seed.data.id);
  assert.equal(seedTopic.kind, "seed");
  assert.equal(seedTopic.studentName, "A Esfinge");
  const main = visible.data.topics.find((t: any) => t.id === forumTopicId);
  assert.equal(main.replies.length, 2);
  assert.equal(main.replies[1].kind, "sphinx");

  const ranking = await call("getForumRanking", {});
  assert.ok(!ranking.data.ranking.some((r: any) => r.name === "A Esfinge"), "a Esfinge não pontua no ranking");

  const dropSeed = await call("dismissForumTopic", { id: seed.data.id }, { adminKey: "chave-admin-de-teste" });
  assert.equal(dropSeed.status, 200);
  const dropMain = await call("dismissForumTopic", { id: forumTopicId }, { adminKey: "chave-admin-de-teste" });
  assert.equal(dropMain.status, 200, "descartar também retira tópico já publicado");
  const empty = await call("listForumTopics", {});
  assert.deepEqual(empty.data, { topics: [] }, "descartar o tópico some com a discussão inteira");
  const ranking2 = await call("getForumRanking", {});
  assert.deepEqual(ranking2.data, { ranking: [] }, "sem tópicos aprovados, ninguém pontua");
  ok("(f3) Fórum: semente e provocação da Esfinge publicam sem pontuar; descarte limpa a vista e o ranking");
}

// --------------------- (f4) Fórum: a barra pessoal do ciclo (getMyForumCycle)
{
  const ghost = await call("getMyForumCycle", { studentName: "Ninguém Ainda", studentRa: "RA-INEXISTENTE" });
  assert.equal(ghost.status, 200, "nome+RA sem itens não é erro");
  assert.equal(ghost.data.points, 0);
  assert.equal(ghost.data.target, 30);
  assert.equal(ghost.data.note, 0);
  assert.equal(ghost.data.cycle, 1, "a bancada roda antes da NP1 de 2027: ciclo 1");
  assert.equal(ghost.data.closed, false);
  assert.ok(!JSON.stringify(ghost.data).includes("RA-INEXISTENTE"), "a barra pessoal NÃO devolve o RA");

  const sub = await call("submitForumTopic", {
    studentName: "Viajante Do Ciclo",
    studentRa: "RA-CICLO-1",
    title: "O mito ainda mora em nós?",
    body: "Tópico para conferir a barra pessoal do ciclo.",
  });
  assert.equal(sub.status, 200);
  const before = await call("getMyForumCycle", { studentName: "Viajante Do Ciclo", studentRa: "RA-CICLO-1" });
  assert.equal(before.data.points, 0, "tópico pendente ainda não pontua na barra");

  const approve = await call("approveForumTopic", { id: sub.data.id }, { adminKey: "chave-admin-de-teste" });
  assert.equal(approve.status, 200);
  const mine = await call("getMyForumCycle", { studentName: "viajante do ciclo", studentRa: "RA-CICLO-1" });
  assert.equal(mine.data.points, 10, "tópico aprovado = 10 pontos no ciclo (nome casa sem distinção de caixa)");
  assert.equal(mine.data.note, 3.3, "nota parcial = 10 ÷ 3 ≈ 3,3");
  const wrongRa = await call("getMyForumCycle", { studentName: "Viajante Do Ciclo", studentRa: "RA-ERRADO" });
  assert.equal(wrongRa.data.points, 0, "RA diferente não enxerga os pontos de outro viajante");

  const drop = await call("dismissForumTopic", { id: sub.data.id }, { adminKey: "chave-admin-de-teste" });
  assert.equal(drop.status, 200);
  const after = await call("getMyForumCycle", { studentName: "Viajante Do Ciclo", studentRa: "RA-CICLO-1" });
  assert.equal(after.data.points, 0, "descartar o tópico zera a barra — bancada termina limpa");
  ok("(f4) Barra pessoal do ciclo: 0 para quem não tem itens, conta só aprovados do próprio aluno, sem devolver RA");
}

// --------------------- (g) Porta do Convidado: vê tudo, participa sem pontuar
{
  // As regras da porta: visitante sem função não entra; aluno sem RA, também não.
  const semFuncao = await call("submitQuestion", {
    studentName: "Visitante Sem Função",
    authorKind: "guest",
    body: "Pergunta de quem não disse a função.",
  });
  assert.equal(semFuncao.status, 400, "visitante sem função declarada é recusado");
  const alunoSemRa = await call("submitQuestion", {
    studentName: "Aluno Sem RA",
    body: "Pergunta de aluno sem RA.",
  });
  assert.equal(alunoSemRa.status, 400, "aluno sem RA continua recusado — a porta do aluno não mudou");

  // Pergunta de visitante (Coordenação): fila com o selo, mural com o selo.
  const gq = await call("submitQuestion", {
    studentName: "Coordenadora Visitante",
    authorKind: "guest",
    guestRole: "Coordenação",
    topic: "A página",
    body: "Como a página recebe quem vem conhecer o curso?",
  });
  assert.equal(gq.status, 200, "visitante pergunta sem RA");
  const filaG = await call("listPending", {}, { adminKey: "chave-admin-de-teste" });
  const naFila = filaG.data.questions.find((q: any) => q.id === gq.data.id);
  assert.ok(naFila, "pergunta do visitante está na fila");
  assert.equal(naFila.authorKind, "guest");
  assert.equal(naFila.guestRole, "Coordenação", "a fila mostra a função — o selo CONVIDADO");
  assert.equal(naFila.studentRa, "", "visitante não tem RA guardado");
  const pubG = await call("publishAnswer", { id: gq.data.id, answer: "Resposta publicada para a visita da coordenação." }, { adminKey: "chave-admin-de-teste" });
  assert.equal(pubG.status, 200);
  const muralG = await call("listAnswered", {});
  const noMural = muralG.data.questions.find((q: any) => q.id === gq.data.id);
  assert.equal(noMural.authorKind, "guest");
  assert.equal(noMural.guestRole, "Coordenação", "o mural público carrega o selo Visitante + função");
  ok("(g1) Porta do Convidado: pergunta sem RA cai na fila com CONVIDADO e publica no mural com o selo Visitante");

  // Sugestão privada de visitante: fila com o selo.
  const gs = await call("submitSuggestion", {
    studentName: "Professor Visitante",
    authorKind: "guest",
    guestRole: "Professor(a)",
    studentEmail: "prof.visitante@exemplo.com",
    body: "Sugestão de um colega que veio conhecer a página.",
  });
  assert.equal(gs.status, 200);
  const listaG = await call("listSuggestions", {}, { adminKey: "chave-admin-de-teste" });
  const sugG = listaG.data.suggestions.find((s: any) => s.id === gs.data.id);
  assert.equal(sugG.authorKind, "guest");
  assert.equal(sugG.guestRole, "Professor(a)");
  assert.equal(sugG.studentRa, "");
  const arcG = await call("archiveSuggestion", { id: gs.data.id }, { adminKey: "chave-admin-de-teste" });
  assert.equal(arcG.status, 200);
  ok("(g2) Sugestão de visitante chega à fila privada com o selo CONVIDADO e arquiva");

  // Fórum: tópico e resposta de visitante — mesma moderação, selo, ZERO pontos.
  const gt = await call("submitForumTopic", {
    studentName: "Professor Visitante",
    authorKind: "guest",
    guestRole: "Professor(a)",
    title: "Um olhar de fora sobre o senso comum",
    body: "Tópico aberto por um visitante para conversar com a turma.",
  });
  assert.equal(gt.status, 200);
  const filaF = await call("listForumPending", {}, { adminKey: "chave-admin-de-teste" });
  const topFila = filaF.data.topics.find((t: any) => t.id === gt.data.id);
  assert.equal(topFila.authorKind, "guest");
  assert.equal(topFila.guestRole, "Professor(a)", "a fila do fórum mostra o selo CONVIDADO do tópico");
  assert.equal(topFila.studentRa, "");
  const apTop = await call("approveForumTopic", { id: gt.data.id }, { adminKey: "chave-admin-de-teste" });
  assert.equal(apTop.status, 200);

  const gr = await call("submitForumReply", {
    topicId: gt.data.id,
    studentName: "Coordenadora Visitante",
    authorKind: "guest",
    guestRole: "Coordenação",
    body: "Resposta de visitante dentro do tópico do colega.",
  });
  assert.equal(gr.status, 200);
  const filaR = await call("listForumPending", {}, { adminKey: "chave-admin-de-teste" });
  const repFila = filaR.data.replies.find((r: any) => r.id === gr.data.id);
  assert.equal(repFila.authorKind, "guest");
  assert.equal(repFila.guestRole, "Coordenação");
  const apRep = await call("approveForumReply", { id: gr.data.id }, { adminKey: "chave-admin-de-teste" });
  assert.equal(apRep.status, 200);
  const goldGuest = await call("setReplyGold", { id: gr.data.id, gold: true }, { adminKey: "chave-admin-de-teste" });
  assert.equal(goldGuest.status, 400, "resposta de visitante NÃO recebe Intervenção de Ouro");

  const visivel = await call("listForumTopics", {});
  const topVis = visivel.data.topics.find((t: any) => t.id === gt.data.id);
  assert.equal(topVis.authorKind, "guest");
  assert.equal(topVis.guestRole, "Professor(a)", "tópico publicado carrega o selo VISITANTE + função");
  assert.equal(topVis.replies.length, 1);
  assert.equal(topVis.replies[0].authorKind, "guest");
  assert.equal(topVis.replies[0].guestRole, "Coordenação");

  const rankingG = await call("getForumRanking", {});
  assert.ok(!rankingG.data.ranking.some((r: any) => r.name.includes("Visitante")), "visitante NÃO entra no ranking");
  const reportG = await call("getForumReport", {}, { adminKey: "chave-admin-de-teste" });
  assert.ok(!reportG.data.students.some((s: any) => s.name.includes("Visitante")), "visitante NÃO entra no relatório de pontos");

  // E o aluno, no mesmo jardim, segue pontuando como sempre.
  const st = await call("submitForumTopic", {
    studentName: "Aluna Que Pontua",
    studentRa: "RA-PONTUA-1",
    title: "Tópico de aluna, para conferir os pontos",
    body: "A aluna abre o tópico; o visitante, não pontua — ela, sim.",
  });
  assert.equal(st.status, 200);
  const apSt = await call("approveForumTopic", { id: st.data.id }, { adminKey: "chave-admin-de-teste" });
  assert.equal(apSt.status, 200);
  const rankingSt = await call("getForumRanking", {});
  assert.equal(rankingSt.data.ranking.length, 1, "só a aluna está no ranking");
  assert.equal(rankingSt.data.ranking[0].name, "Aluna Que Pontua");
  assert.equal(rankingSt.data.ranking[0].points, 10);

  // Limpeza da bancada: derruba as duas discussões e confere o jardim vazio.
  await call("dismissForumTopic", { id: gt.data.id }, { adminKey: "chave-admin-de-teste" });
  await call("dismissForumTopic", { id: st.data.id }, { adminKey: "chave-admin-de-teste" });
  const vazio = await call("listForumTopics", {});
  assert.deepEqual(vazio.data, { topics: [] });
  const rankingVazio = await call("getForumRanking", {});
  assert.deepEqual(rankingVazio.data, { ranking: [] });
  ok("(g3) Fórum do visitante: mesma moderação, selo VISITANTE ao publicar, 0 pontos no ranking/relatório — e o aluno segue pontuando");
}

// ------------------------------------------------- trava anti-força-bruta
{
  for (let i = 0; i < 5; i++) {
    const r = await fetch(`${base}/api/auth/enter-master`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "Mestre@Teste.phi", password: `errada-${i}` }),
    });
    assert.equal(r.status, 401);
  }
  const blocked = await fetch(`${base}/api/auth/enter-master`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "Mestre@Teste.phi", password: "senha-forte-de-teste" }),
  });
  assert.equal(blocked.status, 429, "após 5 falhas, até a senha certa espera");
  ok("(extra) LoginThrottle da arena: 5 falhas → bloqueio temporário (429)");
}

server.close();
asPg(`${binDir}/pg_ctl -D ${benchDir} -w stop`);
console.log(`\nROTEIRO COMPLETO: ${passed} blocos aprovados.`);
process.exit(0);
