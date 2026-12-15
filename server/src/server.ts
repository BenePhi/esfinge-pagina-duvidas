/**
 * Esfinge — Página de Dúvidas da Psicologia (versão hospedada).
 *
 * Servidor Express + Postgres (Neon), espelhando a receita da arena:
 * um processo só serve o cliente (client/dist) e a API no mesmo domínio.
 *
 * Rotas:
 *  - GET  /health                 — health check do Render.
 *  - POST /api/actions            — despachante das ações da página
 *    ({ action, args }), com os schemas Zod de cada ação valendo nos
 *    dois sentidos (pedido e resposta), como o SDK do Muse fazia.
 *  - POST /api/auth/enter-master  — Porta do Mestre (e-mail + senha do
 *    ambiente) → cookie de sessão assinado. Ver auth.ts.
 *  - POST /api/auth/exit-master   — encerra a sessão do Mestre.
 *
 * Regras que este arquivo mantém (decididas com o professor):
 *  - moderação é área restrita DE VERDADE: sem sessão do Mestre e sem a
 *    chave da Iris, nenhuma ação protegida responde — sem exceções;
 *  - o RA do aluno nunca sai no shape público (isso mora nas ações);
 *  - segredos só por variáveis de ambiente. Nenhum segredo neste arquivo.
 */
import express, { type NextFunction, type Request, type Response } from "express";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z, ZodError } from "zod";
import { ActionError, Actions, type ActionCtx, type ActionDef } from "./actions.js";
import {
  clearSessionCookieHeader,
  createSessionToken,
  isProfessorRequest,
  masterEmail,
  masterLoginThrottle,
  masterPassword,
  safeEqual,
  sessionCookieHeader,
} from "./auth.js";
import { getDb } from "./db/index.js";
import { runMigrations } from "./migrate.js";

const actionsByName = Actions as unknown as Record<string, ActionDef>;

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  // ------------------------------------------------------ Porta do Mestre
  const enterMasterBody = z.object({
    email: z.string().trim().min(1).max(200),
    password: z.string().min(1).max(500),
  });

  app.post("/api/auth/enter-master", (req, res) => {
    const parsed = enterMasterBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Informe o e-mail e a senha do Mestre." });
      return;
    }
    const password = masterPassword();
    if (!password) {
      res
        .status(503)
        .json({ error: "A Porta do Mestre ainda não foi configurada neste servidor." });
      return;
    }
    const throttleKey = `master|${req.ip ?? "?"}`;
    if (masterLoginThrottle.isBlocked(throttleKey)) {
      res
        .status(429)
        .json({ error: "Muitas tentativas erradas. Aguarde alguns minutos e tente de novo." });
      return;
    }
    const emailOk = parsed.data.email.toLowerCase() === masterEmail().toLowerCase();
    const passwordOk = safeEqual(parsed.data.password, password);
    if (!emailOk || !passwordOk) {
      masterLoginThrottle.recordFailure(throttleKey);
      res.status(401).json({ error: "E-mail ou senha do Mestre incorretos." });
      return;
    }
    masterLoginThrottle.reset(throttleKey);
    res.setHeader("Set-Cookie", sessionCookieHeader(createSessionToken()));
    res.json({ ok: true });
  });

  app.post("/api/auth/exit-master", (_req, res) => {
    res.setHeader("Set-Cookie", clearSessionCookieHeader());
    res.json({ ok: true });
  });

  // ------------------------------------------------------- despachante
  app.post("/api/actions", async (req, res) => {
    const body = req.body as { action?: unknown; args?: unknown } | null;
    const actionName = typeof body?.action === "string" ? body.action : "";
    const def = actionsByName[actionName];
    if (!def) {
      res.status(404).json({ error: `Ação desconhecida: ${actionName || "(vazia)"}` });
      return;
    }
    try {
      const args = def.request.parse(body?.args ?? {});
      const ctx: ActionCtx = { db: getDb(), isProfessor: isProfessorRequest(req) };
      const result = await def.handler(ctx, args as never);
      const response = def.response.parse(result);
      res.json(response);
    } catch (err) {
      if (err instanceof ActionError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      if (err instanceof ZodError) {
        res.status(400).json({ error: "Dados inválidos. Confira o que foi preenchido e tente de novo." });
        return;
      }
      if (err instanceof Error) {
        // As mensagens dos handlers são as frases amigáveis da casa
        // ("Pergunta não encontrada.", etc.) — o cliente as mostra.
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: "Erro inesperado no servidor." });
    }
  });

  // ------------------------------------------------------- cliente (SPA)
  const here = dirname(fileURLToPath(import.meta.url));
  const clientDist = join(here, "..", "..", "client", "dist");
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.use((req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api/")) {
        next();
        return;
      }
      res.sendFile(join(clientDist, "index.html"));
    });
  }

  // Erros de JSON malformado etc.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: "Corpo da requisição inválido." });
      return;
    }
    console.error("Erro não tratado:", err);
    res.status(500).json({ error: "Erro inesperado no servidor." });
  });

  return app;
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const port = Number(process.env.PORT ?? 3000);
  runMigrations()
    .then(() => {
      createApp().listen(port, () => {
        console.log(`Esfinge no ar na porta ${port}.`);
      });
    })
    .catch((e) => {
      console.error("Falha ao subir (migrações):", e);
      process.exit(1);
    });
}
