/**
 * Autenticação própria do professor — substitui o `ctx.viewer.isOwner`
 * do runtime do Muse (que não existe fora dele).
 *
 * Duas credenciais, e NENHUMA exceção: em site público, ação de moderação
 * sem credencial válida é sempre recusada (o desenho antigo aceitava
 * invocações "sem viewer" pelo canal do Muse; aqui isso seria um buraco).
 *
 *  1. Porta do Mestre (a UI): POST /api/auth/enter-master com e-mail +
 *     senha das variáveis de ambiente (MASTER_EMAIL / MASTER_PASSWORD),
 *     com a trava anti-força-bruta da arena (LoginThrottle). Sucesso →
 *     cookie de sessão HttpOnly assinado (HMAC, SESSION_SECRET), 12 h.
 *  2. Canal da Iris: cabeçalho `x-admin-key` igual a ADMIN_API_KEY —
 *     o mesmo padrão que a arena usa para a Iris operar quando o
 *     professor pede ("vamos entrar na moderação").
 *
 * Segredos só por variáveis de ambiente. Nenhum segredo neste arquivo.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request } from "express";

// ---------------------------------------------------------- anti-brute-force
// Mesma trava da arena: depois de N tentativas erradas para a mesma chave
// (conta + IP), novas tentativas ficam bloqueadas por alguns minutos.
// Em memória — se o servidor reinicia, a trava zera (proteção contra
// abuso, não auditoria).

export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_BLOCK_MS = 10 * 60_000;

interface AttemptState {
  failures: number;
  blockedUntil: number;
}

export class LoginThrottle {
  private attempts = new Map<string, AttemptState>();

  isBlocked(key: string, now = Date.now()): boolean {
    const st = this.attempts.get(key);
    if (!st) return false;
    if (st.blockedUntil > now) return true;
    if (st.blockedUntil > 0) this.attempts.delete(key);
    return false;
  }

  recordFailure(key: string, now = Date.now()): void {
    const st = this.attempts.get(key) ?? { failures: 0, blockedUntil: 0 };
    if (st.blockedUntil > 0 && st.blockedUntil <= now) {
      st.failures = 0;
      st.blockedUntil = 0;
    }
    st.failures += 1;
    if (st.failures >= LOGIN_MAX_FAILURES) {
      st.blockedUntil = now + LOGIN_BLOCK_MS;
    }
    this.attempts.set(key, st);
  }

  reset(key: string): void {
    this.attempts.delete(key);
  }
}

export const masterLoginThrottle = new LoginThrottle();

// ------------------------------------------------------------- configuração

export function masterEmail(): string {
  return process.env.MASTER_EMAIL ?? "Mestre@Bene.phi";
}

export function masterPassword(): string | null {
  return process.env.MASTER_PASSWORD || null;
}

export function adminApiKey(): string | null {
  return process.env.ADMIN_API_KEY || null;
}

let ephemeralSecret: string | null = null;
let warnedEphemeral = false;

function sessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET;
  if (fromEnv) return fromEnv;
  if (!ephemeralSecret) {
    ephemeralSecret = randomBytes(32).toString("hex");
    if (!warnedEphemeral) {
      warnedEphemeral = true;
      console.warn(
        "SESSION_SECRET não configurada: usando um segredo efêmero — as sessões do Mestre caem a cada reinício do servidor. Configure SESSION_SECRET no ambiente.",
      );
    }
  }
  return ephemeralSecret;
}

// ------------------------------------------------------------ cookie sessão

export const MASTER_COOKIE = "esfinge_master_session";
export const SESSION_TTL_MS = 12 * 60 * 60_000;

function sign(payloadB64: string): string {
  return createHmac("sha256", sessionSecret()).update(payloadB64).digest("base64url");
}

export function createSessionToken(now = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ role: "master", exp: now + SESSION_TTL_MS }),
    "utf8",
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  if (!safeEqual(signature, sign(payload))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      role?: unknown;
      exp?: unknown;
    };
    return data.role === "master" && typeof data.exp === "number" && data.exp > now;
  } catch {
    return false;
  }
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

// ------------------------------------------------------------- a requisição

export function parseCookies(req: Request): Record<string, string> {
  const header = req.header("cookie");
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

export function hasMasterSession(req: Request): boolean {
  const cookies = parseCookies(req);
  return verifySessionToken(cookies[MASTER_COOKIE]);
}

export function hasAdminKey(req: Request): boolean {
  const expected = adminApiKey();
  if (!expected) return false;
  const given = req.header("x-admin-key");
  if (!given) return false;
  return safeEqual(given, expected);
}

/**
 * O cadeado da moderação no site público: sessão do Mestre (cookie) OU
 * chave da Iris (cabeçalho). Sem uma das duas, é recusa — sempre.
 */
export function isProfessorRequest(req: Request): boolean {
  return hasMasterSession(req) || hasAdminKey(req);
}

export function sessionCookieHeader(token: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${MASTER_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secure}`;
}

export function clearSessionCookieHeader(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${MASTER_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`;
}
