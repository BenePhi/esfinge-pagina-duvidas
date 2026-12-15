// Typed RPC client — substituto do `createActionClient` do SDK do Muse.
// Mantém a MESMA interface que o App já usa (`api.listAnswered(...)` etc.):
// cada método faz POST `/api/actions` com `{ action, args }` e devolve a
// resposta tipada a partir dos schemas das ações do servidor.
//
// `import type { Actions }` é só de tipos: o bundle do cliente nunca puxa
// o runtime do servidor.

import type { z } from "zod";
import type { Actions } from "../../server/src/actions";

type ActionsMap = typeof Actions;

export type ActionClient = {
  [K in keyof ActionsMap]: (
    args: z.input<ActionsMap[K]["request"]>,
  ) => Promise<z.output<ActionsMap[K]["response"]>>;
};

export type ApiRequest<C, K extends keyof C> = C[K] extends (args: infer A) => unknown ? A : never;
export type ApiResponse<C, K extends keyof C> = C[K] extends (args: never) => Promise<infer R> ? R : never;

// ------------------------------------------------------- aviso de falha
// Equivalente ao `setFailureNoticeText` do SDK: quando uma chamada falha,
// um aviso curto e gentil aparece no topo da página (e o erro também é
// lançado, para os tratamentos locais de cada formulário continuarem
// funcionando como já funcionavam).

type FailureFormatter = (error: unknown, message: string) => string;
let failureFormatter: FailureFormatter = (_error, message) => message;

export function setFailureNoticeText(formatter: FailureFormatter): void {
  failureFormatter = formatter;
}

let noticeEl: HTMLDivElement | null = null;
let noticeTimer: number | undefined;

function showFailureNotice(error: unknown): void {
  if (typeof document === "undefined") return;
  const message = error instanceof Error ? error.message : String(error);
  const text = failureFormatter(error, message);
  if (!noticeEl) {
    noticeEl = document.createElement("div");
    noticeEl.setAttribute("role", "alert");
    noticeEl.style.cssText =
      "position:fixed;top:calc(env(safe-area-inset-top, 0px) + 10px);left:50%;transform:translateX(-50%);z-index:100;max-width:min(92vw,34rem);background:#3b1030;color:#ffe9f4;border:1px solid #a33b78;border-radius:14px;padding:10px 16px;font:600 14px/1.45 system-ui,sans-serif;box-shadow:0 10px 30px rgba(20,5,35,.35);text-align:center;";
    document.body.appendChild(noticeEl);
  }
  noticeEl.textContent = text;
  noticeEl.style.display = "block";
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => {
    if (noticeEl) noticeEl.style.display = "none";
  }, 6000);
}

// ------------------------------------------------------------- transporte

async function postJson(url: string, body: unknown): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
  } catch {
    const err = new Error("Sem conexão com o servidor. Confira a internet e tente de novo.");
    showFailureNotice(err);
    throw err;
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      data && typeof data === "object" && "error" in data && typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Erro ${res.status}`;
    const err = new Error(msg);
    showFailureNotice(err);
    throw err;
  }
  return data;
}

async function callAction(action: string, args: unknown): Promise<unknown> {
  return postJson("/api/actions", { action, args: args ?? {} });
}

export const api = new Proxy(
  {},
  {
    get(_target, prop) {
      if (typeof prop !== "string") return undefined;
      return (args: unknown) => callAction(prop, args);
    },
  },
) as unknown as ActionClient;

// ------------------------------------------------------- Porta do Mestre

/** Entra na área do Mestre (e-mail + senha). Sucesso → cookie de sessão. */
export async function enterMaster(email: string, password: string): Promise<{ ok: true }> {
  return (await postJson("/api/auth/enter-master", { email, password })) as { ok: true };
}

/** Sai da área do Mestre (apaga o cookie de sessão). */
export async function exitMaster(): Promise<{ ok: true }> {
  return (await postJson("/api/auth/exit-master", {})) as { ok: true };
}
