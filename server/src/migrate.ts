/**
 * Migrações do banco (Drizzle) — rodam com `npm run db:migrate` e
 * automaticamente na inicialização do servidor (server.ts), como na
 * arena. As migrações SQL vivem em `server/drizzle/` e são geradas a
 * partir do schema com `npm run db:generate`. Nada é semeado: a Esfinge
 * começa vazia; a carga dos dados do artefato Muse é um passo separado
 * e explícito (scripts/seed-from-export.ts), na virada.
 */
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { getDb } from "./db/index.js";

export async function runMigrations(): Promise<void> {
  const db = getDb();
  const here = dirname(fileURLToPath(import.meta.url));
  const migrationsFolder = join(here, "..", "drizzle");
  await migrate(db, { migrationsFolder });
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  runMigrations()
    .then(() => {
      console.log("Migrações ok.");
      process.exit(0);
    })
    .catch((e) => {
      console.error("Migração falhou:", e);
      process.exit(1);
    });
}
