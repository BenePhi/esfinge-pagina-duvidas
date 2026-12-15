# Esfinge — Página de Dúvidas da Psicologia (versão hospedada)

A página de dúvidas da disciplina **Bases Filosóficas da Psicologia**
(UNIFAE), portada do artefato Muse para hospedagem própria no
**Render + Neon Postgres** — a mesma receita da arena SKEPSIS.

- **Cliente:** React 19 + Vite + Tailwind 4 (`client/`)
- **Servidor:** Express 4 + Drizzle (Postgres) (`server/`) — um processo
  serve o cliente e a API (`POST /api/actions`) no mesmo domínio.
- **Banco:** Neon Postgres via `DATABASE_URL`. As migrações rodam
  sozinhas na subida do servidor.
- **Área do professor:** Porta do Mestre (e-mail + senha do ambiente →
  cookie de sessão assinado) e, para a Iris, o cabeçalho `x-admin-key`
  com a `ADMIN_API_KEY`. Sem uma das duas credenciais, nenhuma ação de
  moderação responde.

## Rodando localmente

```bash
cp .env.example .env   # preencha DATABASE_URL e os segredos (uso local)
npm ci --include=dev
npm run build
npm start              # http://localhost:3000
npm test               # roteiro de testes do servidor (bancada pg-mem)
```

## Deploy (guiado, com o Prof. Bene)

Regra da casa: **nenhum segredo em código ou em chat** — segredos só
colados por ele nos painéis, com `sync: false` no `render.yaml`.

1. 🔑 **GitHub** — criar um repositório novo e **privado** na conta dele
   (BenePhi), ex.: `esfinge-pagina-de-duvidas`, e fazer o push deste
   projeto (a Iris faz pelo terminal com a deploy key da máquina; se o
   GitHub pedir autenticação interativa, é a vez dele).
2. 🔑 **Neon** — na conta já usada pela arena, criar um **projeto novo**
   (ou um banco novo) só para a Esfinge — não misturar com o banco da
   arena. Copiar a connection string.
3. 🔑 **Render** — **New → Blueprint**, conectar o repositório novo; o
   Render lê o `render.yaml` (serviço Free) → **Apply**.
4. 🔑 **Environment (Render)** — ele cola: `DATABASE_URL` (passo 2) e
   `MASTER_PASSWORD` (a senha forte que só ele conhece). `SESSION_SECRET`
   e `ADMIN_API_KEY`: gerados e colados por ele no painel, combinados com
   a Iris fora de chat aberto. `MASTER_EMAIL` já vem do `render.yaml`.
   **Sem cartão cadastrado**: Render Free + Neon Free = R$ 0; se alguma
   tela sugerir cobrança, parar e avisar o professor. **Não** usar o
   Postgres do Render (o grátis expira em 30 dias).
5. Aguardar o primeiro deploy; o servidor roda as migrações sozinho.
   Preencher `APP_URL` com o endereço público (ex.:
   `https://esfinge-pagina-de-duvidas.onrender.com`).
6. **Carga dos dados** (Iris, com ele presente): exportar do artefato
   Muse pelas ações e rodar
   `npm run seed:from-export -- export.json` (ver o cabeçalho do script
   em `server/scripts/seed-from-export.ts`). Conferir os totais dos dois
   lados (na virada: 3 perguntas / 1 material / 2 sugestões arquivadas).
   ⚠️ Antes da carga, decidir com ele a limpeza das anotações de
   bastidor nos textos das 3 respostas de demonstração.
7. **Testes no endereço público, juntos**: aluno de teste entra (nome +
   RA → Sala → encontro com um mestre → pergunta que NÃO aparece no
   Mural); "Iris, vamos entrar na moderação" → Porta do Mestre → publicar
   → aparece no Mural sem RA; sugestão privada só na fila; Biblioteca
   abre o link da Philosof.IA. Lembrar: o serviço grátis **dorme** — o
   primeiro acesso pode levar ~1 min, igual à arena.
8. Gerar o **QR Code** do endereço público (Aula Zero e Classroom) e
   divulgar só o link novo a partir da virada — corte limpo, para nunca
   haver duas Esfinges recebendo perguntas ao mesmo tempo.

O histórico completo de decisões da página está em `DATA-PLAN.md`.
