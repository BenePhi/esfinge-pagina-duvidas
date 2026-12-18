import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, enterMaster, exitMaster, setFailureNoticeText, type ApiResponse } from "./api";
import { SafeAreaTopScrim } from "./compat";
import esfinge from "./assets/esfinge.webp";
import profBene from "./assets/prof-bene.jpg";
import mestreFreud from "./assets/mestre-freud.webp";
import mestreJung from "./assets/mestre-jung.webp";
import mestreLacan from "./assets/mestre-lacan.webp";
import capa01 from "./assets/capas/capa-01.webp";
import capa02 from "./assets/capas/capa-02.webp";
import capa03 from "./assets/capas/capa-03.webp";
import capa04 from "./assets/capas/capa-04.webp";
import capa05 from "./assets/capas/capa-05.webp";
import capa06 from "./assets/capas/capa-06.webp";
import capa07 from "./assets/capas/capa-07.webp";
import capa08 from "./assets/capas/capa-08.webp";
import capa09 from "./assets/capas/capa-09.webp";
import capa10 from "./assets/capas/capa-10.webp";
import capa11 from "./assets/capas/capa-11.webp";
import capa12 from "./assets/capas/capa-12.webp";
import capa13 from "./assets/capas/capa-13.webp";
import capa14 from "./assets/capas/capa-14.webp";
import capa15 from "./assets/capas/capa-15.webp";
import capa16 from "./assets/capas/capa-16.webp";
import capa17 from "./assets/capas/capa-17.webp";
import capa18 from "./assets/capas/capa-18.webp";
import capa19 from "./assets/capas/capa-19.webp";
import capa20 from "./assets/capas/capa-20.webp";
import capa21 from "./assets/capas/capa-21.webp";
import capa22 from "./assets/capas/capa-22.webp";
import capa23 from "./assets/capas/capa-23.webp";
import capa24 from "./assets/capas/capa-24.webp";
import capa25 from "./assets/capas/capa-25.webp";
import capa26 from "./assets/capas/capa-26.webp";
import capa27 from "./assets/capas/capa-27.webp";
import capa28 from "./assets/capas/capa-28.webp";
import capa29 from "./assets/capas/capa-29.webp";
import capa30 from "./assets/capas/capa-30.webp";
import capa31 from "./assets/capas/capa-31.webp";
import capa32 from "./assets/capas/capa-32.webp";

setFailureNoticeText((_error, message) => `Algo não deu certo: ${message}. Tente de novo.`);

// Atributos dos campos dos formulários (nome e limite de caracteres),
// derivados dos schemas das ações — antes gerados pela macro
// `actionFields` do SDK; aqui, uma tabela local com os mesmos valores.
const FIELDS = {
  submitQuestion: {
    studentName: { name: "studentName", maxLength: 80 },
    studentRa: { name: "studentRa", maxLength: 30 },
    topic: { name: "topic", maxLength: 60 },
    body: { name: "body", maxLength: 1200 },
  },
  submitSuggestion: {
    studentName: { name: "studentName", maxLength: 80 },
    studentEmail: { name: "studentEmail", maxLength: 120 },
    body: { name: "body", maxLength: 1500 },
  },
  addMaterial: {
    title: { name: "title", maxLength: 120 },
    description: { name: "description", maxLength: 300 },
    url: { name: "url", maxLength: 2000 },
  },
  updateMaterial: {
    title: { name: "title", maxLength: 120 },
    description: { name: "description", maxLength: 300 },
    url: { name: "url", maxLength: 2000 },
  },
  publishAnswer: {
    answer: { name: "answer", maxLength: 4000 },
  },
  submitForumTopic: {
    title: { name: "title", maxLength: 120 },
    body: { name: "body", maxLength: 1500 },
  },
  submitForumReply: {
    body: { name: "body", maxLength: 1500 },
  },
} as const;

type Question = ApiResponse<typeof api, "listAnswered">["questions"][number];
type PendingQuestion = ApiResponse<typeof api, "listPending">["questions"][number];
type Report = ApiResponse<typeof api, "getReport">;
type ForumTopic = ApiResponse<typeof api, "listForumTopics">["topics"][number];
type ForumReply = ForumTopic["replies"][number];

type Page = "portal" | "sala" | "mural" | "perguntar" | "skepsis" | "biblioteca" | "professor" | "sugestoes" | "forum" | "moderacao";

// Ordem das páginas do aluno: cada área é uma página própria, em tela cheia,
// e a leitura anda de página em página (índice no topo + avançar/voltar).
const STUDENT_PAGES: { id: Page; num: number; label: string }[] = [
  { id: "portal", num: 1, label: "Portal da Esfinge" },
  { id: "sala", num: 2, label: "Sala dos Mestres" },
  { id: "mural", num: 3, label: "Mural de Dúvidas" },
  { id: "perguntar", num: 4, label: "Perguntar à Esfinge" },
  { id: "skepsis", num: 5, label: "SKEPSIS · Regras & Macetes" },
  { id: "biblioteca", num: 6, label: "Biblioteca da Esfinge" },
  { id: "professor", num: 7, label: "Quem é o Prof. Bene" },
  { id: "sugestoes", num: 8, label: "Fala, viajante · Sugestões" },
  { id: "forum", num: 9, label: "Fórum dos Viajantes" },
];

const TOPIC_SUGGESTIONS = [
  "Sartre e a liberdade",
  "Inconsciente",
  "Arquétipos",
  "Linguagem e sujeito",
  "Ética",
  "SKEPSIS — o jogo",
  "Trabalhos e provas",
];

/* O ENCONTRO com o guardião: ao clicar num mestre (no Portal ou na Sala),
   o portal destrava NA HORA — sem espera — e o rito acontece por cima,
   como camada que fica até o aluno tocar em "Continuar": (1) a FALA do mestre,
   digitada letra a letra; (2) a MISSÃO que ele entrega ao viajante; e
   (3) a COR dele, que a página carrega em detalhes discretos (filete,
   etiqueta, botões) durante toda a visita, sem brigar com o roxo/dourado
   da Esfinge. Falas e missões são as aprovadas pelo Prof. Bene. */
const MASTER_ENCOUNTER: Record<
  string,
  { speech: string; mission: string; accent: string; accent2: string; soft: string }
> = {
  Freud: {
    speech: "Os sonhos são a estrada real para o inconsciente. E tu, viajante — o que sonhaste esta noite?",
    mission: "Missão do teu guardião: esta semana, anota um sonho ao acordar.",
    accent: "#7a2e35",
    accent2: "#b07d4f",
    soft: "#f6e9e2",
  },
  Jung: {
    speech: "Quem olha para fora, sonha; quem olha para dentro, desperta. Que símbolo te acompanha hoje?",
    mission: "Missão do teu guardião: repara num símbolo que se repetir no teu dia.",
    accent: "#0f766e",
    accent2: "#c79a1b",
    soft: "#e0efe9",
  },
  Lacan: {
    speech: "O inconsciente é estruturado como uma linguagem. Escuta o que a tua fala diz de ti.",
    mission: "Missão do teu guardião: escuta uma frase tua que diga mais do que tu querias dizer.",
    accent: "#5d4a8a",
    accent2: "#94a3b8",
    soft: "#e9e5f3",
  },
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

/* Persistência da visita: a identificação (nome + RA), o mestre escolhido e
   a página atual ficam guardados na SESSÃO do navegador (sessionStorage) —
   quem recarrega a página ou volta a ela na mesma sessão não refaz o rito
   do Portal + Sala dos Mestres. Fechou a aba/navegador, a sessão acaba e o
   rito recomeça, como deve ser. Nada disso vai ao servidor: é memória local
   do aparelho do aluno, e o RA continua sem aparecer em nenhuma área
   pública. */
const SESSION_KEY = "esfinge-visita-v1";
const PAGE_IDS: Page[] = ["portal", "sala", "mural", "perguntar", "skepsis", "biblioteca", "professor", "sugestoes", "forum", "moderacao"];

/* As DUAS PORTAS da identificação (Porta do Convidado, 15/12/2026):
   o aluno entra com nome completo + RA, participa de tudo e pontua;
   o visitante entra com nome completo + função (professor, coordenação
   ou convidado), SEM RA — vê todas as páginas e participa de Perguntar
   à Esfinge, Fala viajante e Fórum, sempre com o selo de visitante e
   sem pontuar. A sessão guarda o tipo e a função junto do nome. */
type AuthorKind = "student" | "guest";
const GUEST_ROLES = ["Professor(a)", "Coordenação", "Convidado(a)"] as const;
type GuestRole = (typeof GUEST_ROLES)[number];

type SavedVisit = {
  studentName: string;
  studentRa: string;
  authorKind: AuthorKind;
  guestRole: string;
  identified: boolean;
  chosenMaster: string | null;
  page: Page;
};

function loadVisit(): SavedVisit {
  const fallback: SavedVisit = { studentName: "", studentRa: "", authorKind: "student", guestRole: "", identified: false, chosenMaster: null, page: "portal" };
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedVisit>;
    const identified = parsed.identified === true && typeof parsed.studentName === "string" && parsed.studentName.trim() !== "";
    const chosenMaster = typeof parsed.chosenMaster === "string" && parsed.chosenMaster !== "" ? parsed.chosenMaster : null;
    let page: Page = typeof parsed.page === "string" && (PAGE_IDS as string[]).includes(parsed.page) ? (parsed.page as Page) : "portal";
    // Página trancada sem o rito cumprido não é restaurada: volta ao ponto do fluxo que falta.
    if ((page === "mural" || page === "perguntar" || page === "skepsis" || page === "biblioteca" || page === "professor" || page === "sugestoes" || page === "forum") && !(identified && chosenMaster)) {
      page = identified ? "sala" : "portal";
    }
    // A Moderação nunca é restaurada da sessão: ela só abre por um ato
    // explícito do dono, pelo botão que só ele vê (quando pede à Iris para
    // entrarem juntos). Qualquer outro visitante nem fica sabendo dela.
    if (page === "moderacao") {
      page = "portal";
    }
    return {
      studentName: typeof parsed.studentName === "string" ? parsed.studentName : "",
      studentRa: typeof parsed.studentRa === "string" ? parsed.studentRa : "",
      authorKind: parsed.authorKind === "guest" ? "guest" : "student",
      guestRole: typeof parsed.guestRole === "string" ? parsed.guestRole : "",
      identified,
      chosenMaster,
      page,
    };
  } catch {
    return fallback;
  }
}

export function App() {
  const queryClient = useQueryClient();
  // Fluxo de entrada da visita: identificação leve na porta (só nome
  // completo e RA — sem senha, sem cadastro) → Sala dos Mestres →
  // escolhendo um mestre, o Mural e o Perguntar abrem. O nome fica lembrado
  // e já vem preenchido no formulário de pergunta; o RA serve só para a
  // conferência do professor na Moderação e nunca aparece no Mural.
  // A visita é restaurada da sessão do navegador (sessionStorage): quem
  // recarrega ou volta à página na mesma sessão retoma de onde parou, sem
  // refazer Portal + Sala; fechou a aba, o rito recomeça.
  const [initialVisit] = useState<SavedVisit>(loadVisit);
  const [page, setPage] = useState<Page>(initialVisit.page);
  const [studentName, setStudentName] = useState(initialVisit.studentName);
  const [studentRa, setStudentRa] = useState(initialVisit.studentRa);
  const [authorKind, setAuthorKind] = useState<AuthorKind>(initialVisit.authorKind);
  const [guestRole, setGuestRole] = useState(initialVisit.guestRole);
  const [identified, setIdentified] = useState(initialVisit.identified);
  const [chosenMaster, setChosenMaster] = useState<string | null>(initialVisit.chosenMaster);
  const [lockedHint, setLockedHint] = useState(false);
  const unlocked = identified && chosenMaster !== null;
  // Quem está vendo a página: o servidor confirma, pela sessão da Porta
  // do Mestre (cookie assinado), se é o Prof. Bene, dono
  // da página — e só nesse caso a entrada da Moderação existe na tela. Para
  // qualquer outro visitante (aluno no link compartilhado, colega com
  // acesso de uso) e enquanto a confirmação não chega, NÃO há rastro
  // nenhum da Moderação: nem no índice, nem no rodapé, nem na navegação.
  // A checagem devolve só um sim/não (nenhum dado de aluno), e as ações de
  // moderação seguem recusadas no servidor para quem não é o dono
  // (requireProfessor) — a entrada escondida é a primeira porta; o cadeado
  // de verdade é o do servidor.
  const access = useQuery({ queryKey: ["moderation-access"], queryFn: () => api.checkModerationAccess({}) });
  const isOwner = access.data?.isOwner === true;
  // O encontro com o guardião: camada breve sobre a página, disparada a
  // cada clique num mestre. NÃO é um portão — o destrave acontece no mesmo
  // clique (chooseMaster), e o encontro é só o rito por cima dele.
  const [encounter, setEncounter] = useState<{ name: string; key: number } | null>(null);
  const masterTheme = chosenMaster ? MASTER_ENCOUNTER[chosenMaster] : undefined;

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ studentName, studentRa, authorKind, guestRole, identified, chosenMaster, page }),
      );
    } catch {
      // Sessão indisponível (modo privado etc.): a página segue funcionando, só sem memória da visita.
    }
  }, [studentName, studentRa, authorKind, guestRole, identified, chosenMaster, page]);
  // A fila de moderação (que traz o RA para conferência) só é buscada quando
  // o professor abre a página Moderação — nunca no carregamento da página.

  function scrollTop() {
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  // Navegação de página em página. O fluxo da casa continua o mesmo: sem se
  // identificar no Portal (Página 1) o aluno não avança; sem entrar na Sala
  // dos Mestres (Página 2), as páginas 3–5 não abrem — quem tenta pular é
  // devolvido à página que falta cumprir, com o aviso aceso.
  // Se por qualquer caminho a página de Moderação for pedida por quem não
  // é o dono (confirmação já recebida e negativa), devolve ao Portal em
  // silêncio — sem mostrar conteúdo, erro ou qualquer rastro da área.
  useEffect(() => {
    if (page === "moderacao" && access.isSuccess && !isOwner) {
      setPage("portal");
    }
  }, [page, access.isSuccess, isOwner]);

  function goToPage(next: Page) {
    if (next === "moderacao" && !isOwner) {
      // Sem entrada para quem não é o dono: a navegação simplesmente não
      // acontece. O botão nem é renderizado para essas pessoas.
      return;
    }
    if ((next === "mural" || next === "perguntar" || next === "skepsis" || next === "biblioteca" || next === "professor" || next === "sugestoes" || next === "forum") && !unlocked) {
      setLockedHint(true);
      setPage(identified ? "sala" : "portal");
      scrollTop();
      return;
    }
    setLockedHint(false);
    setPage(next);
    scrollTop();
  }

  function identify(name: string, ra: string) {
    setStudentName(name);
    setStudentRa(ra);
    setAuthorKind("student");
    setGuestRole("");
    setIdentified(true);
    setLockedHint(false);
    setPage("sala");
    scrollTop();
  }

  function identifyGuest(name: string, role: string) {
    // Porta do Convidado: nome + função, sem RA. O visitante vê tudo e
    // participa das conversas — com o selo dele e sem pontuar.
    setStudentName(name);
    setStudentRa("");
    setAuthorKind("guest");
    setGuestRole(role);
    setIdentified(true);
    setLockedHint(false);
    setPage("sala");
    scrollTop();
  }

  function chooseMaster(name: string) {
    // FLUIDEZ primeiro: o mestre é escolhido e o portal destrava NESTE
    // clique, sem esperar nada. O encontro (fala + missão) entra como
    // camada por cima — e fica até o aluno tocar em "Continuar".
    setChosenMaster(name);
    setLockedHint(false);
    setPage("sala");
    setEncounter({ name, key: Date.now() });
  }

  const pageIndex = STUDENT_PAGES.findIndex((p) => p.id === page);

  return (
    <div
      className="min-h-screen bg-[var(--bg)] font-[system-ui]"
      style={
        masterTheme
          ? ({
              "--master-accent": masterTheme.accent,
              "--master-accent-2": masterTheme.accent2,
              "--master-soft": masterTheme.soft,
            } as CSSProperties)
          : undefined
      }
    >
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-10 text-[var(--text)]">
        {/* MARCA DA CASA — o batismo em destaque (15/12/2026): como a
            arena exibe a marca SKEPSIS, aqui a ESFINGE Ψ abre todas as
            páginas, em faixa própria, com o lema logo abaixo. O Ψ é
            parte da palavra-marca (tipográfico, dentro do nome) — não é
            um símbolo solto, por isso não duplica o Ψ que brilha dentro
            da imagem da Esfinge no Portal. */}
        <header className="pb-4 pt-6 text-center">
          <p className="font-[family-name:var(--font-display)] text-4xl font-black tracking-[0.08em] text-[var(--text)]">
            ESFINGE <span className="text-[var(--gold)]">Ψ</span>
          </p>
          <p className="mt-1.5 font-[family-name:var(--font-display)] text-base italic text-[var(--dim)]">
            Quem pergunta, atravessa
          </p>
          <div
            aria-hidden="true"
            className="mx-auto mt-4 h-px w-44 bg-gradient-to-r from-transparent via-[var(--gold)] to-transparent"
          />
        </header>
        {/* A COR do guardião na visita: um filete fino no topo, na dupla de
            cores dele (Freud sépia/vinho, Jung verde-água/ouro, Lacan
            prata/violeta) — discreto, sem tomar o lugar do roxo/dourado. */}
        {masterTheme && (
          <div
            aria-hidden="true"
            className="h-1 rounded-full"
            style={{ background: `linear-gradient(90deg, ${masterTheme.accent}, ${masterTheme.accent2})` }}
          />
        )}
        <PageIndex
          page={page}
          unlocked={unlocked}
          isOwner={isOwner}
          masterAccent={masterTheme?.accent}
          onNavigate={goToPage}
        />
        {/* Etiqueta do guardião: quem acompanha esta visita, na cor dele. */}
        {unlocked && masterTheme && chosenMaster && page !== "moderacao" && (
          <p className="mt-1 flex items-center gap-2 text-xs font-semibold text-[var(--dim)]">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: masterTheme.accent }}
            />
            Você entrou com {chosenMaster} — ele é o guardião desta visita.
          </p>
        )}

        {/* Cada página entra com a transição curta (.page-in, ~250ms): a
            chave por página faz a animação recomeçar a cada virada. */}
        <div key={page} className="page-in">
        {page === "portal" && (
          <>
            <Hero
              unlocked={unlocked}
              identified={identified}
              studentName={studentName}
              authorKind={authorKind}
              guestRole={guestRole}
              chosenMaster={chosenMaster}
              lockedHint={lockedHint && !identified}
              onIdentify={identify}
              onIdentifyGuest={identifyGuest}
              onEnterSala={() => goToPage("sala")}
              onChooseMaster={chooseMaster}
              onGoMural={() => goToPage("mural")}
              onAsk={() => goToPage("perguntar")}
            />
            <PageTurner page={page} unlocked={unlocked} masterAccent={masterTheme?.accent} onNavigate={goToPage} />
          </>
        )}

        {page === "sala" && (
          <>
            <SalaDosMestres
              unlocked={unlocked}
              identified={identified}
              studentName={studentName}
              authorKind={authorKind}
              guestRole={guestRole}
              chosenMaster={chosenMaster}
              lockedHint={lockedHint}
              onChooseMaster={chooseMaster}
              onGoMural={() => goToPage("mural")}
              onAsk={() => goToPage("perguntar")}
            />
            <PageTurner page={page} unlocked={unlocked} masterAccent={masterTheme?.accent} onNavigate={goToPage} />
          </>
        )}

        {page === "mural" && unlocked && (
          <>
            <PageHeading num={3} title="Mural de Dúvidas" />
            <Mural />
            <PageTurner page={page} unlocked={unlocked} masterAccent={masterTheme?.accent} onNavigate={goToPage} />
          </>
        )}
        {page === "perguntar" && unlocked && (
          <>
            <PageHeading num={4} title="Perguntar à Esfinge" />
            <AskForm initialName={studentName} initialRa={studentRa} authorKind={authorKind} guestRole={guestRole} onSent={() => goToPage("mural")} />
            <PageTurner page={page} unlocked={unlocked} masterAccent={masterTheme?.accent} onNavigate={goToPage} />
          </>
        )}
        {page === "skepsis" && unlocked && (
          <>
            <SkepsisSection />
            <PageTurner page={page} unlocked={unlocked} masterAccent={masterTheme?.accent} onNavigate={goToPage} />
          </>
        )}
        {page === "biblioteca" && unlocked && (
          <>
            <BibliotecaSection />
            <PageTurner page={page} unlocked={unlocked} masterAccent={masterTheme?.accent} onNavigate={goToPage} />
          </>
        )}
        {page === "professor" && unlocked && (
          <>
            <ProfessorSection
              onAsk={() => goToPage("perguntar")}
              isOwner={isOwner}
              onEnterModeracao={() => goToPage("moderacao")}
            />
            <PageTurner page={page} unlocked={unlocked} masterAccent={masterTheme?.accent} onNavigate={goToPage} />
          </>
        )}
        {page === "sugestoes" && unlocked && (
          <>
            <SugestoesSection initialName={studentName} initialRa={studentRa} authorKind={authorKind} guestRole={guestRole} />
            <PageTurner page={page} unlocked={unlocked} masterAccent={masterTheme?.accent} onNavigate={goToPage} />
          </>
        )}
        {page === "forum" && unlocked && (
          <>
            <ForumSection studentName={studentName} studentRa={studentRa} authorKind={authorKind} guestRole={guestRole} />
            <PageTurner page={page} unlocked={unlocked} masterAccent={masterTheme?.accent} onNavigate={goToPage} />
          </>
        )}
        {page === "moderacao" && isOwner && (
          <>
            <PageHeading num={0} title="Moderação — área do Prof. Bene" />
            <Moderacao />
            <div className="mt-8 flex flex-wrap gap-3 border-t border-[var(--border)] pt-4">
              <button
                type="button"
                onClick={() => goToPage("portal")}
                className="rounded-full bg-[var(--surface-alt)] px-5 py-2.5 text-sm font-medium text-[var(--accent)]"
              >
                ← Voltar à Página 1 · Portal da Esfinge
              </button>
              <button
                type="button"
                onClick={async () => {
                  await exitMaster().catch(() => undefined);
                  await queryClient.invalidateQueries({ queryKey: ["moderation-access"] });
                  goToPage("portal");
                }}
                className="rounded-full bg-[var(--surface-alt)] px-5 py-2.5 text-sm font-medium text-[var(--dim)]"
              >
                Sair da área do Mestre
              </button>
            </div>
          </>
        )}
        </div>
        {pageIndex >= 0 && (
          <p className="mt-3 text-center text-xs font-medium text-[var(--dim)]" aria-hidden="true">
            Página {pageIndex + 1} de {STUDENT_PAGES.length}
          </p>
        )}
        {/* RODAPÉ DA CASA — o batismo oficial (15/12/2026): o nome da
            página e o selo da versão, discretos, em todas as páginas. */}
        <footer className="mt-10 border-t border-[var(--border)] pt-5 pb-2 text-center">
          <p className="font-[family-name:var(--font-display)] text-sm font-semibold tracking-wide text-[var(--text)]">
            ESFINGE <span className="text-[var(--gold)]">Ψ</span> — Quem pergunta, atravessa
          </p>
          <p className="mt-2">
            <span className="inline-block rounded-full border border-[var(--gold)] px-2.5 py-0.5 text-[11px] font-bold tracking-widest text-[var(--gold)]">
              v1.1.0
            </span>
          </p>
        </footer>
        {/* A Moderação está PRESENTE na página, mas a sua única entrada —
            o botão no índice, acima — só é renderizada quando o visitante
            é o dono (Prof. Bene). Para o aluno não há rastro nenhum dela:
            nem no índice, nem no rodapé. E as ações de moderação seguem
            protegidas no servidor, só para o dono da página. */}
      </main>
      {/* O ENCONTRO: camada por cima de tudo, até o "Continuar". O
          portal já destravou no clique que a abriu — ela é rito. */}
      {encounter && (
        <EncounterOverlay
          key={encounter.key}
          masterName={encounter.name}
          onDismiss={() => setEncounter(null)}
        />
      )}
    </div>
  );
}

/* Índice de páginas: o mapa do caderno — mostra onde você está e para onde
   pode ir. Páginas trancadas aparecem com cadeado e devolvem o aluno à
   página que falta cumprir. No celular ele é UMA linha só, com rolagem
   horizontal discreta, para não comer a tela do aluno. A Moderação entra
   neste índice SOMENTE para o dono da página (isOwner): é o botão que o
   Prof. Bene usa, quando pede à Iris, para entrarem juntos e analisarem o
   que os alunos enviaram. Para qualquer outro visitante, esse botão não
   é renderizado — nenhum rastro da Moderação, aqui ou no rodapé. */
function PageIndex({
  page,
  unlocked,
  isOwner,
  masterAccent,
  onNavigate,
}: {
  page: Page;
  unlocked: boolean;
  isOwner: boolean;
  masterAccent?: string;
  onNavigate: (next: Page) => void;
}) {
  return (
    <nav aria-label="Índice de páginas" className="sticky top-0 z-10 -mx-4 bg-[var(--bg)]/95 px-4 pb-2 pt-3 backdrop-blur">
      <ol className="no-scrollbar -mx-1 flex flex-nowrap gap-1.5 overflow-x-auto px-1 pb-0.5 sm:flex-wrap sm:overflow-visible">
        {STUDENT_PAGES.map((p) => {
          const locked = (p.id === "mural" || p.id === "perguntar" || p.id === "skepsis" || p.id === "biblioteca" || p.id === "professor" || p.id === "sugestoes" || p.id === "forum") && !unlocked;
          const active = page === p.id;
          return (
            <li key={p.id} className="shrink-0">
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                aria-label={
                  locked
                    ? `Página ${p.num} · ${p.label} — trancada: passe antes pelo Portal e pela Sala dos Mestres`
                    : `Ir para a página ${p.num} · ${p.label}`
                }
                onClick={() => onNavigate(p.id)}
                style={active && masterAccent ? { backgroundColor: masterAccent, color: "#ffffff" } : undefined}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : locked
                      ? "bg-[var(--surface-alt)] text-[var(--dim)] opacity-75 hover:bg-[var(--border)]"
                      : "bg-[var(--surface-alt)] text-[var(--text)] hover:bg-[var(--border)]"
                }`}
              >
                {p.num} · {p.label}
                {locked && (
                  <span aria-hidden="true" className="ml-1">
                    🔒
                  </span>
                )}
              </button>
            </li>
          );
        })}
        {isOwner && (
          <li className="shrink-0">
            <button
              type="button"
              aria-current={page === "moderacao" ? "page" : undefined}
              aria-label="Ir para a Moderação — área restrita do Prof. Bene, para analisar o que os alunos enviaram"
              onClick={() => onNavigate("moderacao")}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition-colors sm:text-sm ${
                page === "moderacao"
                  ? "bg-[var(--gold)] text-white ring-[var(--gold)]"
                  : "bg-[var(--gold-bg)] text-[var(--gold)] ring-[var(--gold)]/40 hover:bg-[var(--border)]"
              }`}
            >
              🔒 Moderação · só sua, Prof. Bene
            </button>
          </li>
        )}
      </ol>
    </nav>
  );
}

function PageHeading({ num, title }: { num: number; title: string }) {
  return (
    <div className="mt-4">
      {num > 0 && (
        <p className="text-xs font-black uppercase tracking-[0.25em] text-[var(--accent)]">Página {num}</p>
      )}
      <h2 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-bold leading-tight">{title}</h2>
    </div>
  );
}

/* Rodapé de virada de página: voltar / avançar na ordem do caderno. */
function PageTurner({
  page,
  unlocked,
  masterAccent,
  onNavigate,
}: {
  page: Page;
  unlocked: boolean;
  masterAccent?: string;
  onNavigate: (next: Page) => void;
}) {
  const index = STUDENT_PAGES.findIndex((p) => p.id === page);
  const prev = index > 0 ? STUDENT_PAGES[index - 1] : undefined;
  const next = index >= 0 && index < STUDENT_PAGES.length - 1 ? STUDENT_PAGES[index + 1] : undefined;
  if (!prev && !next) return null;
  return (
    <div className="mt-8 flex items-stretch justify-between gap-3 border-t border-[var(--border)] pt-4 pb-safe">
      {prev ? (
        <button
          type="button"
          onClick={() => onNavigate(prev.id)}
          aria-label={`Voltar para a página ${prev.num} · ${prev.label}`}
          className="rounded-full bg-[var(--surface-alt)] px-5 py-3 text-sm font-semibold text-[var(--text)]"
        >
          ← Pág. {prev.num} · {prev.label}
        </button>
      ) : (
        <span />
      )}
      {next &&
        (next.id === "portal" || next.id === "sala" || unlocked ? (
          <button
            type="button"
            onClick={() => onNavigate(next.id)}
            aria-label={`Avançar para a página ${next.num} · ${next.label}`}
            style={masterAccent ? { backgroundColor: masterAccent, color: "#ffffff" } : undefined}
            className="rounded-full bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[var(--on-accent)]"
          >
            Pág. {next.num} · {next.label} →
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate(next.id)}
            aria-label={`Página ${next.num} · ${next.label} — trancada: conclua as páginas anteriores`}
            className="rounded-full bg-[var(--surface-alt)] px-5 py-3 text-sm font-semibold text-[var(--dim)]"
          >
            🔒 Pág. {next.num} · {next.label}
          </button>
        ))}
    </div>
  );
}

const GUARDIANS = [
  { name: "Freud", image: mestreFreud, alt: "Personagem inspirado em Freud, guardião do portal", objectPosition: "50% 15%" },
  { name: "Jung", image: mestreJung, alt: "Personagem inspirado em Jung, guardião do portal", objectPosition: "50% 38%" },
  { name: "Lacan", image: mestreLacan, alt: "Personagem inspirado em Lacan, guardião do portal", objectPosition: "50% 32%" },
] as const;

function Hero({
  unlocked,
  identified,
  studentName,
  authorKind,
  guestRole,
  chosenMaster,
  lockedHint,
  onIdentify,
  onIdentifyGuest,
  onEnterSala,
  onChooseMaster,
  onGoMural,
  onAsk,
}: {
  unlocked: boolean;
  identified: boolean;
  studentName: string;
  authorKind: AuthorKind;
  guestRole: string;
  chosenMaster: string | null;
  lockedHint: boolean;
  onIdentify: (name: string, ra: string) => void;
  onIdentifyGuest: (name: string, role: string) => void;
  onEnterSala: () => void;
  onChooseMaster: (name: string) => void;
  onGoMural: () => void;
  onAsk: () => void;
}) {
  const [idName, setIdName] = useState("");
  const [idRa, setIdRa] = useState("");
  const [idDoor, setIdDoor] = useState<AuthorKind>("student");
  const [idRole, setIdRole] = useState("");
  const [idError, setIdError] = useState("");

  function handleIdentify(event: FormEvent) {
    event.preventDefault();
    if (!idName.trim()) return setIdError("Me conta o seu nome completo — é ele que abre qualquer uma das duas portas.");
    if (idDoor === "guest") {
      if (!idRole) return setIdError("Diz a sua função — professor(a), coordenação ou convidado(a) — para a porta do visitante abrir.");
      setIdError("");
      onIdentifyGuest(idName.trim(), idRole);
      return;
    }
    if (!idRa.trim()) return setIdError("Falta o seu RA (registro acadêmico) — é ele que abre a porta com o seu nome.");
    setIdError("");
    onIdentify(idName.trim(), idRa.trim());
  }

  function scrollToIdentify() {
    document.getElementById("identificacao")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <header className="pt-2">
      <p className="mb-2 text-xs font-black uppercase tracking-[0.25em] text-[var(--accent)]">
        Página 1 · Portal da Esfinge
      </p>
      {lockedHint && (
        <p role="alert" className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 dark:bg-red-950/40 dark:text-red-200">
          🔒 As próximas páginas ainda estão trancadas: esta é a Página 1 e a Esfinge ainda não sabe quem és tu.
          Responde ao enigma aqui embaixo — nome completo e RA, ou nome e função pela porta do visitante — para
          virar a página.
        </p>
      )}
      <div className="portal-in relative overflow-hidden rounded-[28px] bg-[#150826] text-white shadow-2xl ring-2 ring-[#e8c766]/70">
        {/* Sem Ψ solto aqui em cima: o símbolo já brilha DENTRO da imagem da
            Esfinge — repeti-lo no topo do cartão era duplicação. Fica só a
            linha da disciplina, discreta, e o hero curto para o título e o
            formulário aparecerem já na primeira tela. */}
        <div className="relative z-10 px-4 pb-0 pt-4 text-center">
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-[#f0abfc] sm:text-xs sm:tracking-[0.3em]">
            Psicologia · Bases Filosóficas · UNIFAE
          </p>
        </div>

        {/* A Esfinge BROTA da mancha de Rorschach, diante do viajante — em
            faixa compacta (altura cortada), para não empurrar o enigma para
            baixo da dobra. */}
        <div className="relative z-10 mx-auto mt-2.5 w-full max-w-md px-5 sm:max-w-xl">
          <div
            aria-hidden="true"
            className="sphinx-dust absolute inset-x-10 bottom-1 h-8 rounded-[100%] bg-[#e8c766]/50 blur-xl"
          />
          <img
            src={esfinge}
            alt="A Esfinge, guardiã da página, emergindo de uma mancha de Rorschach colorida e simétrica, sob um grande símbolo Ψ dourado e brilhante"
            className="sphinx-rise relative h-24 w-full rounded-[24px] object-cover object-[50%_30%] shadow-2xl ring-4 ring-[#e8c766]/80 sm:h-44"
          />
        </div>

        <div className="relative z-10 px-6 pb-6 pt-4 sm:px-12">
          {/* Bloco do título centralizado, em eixo com a Esfinge acima */}
          <div className="text-center">
            <p className="inline-block rounded-full bg-[#e8c766] px-3.5 py-1 text-xs font-bold uppercase tracking-wide text-[#2a1a05]">
              {unlocked ? "Portal aberto — bora estudar!" : "Missão: refletir antes de repetir"}
            </p>
            <h1 className="mt-2.5 text-3xl font-black uppercase leading-[0.95] tracking-tight sm:text-5xl">
              Quem és
              <br />
              <span className="text-[#e8c766]">tu?</span>
            </h1>
          </div>

          <div className="relative mt-4 rounded-2xl rounded-tl-sm bg-white p-3.5 text-[#221c33] shadow-md sm:p-4">
            <p className="leading-snug sm:leading-relaxed sm:text-lg">
              <strong>Alto lá, viajante! 🐾 Eu sou a Esfinge</strong>, guardiã desta página. Minha pergunta é a
              mais antiga da Psicologia: <strong>quem és tu?</strong> Se és aluno, responde com{" "}
              <strong>o seu nome completo e o seu RA</strong>; se és professor, da coordenação ou um convidado,
              entra pela <strong>porta do visitante</strong>, com nome e função — sem senha, sem cadastro — e eu
              te levo à <strong>Sala dos Mestres</strong>, onde Freud, Jung e Lacan te esperam. Sem responder ao
              enigma… ninguém passa!
            </p>
          </div>

          {/* Identificação leve: só nome completo + RA */}
          <div id="identificacao" className="mt-4 scroll-mt-24 rounded-2xl bg-white/10 p-4 ring-1 ring-white/20">
            {identified ? (
              authorKind === "guest" ? (
                <p role="status" className="text-sm leading-relaxed sm:text-base">
                  ✅ <strong>A Esfinge aceitou a sua resposta, {studentName}.</strong> Você entrou como{" "}
                  <strong>visitante{guestRole ? ` — ${guestRole}` : ""}</strong>: vê todas as páginas e participa
                  das conversas (perguntas, sugestões e o Fórum) com o seu selo de visitante, sem pontuar — o
                  ranking é dos alunos. Agora escolha um mestre para abrir o portal.
                </p>
              ) : (
                <p role="status" className="text-sm leading-relaxed sm:text-base">
                  ✅ <strong>A Esfinge aceitou a sua resposta, {studentName}.</strong> Sua identificação (nome + RA)
                  vale para esta visita — e o seu RA <strong>nunca</strong> aparece no mural: ele fica guardado só
                  para a conferência do Prof. Bene. Agora escolha um mestre para abrir o portal.
                </p>
              )
            ) : (
              <form onSubmit={handleIdentify}>
                <p className="text-sm font-bold uppercase tracking-wide text-[#e8c766]">
                  Passo 1 · O enigma da Esfinge: quem és tu?
                </p>
                {/* As DUAS PORTAS: aluno (nome + RA) ou visitante (nome +
                    função). Quem escolhe a porta diz como participa: o
                    aluno pontua; o visitante conversa, sem pontuar. */}
                <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Escolha a sua porta de entrada">
                  <button
                    type="button"
                    aria-pressed={idDoor === "student"}
                    onClick={() => {
                      setIdDoor("student");
                      setIdError("");
                    }}
                    className={`rounded-full px-4 py-2 text-sm font-bold ring-2 transition-colors ${
                      idDoor === "student"
                        ? "bg-[#e8c766] text-[#2a1a05] ring-[#e8c766]"
                        : "bg-white/10 text-white ring-white/25 hover:bg-white/20"
                    }`}
                  >
                    🎓 Sou aluno
                  </button>
                  <button
                    type="button"
                    aria-pressed={idDoor === "guest"}
                    onClick={() => {
                      setIdDoor("guest");
                      setIdError("");
                    }}
                    className={`rounded-full px-4 py-2 text-sm font-bold ring-2 transition-colors ${
                      idDoor === "guest"
                        ? "bg-[#e8c766] text-[#2a1a05] ring-[#e8c766]"
                        : "bg-white/10 text-white ring-white/25 hover:bg-white/20"
                    }`}
                  >
                    👋 Sou visitante
                  </button>
                </div>
                {/* Nome e RA (ou função) lado a lado também no celular: os
                    dois campos do enigma cabem na primeira tela, sem rolar. */}
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="id-nome" className="text-sm font-semibold">
                      Nome completo
                    </label>
                    <input
                      {...FIELDS.submitQuestion.studentName}
                      id="id-nome"
                      value={idName}
                      onChange={(event) => setIdName(event.target.value)}
                      placeholder="Seu nome e sobrenome"
                      autoComplete="name"
                      className="mt-1 w-full rounded-xl border border-white/30 bg-white px-3 py-2.5 text-[#221c33]"
                    />
                  </div>
                  {idDoor === "student" ? (
                    <div>
                      <label htmlFor="id-ra" className="text-sm font-semibold">
                        RA (registro acadêmico)
                      </label>
                      <input
                        {...FIELDS.submitQuestion.studentRa}
                        id="id-ra"
                        value={idRa}
                        onChange={(event) => setIdRa(event.target.value)}
                        placeholder="Seu número de RA"
                        inputMode="numeric"
                        className="mt-1 w-full rounded-xl border border-white/30 bg-white px-3 py-2.5 text-[#221c33]"
                      />
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="id-funcao" className="text-sm font-semibold">
                        Sua função
                      </label>
                      <select
                        id="id-funcao"
                        value={idRole}
                        onChange={(event) => setIdRole(event.target.value)}
                        className="mt-1 w-full rounded-xl border border-white/30 bg-white px-3 py-2.5 text-[#221c33]"
                      >
                        <option value="">Escolha…</option>
                        {GUEST_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                {idError && (
                  <p role="alert" className="mt-3 text-sm font-semibold text-[#fecaca]">
                    {idError}
                  </p>
                )}
                <button
                  type="submit"
                  className="portal-pulse mt-4 block w-full rounded-full bg-[#e8c766] px-6 py-3 text-base font-black uppercase tracking-wide text-[#2a1a05] shadow-lg sm:mx-auto sm:w-auto"
                >
                  Responder à Esfinge e entrar →
                </button>
                {idDoor === "student" ? (
                  <p className="mt-3 text-xs leading-relaxed text-[#d9d2f5]">
                    Só isso — sem senha e sem cadastro. O RA é dado de identificação: ele <strong>nunca</strong>{" "}
                    aparece no mural nem junto às perguntas publicadas (lá vai só o seu nome); fica guardado apenas
                    para o Prof. Bene conferir na moderação, com a lista oficial da turma.
                  </p>
                ) : (
                  <p className="mt-3 text-xs leading-relaxed text-[#d9d2f5]">
                    Visitante não precisa de RA: você vê <strong>todas</strong> as páginas e pode participar das
                    conversas — Perguntar à Esfinge, Fala viajante e o Fórum — sempre com o selo{" "}
                    <strong>VISITANTE</strong> ao lado do seu nome e da sua função, e <strong>sem pontuar</strong>:
                    o ranking e as notas são dos alunos da turma.
                  </p>
                )}
              </form>
            )}
          </div>

          {/* Spoiler da matéria — depois do formulário, para o enigma
              (título + nome + RA) caber inteiro na primeira tela. */}
          <p className="mt-4 text-sm font-medium leading-relaxed text-[#e9d5ff]">
            🧊 Spoiler da matéria: o que a gente enxerga é só a ponta do iceberg — o resto é inconsciente. É ele
            que a gente vai estudar aqui.
          </p>

          {/* Guardiões do portal */}
          <p className="mt-6 text-center text-xs font-bold uppercase tracking-[0.18em] text-[#b7a8e8]">
            {identified
              ? "Passo 2 · Os guardiões da porta — toque em um para entrar com ele"
              : "Os guardiões da porta — Freud, Jung e Lacan te esperam na Sala"}
          </p>
          <div className="mt-2.5 flex flex-wrap justify-center gap-3">
            {GUARDIANS.map((guardian) => {
              const isChosen = chosenMaster === guardian.name;
              const guardianTheme = MASTER_ENCOUNTER[guardian.name];
              return (
                <button
                  key={guardian.name}
                  type="button"
                  onClick={() => onChooseMaster(guardian.name)}
                  aria-label={`Entrar na Sala com ${guardian.name} e abrir o portal`}
                  style={
                    isChosen && guardianTheme
                      ? { backgroundColor: guardianTheme.accent, color: "#ffffff", boxShadow: `0 0 0 2px ${guardianTheme.accent2}` }
                      : undefined
                  }
                  className={`group flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-4 text-left ring-2 transition-colors ${
                    isChosen
                      ? "bg-[#e8c766] text-[#2a1a05] ring-[#e8c766]"
                      : "bg-white/10 text-white ring-white/25 hover:bg-white/20"
                  }`}
                >
                  <img
                    src={guardian.image}
                    alt={guardian.alt}
                    style={{ objectPosition: guardian.objectPosition }}
                    className="floaty h-10 w-10 rounded-full object-cover ring-2 ring-white/40"
                  />
                  <span className="text-sm font-bold leading-tight">
                    {guardian.name}
                    <span className={`block text-[11px] font-semibold ${isChosen ? "text-white/85" : "text-[#b7a8e8]"}`}>
                      {isChosen ? "Você entrou com ele ✓" : "Guardião do portal"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Jornada em 3 passos */}
          <ol className="mt-6 grid gap-2 text-sm sm:grid-cols-3">
            <li className={`rounded-xl px-3.5 py-2.5 font-semibold ${identified ? "bg-[#22c55e]/25 text-[#bbf7d0]" : "bg-white/10 text-white"}`}>
              1 · O enigma da Esfinge (aluno: nome + RA · visitante: nome + função) {identified ? "✓" : "— você está aqui"}
            </li>
            <li className={`rounded-xl px-3.5 py-2.5 font-semibold ${chosenMaster ? "bg-[#22c55e]/25 text-[#bbf7d0]" : identified ? "bg-white/10 text-white" : "bg-white/5 text-[#b7a8e8]"}`}>
              2 · Sala dos Mestres {chosenMaster ? "✓" : identified ? "— escolha um mestre" : "🔒"}
            </li>
            <li className={`rounded-xl px-3.5 py-2.5 font-semibold ${unlocked ? "bg-white/10 text-white" : "bg-white/5 text-[#b7a8e8]"}`}>
              3 · Mural, perguntas e Biblioteca {unlocked ? "" : "🔒"}
            </li>
          </ol>

          {unlocked ? (
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={onGoMural}
                className="rounded-full bg-[#e8c766] px-6 py-3 text-base font-bold text-[#2a1a05] shadow-lg"
              >
                Ir para o Mural →
              </button>
              <button
                type="button"
                onClick={onAsk}
                className="rounded-full bg-white px-6 py-3 text-base font-bold text-[#3b1d8f] shadow-lg"
              >
                Fazer minha pergunta
              </button>
            </div>
          ) : identified ? (
            <button
              type="button"
              onClick={onEnterSala}
              className="portal-pulse mt-6 block w-full rounded-full bg-[#e8c766] px-6 py-3.5 text-base font-black uppercase tracking-wide text-[#2a1a05] shadow-lg sm:mx-auto sm:w-auto"
            >
              Ir para a Sala e escolher um mestre →
            </button>
          ) : (
            <button
              type="button"
              onClick={scrollToIdentify}
              className="mt-6 block w-full rounded-full bg-white/10 px-6 py-3 text-base font-bold text-white ring-1 ring-white/30 sm:mx-auto sm:w-auto"
            >
              ↑ Me identificar para entrar
            </button>
          )}

          <p className="mt-4 text-sm leading-relaxed text-[#d9d2f5]">
            Como funciona depois do portal: sua dúvida passa pela moderação do Prof. Bene, a Esfinge responde em
            lote e a resposta fica no mural, para toda a turma consultar. A dúvida de um ensina todos.
          </p>
        </div>
      </div>
    </header>
  );
}

/* ---------------- Mural público ---------------- */

function Mural() {
  const queryClient = useQueryClient();
  const answered = useQuery({ queryKey: ["answered"], queryFn: () => api.listAnswered({ limit: 100 }) });
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const all = answered.data?.questions ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.body.toLowerCase().includes(q) ||
        (item.answer ?? "").toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.studentName.toLowerCase().includes(q),
    );
  }, [answered.data, search]);

  return (
    <section aria-label="Mural de dúvidas respondidas" className="mt-4">
      <label htmlFor="busca" className="text-sm font-medium text-[var(--dim)]">
        Buscar nas dúvidas já respondidas
      </label>
      <input
        id="busca"
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Ex.: inconsciente, liberdade, Sartre…"
        className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5"
      />

      {answered.isPending && <p className="mt-6 text-[var(--dim)]">Carregando o mural…</p>}
      {answered.error && (
        <div className="mt-6">
          <p className="text-[var(--dim)]">Não consegui carregar o mural agora.</p>
          <button
            type="button"
            className="mt-2 rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
            onClick={() => queryClient.invalidateQueries({ queryKey: ["answered"] })}
          >
            Tentar de novo
          </button>
        </div>
      )}
      {answered.data && filtered.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          {search.trim() ? (
            <p className="text-[var(--dim)]">
              Nenhuma dúvida respondida combina com “{search.trim()}”. Que tal deixar essa pergunta para a Esfinge?
            </p>
          ) : (
            <>
              <p className="font-[family-name:var(--font-display)] text-lg font-semibold">O mural está esperando a primeira dúvida</p>
              <p className="mt-2 text-[var(--dim)]">
                Quando um aluno pergunta e a resposta é publicada, ela aparece aqui — e fica para toda a turma
                consultar. Seja a primeira pessoa a perguntar!
              </p>
            </>
          )}
        </div>
      )}
      <div className="mt-5 flex flex-col gap-4">
        {filtered.map((q) => (
          <AnsweredCard key={q.id} question={q} />
        ))}
      </div>
    </section>
  );
}

function AnsweredCard({ question }: { question: Question }) {
  return (
    <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
        {/* No mural público aparece só o nome — o RA nunca é exibido aqui.
            Pergunta de visitante ganha o selo e a função ao lado do nome. */}
        <span className="font-medium text-[var(--text)]">{question.studentName}</span>
        {question.authorKind === "guest" && (
          <span className="rounded-full bg-[var(--gold-bg)] px-2.5 py-0.5 font-bold text-[var(--gold)]">
            Visitante{question.guestRole ? ` · ${question.guestRole}` : ""}
          </span>
        )}
        {question.topic && (
          <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-0.5 font-medium text-[var(--accent)]">
            {question.topic}
          </span>
        )}
        <span className="ml-auto rounded-full bg-[var(--gold-bg)] px-2.5 py-0.5 font-semibold text-[var(--gold)]">
          Respondida
        </span>
      </div>
      <h3 className="mt-3 font-[family-name:var(--font-display)] text-lg font-semibold leading-snug">
        {question.body}
      </h3>
      <div className="mt-3 border-t border-[var(--border)] pt-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">Resposta da Esfinge</p>
        <p className="mt-1 whitespace-pre-wrap leading-relaxed">{question.answer}</p>
        {question.answeredAt && (
          <p className="mt-2 text-xs text-[var(--dim)]">Publicada em {formatDate(question.answeredAt)}</p>
        )}
      </div>
    </article>
  );
}

/* ---------------- Formulário do aluno ---------------- */

function AskForm({
  initialName,
  initialRa,
  authorKind,
  guestRole,
  onSent,
}: {
  initialName: string;
  initialRa: string;
  authorKind: AuthorKind;
  guestRole: string;
  onSent: () => void;
}) {
  const queryClient = useQueryClient();
  // Nome já vem preenchido da identificação da porta; o RA também vem de lá
  // e segue junto, em silêncio, só para a conferência do professor — ele não
  // é exibido neste formulário nem aparecerá no mural.
  const [name, setName] = useState(initialName);
  const [topic, setTopic] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = useMutation({
    mutationFn: async () =>
      await api.submitQuestion({
        studentName: name.trim(),
        studentRa: authorKind === "guest" ? "" : initialRa.trim(),
        authorKind,
        guestRole: authorKind === "guest" ? (guestRole as GuestRole) : undefined,
        topic: topic.trim(),
        body: body.trim(),
      }),
    onSuccess: () => {
      setSent(true);
      setTopic("");
      setBody("");
      queryClient.invalidateQueries({ queryKey: ["pending"] });
      queryClient.invalidateQueries({ queryKey: ["report"] });
    },
    onError: (err) => setError(`Não consegui enviar a sua dúvida. ${err instanceof Error ? err.message : ""}`),
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!name.trim()) return setError("Escreva o seu nome completo — a Esfinge quer saber quem está falando com ela.");
    if (authorKind === "student" && !initialRa.trim())
      return setError("Sua identificação (nome + RA) se perdeu — volte ao portal e entre de novo.");
    if (authorKind === "guest" && !guestRole)
      return setError("Sua identificação de visitante se perdeu — volte ao portal e entre de novo pela porta do visitante.");
    if (body.trim().length < 3) return setError("Escreva a sua dúvida com um pouquinho mais de detalhe.");
    submit.mutate();
  }

  if (sent) {
    return (
      <section aria-label="Pergunta enviada" className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <p className="font-[family-name:var(--font-display)] text-xl font-semibold">A Esfinge recebeu a sua dúvida! 🐾</p>
        <p className="mx-auto mt-2 max-w-md text-[var(--dim)]">
          Ela entrou na fila de moderação do Prof. Bene. Quando a Esfinge responder e a resposta for publicada, ela
          aparece no mural para toda a turma.
        </p>
        <button
          type="button"
          onClick={onSent}
          className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2.5 font-medium text-[var(--on-accent)]"
        >
          Ver o mural
        </button>
      </section>
    );
  }

  return (
    <section aria-label="Fazer uma pergunta à Esfinge" className="mt-4">
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm"
      >
        <div>
          <label htmlFor="nome" className="text-sm font-medium">
            Seu nome completo <span className="font-normal text-[var(--dim)]">(já preenchido da sua identificação na porta)</span>
          </label>
          <input
            {...FIELDS.submitQuestion.studentName}
            id="nome"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Seu nome e sobrenome"
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
          />
          {authorKind === "guest" ? (
            <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
              Você entrou como <strong>visitante{guestRole ? ` (${guestRole})` : ""}</strong>. A sua pergunta chega
              à moderação com o selo CONVIDADO e, quando a resposta for publicada, o mural mostra o selo{" "}
              <strong>Visitante</strong> ao lado do seu nome e da sua função.
            </p>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
              Você se identificou com nome + RA na entrada. O RA acompanha a sua pergunta apenas para a conferência
              do Prof. Bene na moderação — ele <strong>nunca</strong> aparece no mural; lá, só o seu nome.
            </p>
          )}
        </div>
        <div className="mt-4">
          <label htmlFor="tema" className="text-sm font-medium">
            Tema <span className="font-normal text-[var(--dim)]">(opcional — ajuda a turma a encontrar depois)</span>
          </label>
          <input
            {...FIELDS.submitQuestion.topic}
            id="tema"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="Ex.: Inconsciente"
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {TOPIC_SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setTopic(suggestion)}
                className="rounded-full bg-[var(--surface-alt)] px-3 py-1 text-xs font-medium text-[var(--accent)]"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4">
          <label htmlFor="duvida" className="text-sm font-medium">
            Sua dúvida
          </label>
          <textarea
            {...FIELDS.submitQuestion.body}
            id="duvida"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={4}
            placeholder="Escreva do seu jeito — dúvida boa é dúvida honesta."
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
          />
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm font-medium text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={submit.isPending}
          className="mt-4 w-full rounded-full bg-[var(--accent)] px-5 py-3 font-medium text-[var(--on-accent)] disabled:opacity-60 sm:w-auto"
        >
          {submit.isPending ? "Enviando…" : "Enviar para a Esfinge"}
        </button>
        <p className="mt-3 text-xs text-[var(--dim)]">
          A sua pergunta não aparece na hora: ela passa pela moderação do Prof. Bene e só é publicada junto com a
          resposta.
        </p>
      </form>
    </section>
  );
}

/* ---------------- Sala dos Mestres da Psicologia ---------------- */

const MASTERS = [
  {
    name: "Freud",
    fullName: "Sigmund Freud (1856–1939)",
    image: mestreFreud,
    objectPosition: "50% 15%",
    alt: "Ilustração em aquarela do personagem inspirado em Freud, sentado em uma poltrona roxa, entre livros",
    animation: "floaty",
    signature: "“Nem tudo o que você esquece desapareceu — às vezes, só foi empurrado para debaixo do tapete da mente.”",
    exampleQuestion: "Professor, o que é esse tal de inconsciente que vive aparecendo nas aulas?",
    exampleAnswer:
      "Imagine a mente como um iceberg: a pontinha que aparece acima da água é o que você sabe de si. Embaixo, imenso e escondido, está o inconsciente — desejos, lembranças e conflitos que foram recalcados porque incomodavam. Eles não somem: escapam em sonhos, em atos falhos (trocar um nome, esquecer um compromisso) e até em sintomas. Escutar esses escapes é o caminho da psicanálise.",
  },
  {
    name: "Jung",
    fullName: "Carl Gustav Jung (1875–1961)",
    image: mestreJung,
    objectPosition: "50% 38%",
    alt: "Ilustração em aquarela do personagem inspirado em Jung, de óculos redondos, com uma mandala e a lua ao fundo",
    animation: "floaty-slow",
    signature: "“Você não é só a sua história: há imagens antigas, de toda a humanidade, morando dentro de você.”",
    exampleQuestion: "Por que heróis de culturas tão diferentes contam histórias tão parecidas?",
    exampleAnswer:
      "Porque, além do inconsciente pessoal, existe um inconsciente coletivo — um reservatório de imagens primordiais, os arquétipos, herdado por toda a humanidade. O Herói, a Grande Mãe, o Sábio, a Sombra: são moldes que cada cultura veste com roupas próprias. Por isso um mito grego e uma lenda oriental podem contar, no fundo, a mesma jornada da alma.",
  },
  {
    name: "Lacan",
    fullName: "Jacques Lacan (1901–1981)",
    image: mestreLacan,
    objectPosition: "50% 32%",
    alt: "Ilustração em aquarela do personagem inspirado em Lacan, diante de um espelho dourado cercado de balões de fala vazios",
    animation: "floaty",
    signature: "“Você se descobre falando — e, sem perceber, é a linguagem que fala você.”",
    exampleQuestion: "Por que Lacan diz que o inconsciente é estruturado como uma linguagem?",
    exampleAnswer:
      "Porque o inconsciente funciona como as palavras: por deslocamentos e trocas de sentido, como nas metáforas e nos trocadilhos. Antes mesmo de nascer, você já era falado pelos outros — seu nome, as expectativas da família. Ao aprender a falar, você entra numa ordem de símbolos que te antecede: é a linguagem que organiza o seu desejo, e não o contrário. Por isso, na clínica lacaniana, escuta-se a palavra com tanta atenção.",
  },
] as const;

function SalaDosMestres({
  unlocked,
  identified,
  studentName,
  authorKind,
  guestRole,
  chosenMaster,
  lockedHint,
  onChooseMaster,
  onGoMural,
  onAsk,
}: {
  unlocked: boolean;
  identified: boolean;
  studentName: string;
  authorKind: AuthorKind;
  guestRole: string;
  chosenMaster: string | null;
  lockedHint: boolean;
  onChooseMaster: (name: string) => void;
  onGoMural: () => void;
  onAsk: () => void;
}) {
  const firstName = studentName.trim().split(/\s+/)[0] ?? "";
  const chosenTheme = chosenMaster ? MASTER_ENCOUNTER[chosenMaster] : undefined;
  return (
    <section id="sala-dos-mestres" aria-label="Sala dos Mestres da Psicologia" className="mt-4 scroll-mt-24">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
        <p className="inline-block rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[var(--on-accent)]">
          Página 2 · A porta de entrada
        </p>
        <h2 className="mt-3 font-[family-name:var(--font-display)] text-2xl font-semibold">Sala dos Mestres da Psicologia</h2>
        <p className="mt-2 leading-relaxed text-[var(--dim)]">
          {identified ? (
            <>
              <strong>Oi, {firstName}!</strong>{" "}
              {authorKind === "guest" ? (
                <>
                  Você entrou pela porta do visitante{guestRole ? ` (${guestRole})` : ""} e caiu aqui — é a regra
                  da casa do Prof. Bene: <strong>sem passar pela Sala, não entra</strong>.{" "}
                </>
              ) : (
                <>
                  Sua identificação (nome completo + RA) abriu a porta e você caiu aqui — é a regra da casa do
                  Prof. Bene: <strong>sem passar pela Sala, não entra</strong>.{" "}
                </>
              )}
            </>
          ) : (
            <>
              Quem vira a Página 1 cai aqui — é a regra da casa do Prof. Bene:{" "}
              <strong>sem passar pela Sala, não entra</strong>. Antes, na Página 1 · Portal da Esfinge,
              identifique-se — aluno com nome completo e RA; visitante com nome e função.{" "}
            </>
          )}
          Três mestres recebem você para estudar os fundamentos da psique, cada um do seu jeito. Escolha um deles
          para entrar — e o Mural e o Perguntar à Esfinge se abrem para você nesta visita.
        </p>
        <p className="mt-3 inline-block rounded-full bg-[var(--gold-bg)] px-3.5 py-1.5 text-sm font-semibold text-[var(--gold)]">
          Personagens de estudo, inspirados nas obras deles — não são os autores de verdade.
        </p>
        {lockedHint && !unlocked && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 dark:bg-red-950/40 dark:text-red-200">
            {!identified
              ? "🔒 Calma, aventureiro: as próximas páginas ainda estão trancadas. Primeiro volte à Página 1 · Portal da Esfinge e identifique-se (aluno: nome completo e RA; visitante: nome e função); depois escolha um mestre aqui."
              : "🔒 Calma, aventureiro: falta um toque — escolha um mestre aqui embaixo para abrir as próximas páginas."}
          </p>
        )}
        {unlocked && (
          <p role="status" className="mt-4 rounded-xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-800 dark:bg-green-950/40 dark:text-green-200">
            Portal aberto{chosenMaster ? ` — você entrou com ${chosenMaster}` : ""}! O Mural e o Perguntar à Esfinge
            estão liberados nesta visita. Boa jornada 🌀
          </p>
        )}
        {/* A MISSÃO fica com o viajante depois do encontro: ela mora aqui,
            na cor do guardião, para ele se lembrar dela durante a visita. */}
        {unlocked && chosenTheme && (
          <p
            className="mt-3 rounded-xl px-4 py-3 text-sm font-bold"
            style={{
              backgroundColor: chosenTheme.soft,
              color: chosenTheme.accent,
              borderLeft: `4px solid ${chosenTheme.accent}`,
            }}
          >
            ✦ {chosenTheme.mission}
          </p>
        )}
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-3">
        {MASTERS.map((master) => {
          const isChosen = chosenMaster === master.name;
          const theme = MASTER_ENCOUNTER[master.name];
          return (
            <article
              key={master.name}
              style={
                isChosen && theme
                  ? { boxShadow: `0 0 0 4px ${theme.accent}, 0 12px 28px ${theme.accent}30` }
                  : undefined
              }
              className={`flex flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-sm ${
                isChosen ? "" : "border border-[var(--border)]"
              }`}
            >
              <img
                src={master.image}
                alt={master.alt}
                style={{ objectPosition: master.objectPosition }}
                className={`${master.animation} h-72 w-full object-cover sm:h-80`}
              />
              <div className="flex flex-1 flex-col p-5">
                <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">{master.name}</h3>
                <p className="text-xs text-[var(--dim)]">{master.fullName}</p>
                <blockquote className="mt-3 border-l-2 border-[var(--accent)] pl-3 italic leading-relaxed text-[var(--text)]">
                  {master.signature}
                </blockquote>
                <div className="mt-4 rounded-xl bg-[var(--surface-alt)] p-3.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Um aluno perguntou</p>
                  <p className="mt-1 font-medium leading-snug">“{master.exampleQuestion}”</p>
                  <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                    {master.name} responde (na perspectiva dele)
                  </p>
                  <p className="mt-1 text-sm leading-relaxed">{master.exampleAnswer}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onChooseMaster(master.name)}
                  aria-label={`Entrar com ${master.name} e liberar o Mural e o Perguntar`}
                  style={isChosen && theme ? { backgroundColor: theme.accent, color: "#ffffff" } : undefined}
                  className={`mt-4 w-full rounded-full px-5 py-3 font-bold ${
                    isChosen
                      ? "bg-[#e8c766] text-[#2a1a05]"
                      : "bg-[var(--accent)] text-[var(--on-accent)]"
                  }`}
                >
                  {isChosen ? `✓ Você entrou com ${master.name}` : `Entrar com ${master.name} →`}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {unlocked ? (
        <div className="mt-5 flex flex-col gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:flex-row sm:items-center">
          <p className="font-semibold sm:mr-auto">Portal aberto! Para onde você vai agora?</p>
          <button
            type="button"
            onClick={onGoMural}
            className="rounded-full bg-[var(--surface-alt)] px-5 py-2.5 font-medium text-[var(--accent)]"
          >
            Ver o Mural de dúvidas
          </button>
          <button
            type="button"
            onClick={onAsk}
            style={chosenTheme ? { backgroundColor: chosenTheme.accent, color: "#ffffff" } : undefined}
            className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-medium text-[var(--on-accent)]"
          >
            Fazer minha pergunta
          </button>
        </div>
      ) : (
        <p className="mt-4 text-sm text-[var(--dim)]">
          Leu um mestre e escolheu o seu? O botão dele abre o portal — aí é só seguir para o mural ou deixar a sua
          dúvida de verdade para a Esfinge.
        </p>
      )}
    </section>
  );
}

/* ---------------- O ENCONTRO com o guardião ----------------
   Camada breve (~2–3s) que celebra o clique no mestre: o retrato ganha
   destaque, a fala dele é digitada letra a letra, e a missão aparece logo
   abaixo, na cor dele. O portal JÁ destravou no clique — esta camada não
   segura ninguém: some sozinha ao fim da fala, com um toque em qualquer
   lugar, com Esc ou pelo botão Continuar. Com prefers-reduced-motion, a
   fala aparece inteira de uma vez, sem digitação nem animação. */
function EncounterOverlay({ masterName, onDismiss }: { masterName: string; onDismiss: () => void }) {
  const master = MASTERS.find((m) => m.name === masterName);
  const encounter = MASTER_ENCOUNTER[masterName];
  const speech = encounter?.speech ?? "";
  const [reducedMotion] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [typed, setTyped] = useState("");
  // Ref estável para o dismiss: os timers da fala não recomeçam se o pai
  // renderizar de novo enquanto o encontro está na tela.
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!encounter) {
      dismissRef.current();
      return;
    }
    if (reducedMotion) {
      setTyped(speech);
      return;
    }
    let i = 0;
    const interval = window.setInterval(() => {
      i += 1;
      setTyped(speech.slice(0, i));
      if (i >= speech.length) window.clearInterval(interval);
    }, 14);
    return () => window.clearInterval(interval);
  }, [encounter, speech, reducedMotion, dismissRef]);
  // SEM dispensa automática e sem atalhos de saída (nem clique no fundo,
  // nem Escape): a fala do guardião fica na tela o tempo que o aluno
  // quiser — ela só sai pelo botão "Continuar". Decisão do Prof. Bene:
  // do jeito antigo, a camada passava e fechava rápido demais e o aluno
  // nem via o encontro. O portal, como sempre, já destravou no clique.

  if (!master || !encounter) return null;
  const typing = typed.length < speech.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#150826]/70 p-4 pb-safe backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={`Encontro com ${master.name}, o teu guardião`}
    >
      <div
        className="encounter-in w-full max-w-md overflow-hidden rounded-[24px] bg-[var(--surface)] text-[var(--text)] shadow-2xl"
        style={{ borderTop: `5px solid ${encounter.accent}` }}
      >
        <div className="flex flex-col items-center px-6 pb-6 pt-6 text-center">
          <img
            src={master.image}
            alt={master.alt}
            style={{
              objectPosition: master.objectPosition,
              boxShadow: `0 0 0 4px ${encounter.accent}, 0 0 0 9px ${encounter.accent2}55`,
            }}
            className="encounter-portrait h-28 w-28 rounded-full object-cover"
          />
          <p
            className="mt-4 text-xs font-black uppercase tracking-[0.22em]"
            style={{ color: encounter.accent }}
          >
            {master.name} fala contigo
          </p>
          {/* A fala inteira fica acessível de uma vez (sr-only); na tela ela
              é digitada letra a letra, como quem fala ao viajante. */}
          <span className="sr-only">{speech}</span>
          <blockquote aria-hidden="true" className="mt-2 min-h-[5.5rem] font-[family-name:var(--font-display)] text-xl font-semibold leading-snug">
            “{typed}”
            {typing && <span className="encounter-caret" aria-hidden="true">▍</span>}
          </blockquote>
          <p
            className="mt-3 w-full rounded-xl px-4 py-3 text-sm font-bold leading-relaxed"
            style={{ backgroundColor: encounter.soft, color: encounter.accent }}
          >
            ✦ {encounter.mission}
          </p>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={`Continuar — entrar com ${master.name}`}
            className="mt-5 w-full rounded-full px-6 py-3 text-base font-bold text-white sm:w-auto"
            style={{ backgroundColor: encounter.accent }}
          >
            Continuar →
          </button>
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            O portal já está aberto ✓ — a fala fica aqui o tempo que você quiser; quando estiver pronto, toque em Continuar.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ---------------- SKEPSIS: regras, dúvidas e macetes ---------------- */

const SKEPSIS_RULES = [
  "São 32 cartas, em sequência: você joga a carta da vez, na ordem da jornada.",
  "Cada carta se destrava escrevendo a Reflexão da carta atual — reflexão aprovada, próxima carta liberada.",
  "O ritmo da disciplina é de 2 cartas por semana.",
  "No fim, sprint final livre: as cartas 25–32 ficam abertas para você correr atrás.",
  "Venceu uma carta? Libera o infográfico dela em PDF, para baixar e guardar.",
  "Completou as 32? Você ganha o conjunto completo dos infográficos — e a Carta Secreta.",
] as const;

const SKEPSIS_FAQ = [
  {
    q: "Esqueci minha senha da arena. E agora?",
    a: "Sem pânico: existe o código de resgate do Mestre. Peça ao Prof. Bene — ele gera o resgate para você voltar ao jogo sem perder suas cartas.",
  },
  {
    q: "Minha Reflexão não destravou a próxima carta. O que pode ter faltado?",
    a: "Geralmente é uma de três coisas: faltou um exemplo da sua vida real logo de cara; a explicação não conversou com a citação da carta (usando as palavras dela); ou o texto ficou genérico, sem a sua voz. Dá uma olhada nos Macetes aqui embaixo e use a segunda chance do Mind Reveal.",
  },
  {
    q: "Os pontos da arena viram nota?",
    a: "Não — os pontos são só do jogo (ranking, ligas, duelos). A nota vem das cartas vencidas: é a fórmula da Resenha, cartas vencidas ÷ 32 × 10.",
  },
  {
    q: "Posso adiantar várias cartas de uma vez?",
    a: "No ritmo normal, são 2 cartas por semana, no passo da disciplina. A exceção é o sprint final: as cartas 25–32 ficam livres para quem quiser (ou precisar) correr.",
  },
] as const;

const SKEPSIS_TIPS = [
  {
    title: "Comece com um exemplo da vida real",
    text: "Antes da teoria, conte uma cena sua: algo que aconteceu com você e que conversa com a carta. Exemplo concreto na abertura é o que separa a Reflexão forte da resposta rasa.",
  },
  {
    title: "Converse com a citação da carta",
    text: "Pegue as palavras do filósofo e responda a elas com as suas: concorde, discorde, complete. A explicação precisa dialogar com o trecho — não basta repetir o tema da carta.",
  },
  {
    title: "Escreva em primeira pessoa, com voz própria",
    text: "“Eu acho”, “na minha vida isso aparece quando…” — a Reflexão é o seu pensamento, não um resumo da internet. Voz própria é critério, não enfeite.",
  },
  {
    title: "Resposta rasa não destrava — e tudo bem",
    text: "Se a carta não abrir, não é punição: é convite. O Mind Reveal dá a segunda chance de explicar melhor, com as suas palavras, o que faltou — e a carta pode liberar.",
  },
  {
    title: "Texto de IA colado é furada",
    text: "Sinais fortes de texto gerado por IA são sinalizados ao Mestre, e a palavra final é sempre a dele. Escrever do seu jeito é mais rápido do que tentar disfarçar.",
  },
] as const;

/* Vitrine das 32 capas (serviço de sexta, 18/12/2026 — v1.1.0): a trilha
   completa dos infográficos, em sequência 01→32, SELADA. As imagens já
   nascem veladas (o desfoque está gravado no arquivo, não é filtro de
   tela): são promessa, não destrave — quem vence a carta na arena é que
   revela a capa e baixa o PDF. O destrave pessoal, capa a capa com o
   progresso do aluno, só existe dentro da arena; aqui a Esfinge apenas
   mostra o caminho inteiro, para dar vontade de atravessar. */
const CARD_COVERS: { cover: string; title: string }[] = [
  { cover: capa01, title: "Mito e Filosofia" },
  { cover: capa02, title: "Pré-Socráticos" },
  { cover: capa03, title: "Sócrates" },
  { cover: capa04, title: "Platão" },
  { cover: capa05, title: "Aristóteles" },
  { cover: capa06, title: "Filosofia Helenística" },
  { cover: capa07, title: "Filosofia em Roma" },
  { cover: capa08, title: "Patrística" },
  { cover: capa09, title: "Fé e Razão" },
  { cover: capa10, title: "Filosofia Árabe e Judaica" },
  { cover: capa11, title: "Escolástica" },
  { cover: capa12, title: "Renascimento" },
  { cover: capa13, title: "Racionalismo" },
  { cover: capa14, title: "Empirismo" },
  { cover: capa15, title: "Iluminismo" },
  { cover: capa16, title: "Rousseau" },
  { cover: capa17, title: "Kant" },
  { cover: capa18, title: "Hegel" },
  { cover: capa19, title: "Schopenhauer" },
  { cover: capa20, title: "Marx" },
  { cover: capa21, title: "Positivismo" },
  { cover: capa22, title: "Nietzsche" },
  { cover: capa23, title: "Freud" },
  { cover: capa24, title: "Fenomenologia" },
  { cover: capa25, title: "Heidegger" },
  { cover: capa26, title: "Existencialismo" },
  { cover: capa27, title: "Beauvoir" },
  { cover: capa28, title: "Filosofia Analítica" },
  { cover: capa29, title: "Escola de Frankfurt" },
  { cover: capa30, title: "Estruturalismo" },
  { cover: capa31, title: "Filosofia da Ciência" },
  { cover: capa32, title: "Filosofia Contemporânea" },
];

function CoversShowcase() {
  return (
    <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
      <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">🗝️ A trilha das 32 capas</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
        Ao fim da jornada, 32 capas te esperam — uma para cada carta do SKEPSIS. Aqui elas dormem{" "}
        <strong className="text-[var(--text)]">seladas</strong>, como promessa: vença a carta na arena e a capa se
        revela — <strong className="text-[var(--text)]">o infográfico em PDF é seu</strong>, para baixar e guardar.
        E quem completa as 32 ainda recebe, das mãos do Mestre, a <strong className="text-[var(--text)]">Carta Secreta</strong>.
      </p>
      <ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {CARD_COVERS.map((card, index) => {
          const num = String(index + 1).padStart(2, "0");
          return (
            <li key={num} className="group">
              <div className="relative overflow-hidden rounded-xl border border-[var(--border)] shadow-sm">
                <img
                  src={card.cover}
                  alt={`Capa selada da Carta ${num} — ${card.title}`}
                  loading="lazy"
                  className="block aspect-[3/4] w-full object-cover"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/10"
                />
                <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-black tracking-widest text-[var(--gold)]">
                  {num} <span className="font-semibold text-white/70">/ 32</span>
                </span>
                <span
                  aria-hidden="true"
                  className="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-[13px]"
                >
                  🔒
                </span>
              </div>
              <p className="mt-1.5 text-center text-[13px] font-semibold leading-snug">
                Carta {num} · {card.title}
              </p>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 rounded-xl bg-[var(--surface-alt)] px-4 py-3 text-sm leading-relaxed">
        O destrave é pessoal e acontece <strong>só dentro da arena</strong>, carta a carta, no ritmo da sua
        jornada — aqui a Esfinge guarda a trilha inteira à vista, para ninguém esquecer aonde a estrada leva. Ψ
      </p>
    </div>
  );
}

function SkepsisSection() {
  return (
    <section aria-label="SKEPSIS — regras, dúvidas e macetes" className="mt-4">
      {/* Cabeçalho com a identidade DESTA página (Esfinge, Ψ, Psicologia) —
          a seção apenas informa sobre o jogo, sem copiar o visual da arena. */}
      <div className="relative overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] px-6 py-6 shadow-sm sm:px-8">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-3 -top-7 select-none font-[family-name:var(--font-display)] text-[120px] font-black leading-none text-[var(--gold)] opacity-20"
        >
          Ψ
        </span>
        <p className="text-xs font-black uppercase tracking-[0.25em] text-[var(--accent)]">
          Página 5 · A Esfinge explica o jogo
        </p>
        <h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-bold leading-tight">
          SKEPSIS — Regras, Dúvidas &amp; Macetes
        </h2>
        <p className="mt-2 max-w-xl leading-relaxed text-[var(--dim)]">
          O SKEPSIS — Filosofia em 32 Cartas — é o jogo que acompanha a disciplina. A Esfinge reuniu nesta página,
          com as palavras dela, tudo o que você precisa para jogar bem: como funciona, o que trava os jogadores e
          os macetes de quem vence carta atrás de carta.
        </p>
      </div>

      {/* Ranking da jornada: abre a página, logo depois do cabeçalho —
          é a corrida que o viajante vê antes de ler as regras. */}
      <JourneyRanking />

      {/* Vitrine das 32 capas seladas (v1.1.0): a trilha-promessa,
          logo depois do ranking e antes das regras. */}
      <CoversShowcase />

      {/* Bloco 1 — Regras */}
      <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
        <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">📜 Regras do jogo</h3>
        <ol className="mt-3 flex flex-col gap-2.5">
          {SKEPSIS_RULES.map((rule, index) => (
            <li key={rule} className="flex items-start gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-[var(--on-accent)]">
                {index + 1}
              </span>
              <span className="leading-relaxed">{rule}</span>
            </li>
          ))}
        </ol>
        <div className="mt-4 rounded-xl bg-[var(--gold-bg)] px-4 py-3.5 text-center">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--gold)]">A fórmula da Resenha</p>
          <p className="mt-1 font-[family-name:var(--font-display)] text-xl font-bold text-[var(--gold)]">
            Nota = cartas vencidas ÷ 32 × 10
          </p>
          <p className="mt-1 text-sm text-[var(--gold)]">Ex.: venceu 24 cartas? 24 ÷ 32 × 10 = 7,5.</p>
        </div>
      </div>

      {/* Bloco 2 — Dúvidas frequentes */}
      <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
        <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">❓ Dúvidas frequentes</h3>
        <div className="mt-3 flex flex-col gap-2.5">
          {SKEPSIS_FAQ.map((item) => (
            <details key={item.q} className="group rounded-xl bg-[var(--surface-alt)] px-4 py-3">
              <summary className="cursor-pointer font-semibold leading-snug">{item.q}</summary>
              <p className="mt-2 leading-relaxed text-[var(--dim)]">{item.a}</p>
            </details>
          ))}
        </div>
      </div>

      {/* Bloco 3 — Dicas e macetes */}
      <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
        <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">⚡ Dicas &amp; macetes — a Reflexão forte</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
          A Reflexão é o chefe de fase de cada carta. Estes cinco macetes são a diferença entre travar e destravar:
        </p>
        <div className="mt-3 flex flex-col gap-3">
          {SKEPSIS_TIPS.map((tip, index) => (
            <div key={tip.title} className="flex items-start gap-3">
              <span aria-hidden="true" className="mt-0.5 text-lg">
                {index === 4 ? "🚨" : "✦"}
              </span>
              <div>
                <p className="font-semibold leading-snug">{tip.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">{tip.text}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 rounded-xl bg-[var(--surface-alt)] px-4 py-3 text-sm leading-relaxed">
          Travou numa carta mesmo com os macetes? Deixe a dúvida na <strong>Página 4 · Perguntar à Esfinge</strong>{" "}
          — ela entra na fila da turma e a resposta vale para todos.
        </p>
      </div>
    </section>
  );
}

/* Bloco "Ranking da jornada": abre a página do jogo, logo depois do
   cabeçalho. Os viajantes que já estão na arena, vindos do endpoint
   público somente-leitura da arena (apelido, cartas vencidas e pontos —
   SÓ apelidos de jogador, nunca nomes reais). Cada viajante é uma barra
   de progresso de 1 a 32 cartas (a barra É a jornada), com um néon
   contido — halo dourado/violeta no preenchimento, mais forte no líder,
   e a ponta acesa como uma chama; os pontos ficam como número
   secundário. A arena dorme
   no plano gratuito: a primeira busca pode demorar, então o bloco mostra
   um aviso discreto enquanto acorda; se a busca falhar, o bloco some em
   silêncio — a página do jogo não depende dele para funcionar. */
const ARENA_LEADERBOARD_URL = "https://arena-filosofia-32-cartas.onrender.com/api/public/leaderboard";

type ArenaLeaderboardEntry = { username: string; points: number; cardsWon: number };

function JourneyRanking() {
  const leaderboard = useQuery({
    queryKey: ["arena-leaderboard"],
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ArenaLeaderboardEntry[]> => {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 90_000);
      try {
        const res = await fetch(ARENA_LEADERBOARD_URL, { signal: ctrl.signal });
        if (!res.ok) throw new Error(`arena respondeu ${res.status}`);
        const data = (await res.json()) as { leaderboard?: ArenaLeaderboardEntry[] };
        return Array.isArray(data.leaderboard) ? data.leaderboard : [];
      } finally {
        window.clearTimeout(timer);
      }
    },
  });

  if (leaderboard.isPending) {
    return (
      <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
        <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">🏆 Ranking da jornada</h3>
        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
          Acordando a arena e chamando os viajantes… ela pode demorar um pouco na primeira visita.
        </p>
      </div>
    );
  }
  if (leaderboard.isError || !leaderboard.data || leaderboard.data.length === 0) {
    return null;
  }
  const medals = ["🥇", "🥈", "🥉"];
  return (
    <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
      <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">🏆 Ranking da jornada</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
        Quem já atravessou mais cartas na arena — pelos apelidos de jogador, como manda o jogo. Cada barra é a
        travessia de um viajante, de 1 a 32 cartas. Que seja o teu nome aí em cima em breve, viajante.
      </p>
      <ol className="mt-3 flex flex-col gap-2.5">
        {leaderboard.data.map((entry, index) => {
          const cards = Math.min(32, Math.max(0, entry.cardsWon));
          const pct = (cards / 32) * 100;
          const complete = cards >= 32;
          const isLeader = index === 0;
          return (
            <li
              key={`${entry.username}-${index}`}
              className="rounded-xl bg-[var(--surface-alt)] px-4 py-3"
            >
              <div className="flex items-baseline gap-3">
                <span aria-hidden="true" className="w-7 shrink-0 text-center text-base font-bold">
                  {medals[index] ?? `${index + 1}.`}
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">{entry.username}</span>
                {complete && (
                  <span
                    className="shrink-0 text-xs font-bold text-[var(--gold)]"
                    style={{
                      textShadow:
                        "0 0 8px color-mix(in srgb, var(--gold) 75%, transparent), 0 0 2px color-mix(in srgb, var(--gold) 60%, transparent)",
                    }}
                  >
                    ✦ jornada completa
                  </span>
                )}
                <span className="shrink-0 text-sm font-semibold">
                  {cards} de 32 cartas
                </span>
                <span className="shrink-0 text-xs text-[var(--dim)]">{entry.points} pts</span>
              </div>
              {/* A barra acende como um néon contido: ao carregar, ela se
                  preenche até a posição do viajante (classe bar-fill, com
                  um atraso em cascata por posição); o preenchimento violeta→
                  dourado ganha um halo luminoso (mais intenso no líder) e a
                  ponta pulsa como uma chama — a luz no caminho do viajante,
                  piscando mais visível na barra do líder. A trilha não
                  corta o conteúdo para o halo respirar. */}
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={32}
                aria-valuenow={cards}
                aria-label={`${entry.username}: ${cards} de 32 cartas vencidas`}
                className="relative mt-2 h-2.5 rounded-full"
                style={{ backgroundColor: "var(--border)" }}
              >
                <div
                  className="bar-fill relative h-full rounded-full"
                  style={{
                    width: `${pct}%`,
                    animationDelay: `${Math.min(index, 8) * 80}ms`,
                    background: "linear-gradient(90deg, var(--accent), var(--gold))",
                    boxShadow: isLeader
                      ? "0 0 14px 2px color-mix(in srgb, var(--gold) 55%, transparent), 0 0 7px color-mix(in srgb, var(--accent) 50%, transparent)"
                      : "0 0 8px color-mix(in srgb, var(--gold) 45%, transparent), 0 0 4px color-mix(in srgb, var(--accent) 35%, transparent)",
                  }}
                >
                  {pct > 0 && (
                    <span
                      aria-hidden="true"
                      className={`absolute rounded-full ${isLeader ? "neon-tip-leader" : "neon-tip"}`}
                      style={{
                        right: 0,
                        top: "50%",
                        width: isLeader ? 12 : 10,
                        height: isLeader ? 12 : 10,
                        transform: "translate(50%, -50%)",
                        background:
                          "radial-gradient(circle, #fffbef 0%, var(--gold) 45%, transparent 72%)",
                        boxShadow: `0 0 ${isLeader ? 14 : 10}px ${isLeader ? 3 : 2}px color-mix(in srgb, var(--gold) 60%, transparent)`,
                      }}
                    />
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ---------------- Quem é o Prof. Bene ----------------
   Página de apresentação do professor: foto real dele (retrato em preto e
   branco fornecido por ele) e o mini currículo com os fatos verificados do
   Lattes atualizado por ele — sem nenhum cargo além dos que ele confirmou. */

function ProfessorSection({
  onAsk,
  isOwner,
  onEnterModeracao,
}: {
  onAsk: () => void;
  isOwner: boolean;
  onEnterModeracao: () => void;
}) {
  return (
    <section aria-label="Apresentação do professor — quem é o Prof. Bene" className="mt-4">
      <div className="relative overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] px-6 py-6 shadow-sm sm:px-8">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-3 -top-7 select-none font-[family-name:var(--font-display)] text-[120px] font-black leading-none text-[var(--gold)] opacity-20"
        >
          Ψ
        </span>
        <p className="text-xs font-black uppercase tracking-[0.25em] text-[var(--accent)]">
          Página 7 · A Esfinge apresenta
        </p>
        <h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-bold leading-tight">
          Quem é o Prof. Bene?
        </h2>
        <p className="mt-2 max-w-xl leading-relaxed text-[var(--dim)]">
          Toda guardiã tem um mestre por trás do portal. Antes de decifrar enigmas, viajante, conheça quem conduz
          esta jornada — com os dados do currículo dele, sem enfeite e sem exagero.
        </p>
      </div>

      <div className="mt-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm sm:flex">
        {/* Moldura roxo-dourada: costura o retrato em preto e branco ao
            conjunto da página (roxo da Esfinge + dourado do portal) sem
            tirar a sobriedade dele — um filete duplo em volta da foto. */}
        <div className="shrink-0 bg-gradient-to-br from-[#5b21b6] via-[#7c3aed] to-[#b45309] p-[5px] sm:w-64">
          <div className="h-full ring-2 ring-[#e8c766]/70 ring-offset-0">
            <img
              src={profBene}
              alt="Retrato em preto e branco do Prof. Bene — Benedito Aparecido dos Santos — de barba branca e óculos de aro preto, com a mão no queixo"
              className="h-72 w-full object-cover object-top sm:h-full"
            />
          </div>
        </div>
        <div className="p-5 sm:p-6">
          <h3 className="font-[family-name:var(--font-display)] text-2xl font-bold leading-tight">
            Benedito Aparecido dos Santos
          </h3>
          <p className="mt-0.5 font-semibold text-[var(--accent)]">o Prof. Bene</p>
          <p className="mt-3 leading-relaxed text-[var(--dim)]">
            Professor com ênfase em Ética, ele é quem está por trás desta página e da disciplina Bases Filosóficas
            da Psicologia: prepara as aulas, conduz a jornada das cartas e lê — uma a uma — as dúvidas que chegam
            à Esfinge.
          </p>

          <h4 className="mt-5 text-xs font-black uppercase tracking-[0.18em] text-[var(--accent)]">Na UNIFAE</h4>
          <ul className="mt-2 flex flex-col gap-1.5 leading-relaxed">
            <li>🏛️ Professor titular da UNIFAE desde <strong>2002</strong></li>
            <li>⚖️ Membro do Comitê de Ética da UNIFAE desde <strong>2015</strong></li>
          </ul>

          <h4 className="mt-5 text-xs font-black uppercase tracking-[0.18em] text-[var(--accent)]">Formação</h4>
          <ul className="mt-2 flex flex-col gap-1.5 leading-relaxed">
            <li>🎓 Graduado em <strong>Filosofia</strong> (1992) e em <strong>História</strong> (2017)</li>
            <li>
              📖 Mestre em Filosofia pela <strong>PUC Campinas</strong> (2002), com a dissertação{" "}
              <em>“Ética e Liberdade em Sartre”</em>
            </li>
            <li>🧭 Especialista em <strong>Gestão Escolar</strong> (2010) e em <strong>Mídias na Educação</strong> (UFSJ, 2018–2020)</li>
          </ul>

          <h4 className="mt-5 text-xs font-black uppercase tracking-[0.18em] text-[var(--accent)]">Obra e sala de aula</h4>
          <ul className="mt-2 flex flex-col gap-1.5 leading-relaxed">
            <li>
              ✍️ Autor de <em>“Gestão Humanizadora: Uma construção de todos”</em> (2016)
            </li>
            <li>
              🏫 Professor de Filosofia, História, Sociologia, Robótica e Tecnologia na{" "}
              <strong>Rede Estadual de Ensino de São Paulo</strong>
            </li>
          </ul>

          <p className="mt-5 rounded-xl bg-[var(--surface-alt)] px-4 py-3 text-sm leading-relaxed">
            <strong>Currículo Lattes:</strong> 2759577507714806 — é o registro oficial da trajetória dele; quem
            quiser conferir cada detalhe, encontra lá a fonte.
          </p>

          <button
            type="button"
            onClick={onAsk}
            className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2.5 font-medium text-[var(--on-accent)]"
          >
            Perguntar à Esfinge sobre a disciplina →
          </button>

          <MasterGate isOwner={isOwner} onEnterModeracao={onEnterModeracao} />
        </div>
      </div>
    </section>
  );
}

/* A PORTA DO MESTRE: a entrada discreta da área restrita, no fim da
   página do professor — como na arena, é um campo de e-mail; ao
   preenchê-lo, o campo "Senha do Mestre" se revela. Quem valida é o
   servidor (e-mail + senha das variáveis de ambiente dele): login certo
   abre a sessão e a entrada da Moderação passa a existir no índice;
   sem login, para o aluno esta portinha é só um detalhe da página do
   professor — e as ações de moderação seguem recusadas no servidor. */
function MasterGate({
  isOwner,
  onEnterModeracao,
}: {
  isOwner: boolean;
  onEnterModeracao: () => void;
}) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const showPassword = email.trim().length > 3;

  async function handleEnter(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await enterMaster(email.trim(), password);
      setPassword("");
      await queryClient.invalidateQueries({ queryKey: ["moderation-access"] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não consegui abrir a Porta do Mestre.");
    } finally {
      setBusy(false);
    }
  }

  if (isOwner) {
    return (
      <div className="mt-5 rounded-xl border border-[var(--gold)]/50 bg-[var(--gold-bg)] px-4 py-3">
        <p className="text-sm font-semibold text-[var(--gold)]">🔒 Você está na área do Mestre, Prof. Bene.</p>
        <button
          type="button"
          onClick={onEnterModeracao}
          className="mt-2 rounded-full bg-[var(--gold)] px-5 py-2.5 text-sm font-bold text-white"
        >
          Abrir a Moderação →
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleEnter} className="mt-5 rounded-xl bg-[var(--surface-alt)] px-4 py-3">
      <label className="block text-xs font-black uppercase tracking-[0.18em] text-[var(--dim)]" htmlFor="master-email">
        🔒 Área do Mestre
      </label>
      <input
        id="master-email"
        type="email"
        autoComplete="username"
        placeholder="E-mail do Mestre"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="mt-2 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
      />
      {showPassword && (
        <>
          <label className="mt-3 block text-xs font-black uppercase tracking-[0.18em] text-[var(--dim)]" htmlFor="master-password">
            Senha do Mestre
          </label>
          <input
            id="master-password"
            type="password"
            autoComplete="current-password"
            placeholder="Senha do Mestre"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-2 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy || password.length === 0}
            className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60"
          >
            {busy ? "Abrindo…" : "Entrar"}
          </button>
        </>
      )}
      {error && (
        <p className="mt-2 text-sm font-medium text-[#b3261e]" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

/* ---------------- Fala, viajante: sugestões e críticas PRIVADAS ----------------
   Canal só entre o aluno e o Prof. Bene: a sugestão NÃO vai para o mural,
   NÃO aparece para nenhum outro aluno — cai direto na fila privada da
   Moderação, que só o professor abre. A página diz isso com todas as
   letras, antes e depois do envio. */

function SugestoesSection({
  initialName,
  initialRa,
  authorKind,
  guestRole,
}: {
  initialName: string;
  initialRa: string;
  authorKind: AuthorKind;
  guestRole: string;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = useMutation({
    mutationFn: async () =>
      await api.submitSuggestion({
        studentName: name.trim(),
        studentRa: authorKind === "guest" ? "" : initialRa.trim(),
        authorKind,
        guestRole: authorKind === "guest" ? (guestRole as GuestRole) : undefined,
        studentEmail: email.trim(),
        body: body.trim(),
      }),
    onSuccess: () => {
      setSent(true);
      setBody("");
      queryClient.invalidateQueries({ queryKey: ["suggestions"] });
    },
    onError: (err) => setError(`Não consegui enviar. ${err instanceof Error ? err.message : ""}`),
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!name.trim()) return setError("Escreva o seu nome completo — o Prof. Bene quer saber quem está falando com ele.");
    if (authorKind === "student" && !initialRa.trim())
      return setError("Sua identificação (nome + RA) se perdeu — volte ao portal e entre de novo.");
    if (authorKind === "guest" && !guestRole)
      return setError("Sua identificação de visitante se perdeu — volte ao portal e entre de novo pela porta do visitante.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return setError("Escreva um e-mail válido — é para ele que vai a devolutiva do Prof. Bene. Pode ser o institucional ou o seu particular.");
    if (body.trim().length < 3) return setError("Escreva a sua sugestão ou crítica com um pouquinho mais de detalhe.");
    submit.mutate();
  }

  return (
    <section aria-label="Sugestões e críticas privadas ao professor" className="mt-4">
      <div className="relative overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] px-6 py-6 shadow-sm sm:px-8">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-3 -top-7 select-none font-[family-name:var(--font-display)] text-[120px] font-black leading-none text-[var(--gold)] opacity-20"
        >
          Ψ
        </span>
        <p className="text-xs font-black uppercase tracking-[0.25em] text-[var(--accent)]">
          Página 8 · Canal direto com o professor
        </p>
        <h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-bold leading-tight">
          Fala, viajante 🐾
        </h2>
        <p className="mt-2 max-w-xl leading-relaxed text-[var(--dim)]">
          Achou algo que pode melhorar? Tem uma crítica, uma ideia, um incômodo com a disciplina, com a página ou
          com o jogo? Este é o lugar — fala com franqueza, que a Esfinge guarda o segredo.
        </p>
        <p className="mt-3 inline-block rounded-xl bg-[var(--gold-bg)] px-4 py-2.5 text-sm font-semibold leading-relaxed text-[var(--gold)]">
          🔒 Isto é PRIVADO: a sua sugestão vai direto para o Prof. Bene e <strong>só ele lê</strong>. Ela{" "}
          <strong>não</strong> aparece no mural, <strong>não</strong> é publicada e nenhum outro aluno vê o que
          você escreveu aqui.
        </p>
        <p className="mt-3 max-w-xl leading-relaxed text-[var(--dim)]">
          ✉️ E não cai no vazio: <strong>tudo o que for enviado será analisado</strong> — e você recebe a{" "}
          <strong>devolutiva por e-mail</strong>. Por isso o formulário pede o seu e-mail: pode ser o{" "}
          <strong>institucional</strong> ou o seu <strong>particular</strong>, o que você lê de verdade.
        </p>
      </div>

      {sent ? (
        <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
          <p className="font-[family-name:var(--font-display)] text-xl font-semibold">Recebido — e guardado a sete chaves 🤫</p>
          <p className="mx-auto mt-2 max-w-md text-[var(--dim)]">
            A sua sugestão foi direto para a área privada do Prof. Bene. Nada foi publicado e nada aparecerá no
            mural. Ela será analisada — e a devolutiva chega no seu e-mail. Obrigado por falar: é assim que a
            página e a disciplina melhoram.
          </p>
          <button
            type="button"
            onClick={() => setSent(false)}
            className="mt-4 rounded-full bg-[var(--surface-alt)] px-5 py-2.5 font-medium text-[var(--accent)]"
          >
            Escrever outra sugestão
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm"
        >
          <div>
            <label htmlFor="sug-nome" className="text-sm font-medium">
              Seu nome completo <span className="font-normal text-[var(--dim)]">(já preenchido da sua identificação na porta)</span>
            </label>
            <input
              {...FIELDS.submitSuggestion.studentName}
              id="sug-nome"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Seu nome e sobrenome"
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
            />
            {authorKind === "guest" ? (
              <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                Você entrou como <strong>visitante{guestRole ? ` (${guestRole})` : ""}</strong>: o seu nome e a sua
                função acompanham a sugestão apenas para o Prof. Bene saber quem falou — eles ficam na área privada
                dele, com o selo CONVIDADO, e <strong>nunca</strong> são publicados.
              </p>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                O seu nome e o seu RA acompanham a sugestão apenas para o Prof. Bene saber quem falou — eles ficam
                na área privada dele e <strong>nunca</strong> são publicados.
              </p>
            )}
          </div>
          <div className="mt-4">
            <label htmlFor="sug-email" className="text-sm font-medium">
              Seu e-mail <span className="font-normal text-[var(--dim)]">(institucional ou particular — é nele que chega a devolutiva)</span>
            </label>
            <input
              {...FIELDS.submitSuggestion.studentEmail}
              id="sug-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="voce@exemplo.com"
              autoComplete="email"
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
            />
          </div>
          <div className="mt-4">
            <label htmlFor="sug-texto" className="text-sm font-medium">
              Sua sugestão ou crítica
            </label>
            <textarea
              {...FIELDS.submitSuggestion.body}
              id="sug-texto"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={5}
              placeholder="Pode falar do seu jeito: o que funciona, o que trava, o que você mudaria…"
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
            />
          </div>
          {error && (
            <p role="alert" className="mt-3 text-sm font-medium text-red-700 dark:text-red-300">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={submit.isPending}
            className="mt-4 w-full rounded-full bg-[var(--accent)] px-5 py-3 font-medium text-[var(--on-accent)] disabled:opacity-60 sm:w-auto"
          >
            {submit.isPending ? "Enviando…" : "Enviar só para o Prof. Bene 🔒"}
          </button>
          <p className="mt-3 text-xs text-[var(--dim)]">
            Diferente das dúvidas do mural, sugestões e críticas não têm resposta pública: a resposta é a
            devolutiva que o Prof. Bene envia para o seu e-mail, depois de analisar o que você escreveu.
          </p>
        </form>
      )}
    </section>
  );
}

/* ---------------- Biblioteca da Esfinge ----------------
   Só LINKS: os arquivos moram no Google Classroom e toda alteração ou
   atualização acontece lá. Aqui a Esfinge só aponta o caminho, com uma
   frase-guia para cada material. Os links são cadastrados pelo professor
   na Moderação; a biblioteca começa vazia, sem nenhum link inventado. */

type Material = ApiResponse<typeof api, "listMaterials">["materials"][number];
type MaterialCategory = Material["category"];

const MATERIAL_CATEGORIES: { id: MaterialCategory; label: string; icon: string; hint: string }[] = [
  { id: "cronograma", label: "Cronograma da disciplina", icon: "🗓️", hint: "As datas e o caminho da disciplina, semana a semana." },
  { id: "consulta", label: "Materiais de consulta", icon: "📚", hint: "Textos e referências para reler, aprofundar e citar." },
  { id: "download", label: "Material para download", icon: "⬇️", hint: "Arquivos para baixar e guardar: é só abrir o link e fazer o download no Classroom." },
];

function BibliotecaSection() {
  const queryClient = useQueryClient();
  const materials = useQuery({ queryKey: ["materials"], queryFn: () => api.listMaterials({}) });
  const all = materials.data?.materials ?? [];
  const cronograma = all.filter((m) => m.category === "cronograma");
  const destaque = cronograma[0];

  return (
    <section aria-label="Biblioteca da Esfinge — materiais, cronograma e downloads" className="mt-4">
      <div className="relative overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] px-6 py-6 shadow-sm sm:px-8">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-3 -top-7 select-none font-[family-name:var(--font-display)] text-[120px] font-black leading-none text-[var(--gold)] opacity-20"
        >
          Ψ
        </span>
        <p className="text-xs font-black uppercase tracking-[0.25em] text-[var(--accent)]">
          Página 6 · A Esfinge guarda o caminho
        </p>
        <h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-bold leading-tight">
          Biblioteca da Esfinge
        </h2>
        <p className="mt-2 max-w-xl leading-relaxed text-[var(--dim)]">
          Cronograma, materiais de consulta e arquivos para download da disciplina — reunidos aqui, com uma
          frase-guia da Esfinge para cada um.
        </p>
        <p className="mt-3 inline-block rounded-xl bg-[var(--gold-bg)] px-4 py-2.5 text-sm font-semibold leading-relaxed text-[var(--gold)]">
          📍 Os arquivos moram no Google Classroom: aqui ficam só os links. Toda alteração ou atualização
          acontece lá — o link sempre te leva à versão atual do material.
        </p>
      </div>

      {materials.isPending && <p className="mt-6 text-[var(--dim)]">Abrindo a biblioteca…</p>}
      {materials.error && (
        <div className="mt-6">
          <p className="text-[var(--dim)]">Não consegui abrir a biblioteca agora.</p>
          <button
            type="button"
            className="mt-2 rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
            onClick={() => queryClient.invalidateQueries({ queryKey: ["materials"] })}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {materials.data && all.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <p className="font-[family-name:var(--font-display)] text-lg font-semibold">As prateleiras ainda estão vazias 📚</p>
          <p className="mx-auto mt-2 max-w-md text-[var(--dim)]">
            O Prof. Bene está preparando os primeiros links. Quando ele cadastrar o cronograma e os materiais,
            eles aparecem aqui — cada um apontando para o arquivo no Google Classroom.
          </p>
        </div>
      )}

      {/* Destaque: o cronograma abre a biblioteca */}
      {destaque && (
        <a
          href={destaque.url}
          target="_blank"
          rel="noreferrer"
          aria-label={`Abrir no Google Classroom: ${destaque.title} (cronograma em destaque)`}
          className="mt-5 block rounded-2xl bg-[var(--accent)] p-5 shadow-md transition-transform hover:scale-[1.01] sm:p-6"
        >
          <p className="text-xs font-black uppercase tracking-[0.2em] text-[var(--on-accent)] opacity-80">
            ⭐ Em destaque · Cronograma da disciplina
          </p>
          <p className="mt-1.5 font-[family-name:var(--font-display)] text-2xl font-bold leading-snug text-[var(--on-accent)]">
            {destaque.title}
          </p>
          {destaque.description && (
            <p className="mt-1 leading-relaxed text-[var(--on-accent)] opacity-90">{destaque.description}</p>
          )}
          <p className="mt-3 inline-block rounded-full bg-white/20 px-4 py-2 text-sm font-bold text-[var(--on-accent)]">
            Abrir no Google Classroom →
          </p>
        </a>
      )}

      {MATERIAL_CATEGORIES.map((cat) => {
        const items = all.filter((m) => m.category === cat.id && !(cat.id === "cronograma" && m.id === destaque?.id));
        if (materials.data && items.length === 0 && !(cat.id === "cronograma" && destaque)) {
          if (all.length === 0) return null;
          return (
            <div key={cat.id} className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
              <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">
                {cat.icon} {cat.label}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                Ainda sem links nesta prateleira — o Prof. Bene cadastra os materiais aqui assim que eles
                estiverem no Classroom.
              </p>
            </div>
          );
        }
        if (items.length === 0) return null;
        return (
          <div key={cat.id} className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">
              {cat.icon} {cat.label}
            </h3>
            <p className="mt-1 text-sm text-[var(--dim)]">{cat.hint}</p>
            <ul className="mt-3 flex flex-col gap-2.5">
              {items.map((m) => (
                <li key={m.id}>
                  <a
                    href={m.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Abrir no Google Classroom: ${m.title}`}
                    className="block rounded-xl bg-[var(--surface-alt)] px-4 py-3.5 transition-colors hover:bg-[var(--border)]"
                  >
                    <span className="flex items-center gap-2 font-semibold leading-snug">
                      <span className="min-w-0 flex-1">{m.title}</span>
                      <span className="shrink-0 rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-bold text-[var(--on-accent)]">
                        Abrir no Classroom →
                      </span>
                    </span>
                    {m.description && (
                      <span className="mt-1 block text-sm italic leading-relaxed text-[var(--dim)]">
                        “{m.description}” — a Esfinge
                      </span>
                    )}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

/* ---------------- Biblioteca: gestão dos links (professor) ----------------
   Fica dentro da Moderação: só o Prof. Bene cadastra, edita e remove os
   links da Biblioteca. Os arquivos continuam no Google Classroom — aqui
   entra apenas o link, com título, frase-guia e categoria. */

function MaterialsManager() {
  const queryClient = useQueryClient();
  const materials = useQuery({ queryKey: ["materials"], queryFn: () => api.listMaterials({}) });
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<MaterialCategory>("consulta");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["materials"] });

  const add = useMutation({
    mutationFn: async () =>
      await api.addMaterial({ title: title.trim(), description: description.trim(), category, url: url.trim() }),
    onSuccess: () => {
      setTitle("");
      setDescription("");
      setUrl("");
      setCategory("consulta");
      setError("");
      invalidate();
    },
    onError: (err) => setError(`Não consegui adicionar o link. ${err instanceof Error ? err.message : ""}`),
  });

  function handleAdd(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!title.trim()) return setError("Dê um título ao material — é ele que o aluno vê na prateleira.");
    if (!/^https?:\/\/.+/i.test(url.trim())) return setError("Cole o link completo do Classroom (começando com https://).");
    add.mutate();
  }

  return (
    <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
      <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">Biblioteca da Esfinge — links dos materiais</h2>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        Cadastre aqui os links da Página 6 · Biblioteca. Os arquivos ficam no Google Classroom — cole o link de
        lá; toda alteração ou atualização do arquivo acontece lá, e o link continua valendo. O primeiro link da
        categoria <strong>Cronograma</strong> aparece em destaque no topo da Biblioteca.
      </p>

      <form onSubmit={handleAdd} className="mt-4 grid gap-3">
        <div>
          <label htmlFor="mat-titulo" className="text-sm font-medium">Título do material</label>
          <input
            {...FIELDS.addMaterial.title}
            id="mat-titulo"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Ex.: Cronograma 2027/1 — Bases Filosóficas da Psicologia"
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
          />
        </div>
        <div>
          <label htmlFor="mat-guia" className="text-sm font-medium">
            Frase-guia da Esfinge <span className="font-normal text-[var(--dim)]">(opcional — uma frase que apresenta o material ao aluno)</span>
          </label>
          <input
            {...FIELDS.addMaterial.description}
            id="mat-guia"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Ex.: O mapa da nossa jornada: datas, provas e cartas, semana a semana."
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
          <div>
            <label htmlFor="mat-categoria" className="text-sm font-medium">Categoria</label>
            <select
              id="mat-categoria"
              value={category}
              onChange={(event) => setCategory(event.target.value as MaterialCategory)}
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
            >
              {MATERIAL_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="mat-url" className="text-sm font-medium">Link do Google Classroom</label>
            <input
              {...FIELDS.addMaterial.url}
              id="mat-url"
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://classroom.google.com/…"
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>
        )}
        <button
          type="submit"
          disabled={add.isPending}
          className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-medium text-[var(--on-accent)] disabled:opacity-60 sm:w-auto sm:justify-self-start"
        >
          {add.isPending ? "Adicionando…" : "Adicionar link à Biblioteca"}
        </button>
      </form>

      {materials.isPending && <p className="mt-4 text-sm text-[var(--dim)]">Carregando os links cadastrados…</p>}
      {materials.error && (
        <p className="mt-4 text-sm text-[var(--dim)]">
          Não consegui carregar os links. Esta área é restrita ao Prof. Bene.
        </p>
      )}
      {materials.data && materials.data.materials.length === 0 && (
        <p className="mt-4 rounded-xl bg-[var(--surface-alt)] px-4 py-3 text-sm text-[var(--dim)]">
          Nenhum link cadastrado ainda — a Biblioteca está vazia para os alunos. Adicione o primeiro pelo
          formulário acima (sugestão: o Cronograma 2027/1, que entra em destaque).
        </p>
      )}
      <div className="mt-4 flex flex-col gap-3">
        {materials.data?.materials.map((m) => (
          <MaterialRow key={m.id} material={m} onChanged={invalidate} />
        ))}
      </div>
    </div>
  );
}

function MaterialRow({ material, onChanged }: { material: Material; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [title, setTitle] = useState(material.title);
  const [description, setDescription] = useState(material.description);
  const [category, setCategory] = useState<MaterialCategory>(material.category);
  const [url, setUrl] = useState(material.url);
  const [error, setError] = useState("");

  const update = useMutation({
    mutationFn: async () =>
      await api.updateMaterial({ id: material.id, title: title.trim(), description: description.trim(), category, url: url.trim() }),
    onSuccess: () => {
      setEditing(false);
      setError("");
      onChanged();
    },
    onError: (err) => setError(`Não consegui salvar. ${err instanceof Error ? err.message : ""}`),
  });
  const remove = useMutation({
    mutationFn: async () => await api.deleteMaterial({ id: material.id }),
    onSuccess: onChanged,
    onError: (err) => setError(`Não consegui remover. ${err instanceof Error ? err.message : ""}`),
  });

  const catLabel = MATERIAL_CATEGORIES.find((c) => c.id === material.category)?.label ?? material.category;

  if (!editing) {
    return (
      <article className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
          <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-0.5 font-semibold text-[var(--accent)]">{catLabel}</span>
          <span className="ml-auto">cadastrado em {formatDate(material.createdAt)}</span>
        </div>
        <p className="mt-1.5 font-semibold leading-snug">{material.title}</p>
        {material.description && <p className="mt-0.5 text-sm italic text-[var(--dim)]">“{material.description}”</p>}
        <a href={material.url} target="_blank" rel="noreferrer" className="mt-1 block break-all text-sm text-[var(--accent)] underline">
          {material.url}
        </a>
        {error && (
          <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">{error}</p>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTitle(material.title);
              setDescription(material.description);
              setCategory(material.category);
              setUrl(material.url);
              setError("");
              setEditing(true);
            }}
            className="rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium text-[var(--accent)]"
          >
            Editar
          </button>
          {confirmingDelete ? (
            <>
              <span className="text-sm text-[var(--dim)]">Remover este link da Biblioteca?</span>
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate()}
                className="rounded-full bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              >
                Sim, remover
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
              >
                Voltar
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium text-[var(--dim)]"
            >
              Remover
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <article className="rounded-xl border border-[var(--accent)] bg-[var(--bg)] px-4 py-3">
      <div className="grid gap-3">
        <div>
          <label htmlFor={`edit-titulo-${material.id}`} className="text-sm font-medium">Título</label>
          <input
            {...FIELDS.updateMaterial.title}
            id={`edit-titulo-${material.id}`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
          />
        </div>
        <div>
          <label htmlFor={`edit-guia-${material.id}`} className="text-sm font-medium">Frase-guia</label>
          <input
            {...FIELDS.updateMaterial.description}
            id={`edit-guia-${material.id}`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
          <div>
            <label htmlFor={`edit-cat-${material.id}`} className="text-sm font-medium">Categoria</label>
            <select
              id={`edit-cat-${material.id}`}
              value={category}
              onChange={(event) => setCategory(event.target.value as MaterialCategory)}
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
            >
              {MATERIAL_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`edit-url-${material.id}`} className="text-sm font-medium">Link do Classroom</label>
            <input
              {...FIELDS.updateMaterial.url}
              id={`edit-url-${material.id}`}
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={update.isPending || !title.trim() || !/^https?:\/\/.+/i.test(url.trim())}
            onClick={() => update.mutate()}
            className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-medium text-[var(--on-accent)] disabled:opacity-60"
          >
            {update.isPending ? "Salvando…" : "Salvar alterações"}
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm font-medium"
          >
            Cancelar
          </button>
        </div>
      </div>
    </article>
  );
}

/* ---------------- Sugestões privadas (professor) ----------------
   Seção da Moderação: as sugestões e críticas dos alunos, que NUNCA foram
   públicas. O professor lê aqui e arquiva quando já tiver lido. */

type Suggestion = ApiResponse<typeof api, "listSuggestions">["suggestions"][number];

function SugestoesPrivadas() {
  const suggestions = useQuery({ queryKey: ["suggestions"], queryFn: () => api.listSuggestions({ limit: 100 }) });

  return (
    <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
      <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">Sugestões e críticas — só nossos olhos 🔒</h2>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        O que os alunos escrevem na Página 8 · Fala, viajante cai aqui — e <strong>só aqui</strong>. Nada disso
        foi ou será publicado: é o canal privado da turma com você. Cada sugestão traz o e-mail do aluno para a
        sua devolutiva; respondeu e leu, é só arquivar.
      </p>

      {suggestions.isPending && <p className="mt-4 text-sm text-[var(--dim)]">Carregando as sugestões…</p>}
      {suggestions.error && (
        <p className="mt-4 text-sm text-[var(--dim)]">
          Não consegui carregar as sugestões. Esta fila é restrita ao Prof. Bene.
        </p>
      )}
      {suggestions.data && suggestions.data.suggestions.length === 0 && (
        <p className="mt-4 rounded-xl bg-[var(--surface-alt)] px-4 py-3 text-sm text-[var(--dim)]">
          Nenhuma sugestão esperando — quando um aluno escrever na Página 8, ela aparece aqui, só para você.
        </p>
      )}
      <div className="mt-4 flex flex-col gap-3">
        {suggestions.data?.suggestions.map((s) => (
          <SuggestionCard key={s.id} suggestion={s} />
        ))}
      </div>
    </div>
  );
}

function SuggestionCard({ suggestion }: { suggestion: Suggestion }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  const archive = useMutation({
    mutationFn: async () => await api.archiveSuggestion({ id: suggestion.id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suggestions"] }),
    onError: (err) => setError(`Não consegui arquivar. ${err instanceof Error ? err.message : ""}`),
  });

  return (
    <article className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
        <span className="font-medium text-[var(--text)]">{suggestion.studentName}</span>
        {suggestion.studentRa && (
          <span className="rounded-full bg-[var(--gold-bg)] px-2.5 py-0.5 font-semibold text-[var(--gold)]">
            RA {suggestion.studentRa}
          </span>
        )}
        {suggestion.authorKind === "guest" && (
          <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 font-bold text-[var(--on-accent)]">
            CONVIDADO{suggestion.guestRole ? ` · ${suggestion.guestRole}` : ""}
          </span>
        )}
        <span className="ml-auto">chegou em {formatDate(suggestion.createdAt)}</span>
      </div>
      {suggestion.studentEmail && (
        <p className="mt-1.5 text-sm text-[var(--dim)]">
          ✉️ Devolutiva para:{" "}
          <a href={`mailto:${suggestion.studentEmail}`} className="font-medium text-[var(--accent)] underline">
            {suggestion.studentEmail}
          </a>
        </p>
      )}
      <p className="mt-2 whitespace-pre-wrap leading-relaxed">{suggestion.body}</p>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">{error}</p>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <span className="text-sm text-[var(--dim)]">Já leu e quer arquivar esta sugestão?</span>
            <button
              type="button"
              disabled={archive.isPending}
              onClick={() => archive.mutate()}
              className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--on-accent)] disabled:opacity-60"
            >
              Sim, arquivar
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
            >
              Voltar
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium text-[var(--dim)]"
          >
            Já li — arquivar
          </button>
        )}
      </div>
    </article>
  );
}

/* ---------------- Moderação (professor) ---------------- */

/* ---------------- Fórum dos Viajantes (Página 9) ----------------
   A sala onde os alunos discutem ENTRE SI: eles abrem os tópicos e
   respondem uns aos outros. A Esfinge não responde aqui — ela lança as
   perguntas-semente (🌱) e, de vez em quando, provoca com novas perguntas
   (a mediação maiêutica). Tudo o que um aluno escreve espera na fila da
   moderação antes de aparecer, como no Mural. A participação vale
   pontos (tópico aprovado 10 · resposta aprovada 5 · Intervenção de
   Ouro +10) e alimenta o Ranking dos Viajantes e a nota da atividade
   (pontos ÷ 3, teto 10, por ciclo). O fórum começa VAZIO por desenho:
   as sementes caem no ritmo das aulas. O viajante identificado vê a
   própria barra do ciclo (ForumMyCycleBar) e o ranking público corre
   em barras de néon, na mesma linguagem visual das barras da Página 5. */

/* A barra pessoal do ciclo: o viajante identificado vê a PRÓPRIA corrida
   — quantos pontos já fez neste ciclo e quanto falta para fechá-lo (30
   pontos = nota 10 do ciclo; a nota parcial é pontos ÷ 3). A conta é do
   servidor (getMyForumCycle, que casa nome+RA com os itens aprovados do
   próprio aluno — o RA nunca volta no payload). O visual é o mesmo néon
   das barras da Página 5: preenchimento que se anima ao carregar e a
   ponta acesa pulsando; quem fecha o ciclo ganha o pulso forte do
   líder. Se a consulta falhar, o cartão some em silêncio — a página do
   fórum não depende dele. */
function ForumMyCycleBar({ studentName, studentRa }: { studentName: string; studentRa: string }) {
  const mine = useQuery({
    queryKey: ["forum-my-cycle", studentName, studentRa],
    queryFn: () => api.getMyForumCycle({ studentName, studentRa }),
  });

  if (mine.isPending) {
    return (
      <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
        <p className="text-sm leading-relaxed text-[var(--dim)]">Consultando a tua travessia neste ciclo…</p>
      </div>
    );
  }
  if (mine.isError || !mine.data) return null;

  const { points, cycle, target, note, closed } = mine.data;
  const pct = Math.min(100, (points / target) * 100);
  const missing = Math.max(0, target - points);
  const complete = points >= target;
  const notaTxt = note.toFixed(1).replace(".", ",");

  return (
    <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
      <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">
        🌀 A tua travessia — ciclo {cycle}
      </h3>
      <p className="mt-2 leading-relaxed">
        {closed ? (
          <>
            A jornada do Fórum se encerrou. No ciclo 2, você fez{" "}
            <strong>{points} pontos</strong> — nota <strong>{notaTxt}</strong> do ciclo.
          </>
        ) : complete ? (
          <>
            Você tem <strong>{points} pontos</strong> neste ciclo — <strong>ciclo fechado!</strong> ✦ Nota{" "}
            <strong>{notaTxt}</strong>, a nota cheia da atividade.
          </>
        ) : (
          <>
            Você tem <strong>{points} pontos</strong> neste ciclo — faltam <strong>{missing}</strong> para
            fechar o ciclo ({target} pontos = nota 10). Tua nota parcial: <strong>{notaTxt}</strong>.
          </>
        )}
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={points}
        aria-label={`Teus pontos neste ciclo: ${points} de ${target}`}
        className="relative mt-3 h-2.5 rounded-full"
        style={{ backgroundColor: "var(--border)" }}
      >
        <div
          className="bar-fill relative h-full rounded-full"
          style={{
            width: `${pct}%`,
            background: "linear-gradient(90deg, var(--accent), var(--gold))",
            boxShadow: complete
              ? "0 0 14px 2px color-mix(in srgb, var(--gold) 55%, transparent), 0 0 7px color-mix(in srgb, var(--accent) 50%, transparent)"
              : "0 0 8px color-mix(in srgb, var(--gold) 45%, transparent), 0 0 4px color-mix(in srgb, var(--accent) 35%, transparent)",
          }}
        >
          {pct > 0 && (
            <span
              aria-hidden="true"
              className={`absolute rounded-full ${complete ? "neon-tip-leader" : "neon-tip"}`}
              style={{
                right: 0,
                top: "50%",
                width: complete ? 12 : 10,
                height: complete ? 12 : 10,
                transform: "translate(50%, -50%)",
                background: "radial-gradient(circle, #fffbef 0%, var(--gold) 45%, transparent 72%)",
                boxShadow: `0 0 ${complete ? 14 : 10}px ${complete ? 3 : 2}px color-mix(in srgb, var(--gold) 60%, transparent)`,
              }}
            />
          )}
        </div>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
        A barra anda quando a moderação libera tuas participações: tópico aprovado 10 · resposta aprovada 5 ·
        Intervenção de Ouro +10.
      </p>
    </div>
  );
}

function ForumSection({
  studentName,
  studentRa,
  authorKind,
  guestRole,
}: {
  studentName: string;
  studentRa: string;
  authorKind: AuthorKind;
  guestRole: string;
}) {
  const topics = useQuery({ queryKey: ["forum-topics"], queryFn: () => api.listForumTopics({ limit: 50 }) });
  const ranking = useQuery({ queryKey: ["forum-ranking"], queryFn: () => api.getForumRanking({}) });

  return (
    <section aria-label="Fórum dos Viajantes" className="mt-4">
      {/* Cabeçalho: a Esfinge DESAFIANDO, como no Portal — e o lema do
          fórum, na voz dela. */}
      <div className="portal-in relative overflow-hidden rounded-[28px] bg-[#150826] text-white shadow-2xl ring-2 ring-[#e8c766]/70">
        <div className="relative z-10 px-4 pt-4 text-center">
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-[#f0abfc] sm:text-xs sm:tracking-[0.3em]">
            Página 9 · A sala de discussão da turma
          </p>
        </div>
        <div className="relative z-10 mx-auto mt-2.5 w-full max-w-md px-5 sm:max-w-xl">
          <div aria-hidden="true" className="sphinx-dust absolute inset-x-10 bottom-1 h-8 rounded-[100%] bg-[#e8c766]/50 blur-xl" />
          <img
            src={esfinge}
            alt="A Esfinge, guardiã da página, emergindo de uma mancha de Rorschach colorida e simétrica, sob um grande símbolo Ψ dourado e brilhante"
            className="sphinx-rise relative h-24 w-full rounded-[24px] object-cover object-[50%_30%] shadow-2xl ring-4 ring-[#e8c766]/80 sm:h-40"
          />
        </div>
        <div className="relative z-10 px-6 pb-6 pt-4 text-center sm:px-12">
          <h2 className="font-[family-name:var(--font-display)] text-3xl font-bold leading-tight">
            Fórum dos Viajantes
          </h2>
          <p className="mt-2 font-[family-name:var(--font-display)] text-lg italic leading-snug text-[#e8c766]">
            “A cada resposta, brotam novas perguntas.”
          </p>
          <p className="mx-auto mt-3 max-w-xl leading-relaxed text-white/85">
            Aqui quem discute são os viajantes: tu abres um tema, os colegas respondem, e a conversa cresce. Eu,
            a Esfinge, <strong>não respondo neste jardim</strong> — eu planto as sementes 🌱 e, quando a conversa
            amadurece, provoco com novas perguntas. Decifra-me — discutindo.
          </p>
        </div>
      </div>

      {/* A barra pessoal do ALUNO identificado: a própria corrida neste
          ciclo, no mesmo néon das barras da Página 5. Para o VISITANTE
          não há barra — no lugar, a linha discreta da casa: ele participa
          da conversa, sem pontuar. */}
      {authorKind === "guest" ? (
        <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
          <p className="leading-relaxed">
            👋 Você entrou como <strong>visitante{guestRole ? ` (${guestRole})` : ""}</strong>: participa da
            conversa, sem pontuar. O ranking e a barra do ciclo são dos alunos da turma — as tuas falas aparecem
            com o selo <strong>VISITANTE</strong> ao lado do teu nome.
          </p>
        </div>
      ) : (
        <ForumMyCycleBar studentName={studentName} studentRa={studentRa} />
      )}

      {/* Como vale a participação */}
      <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
        <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">🌿 Como funciona a participação</h3>
        <ul className="mt-2.5 flex flex-col gap-1.5 leading-relaxed">
          <li>✦ <strong>Tópico aprovado: 10 pontos</strong> · <strong>resposta aprovada: 5 pontos</strong> · <strong>Intervenção de Ouro ✦: +10</strong> — quando o Prof. Bene destaca uma resposta que fez a turma pensar.</li>
          <li>✦ Nada entra sozinho: tópicos e respostas esperam na <strong>moderação</strong> e só aparecem quando liberados.</li>
          <li>✦ A participação vira a <strong>nota da atividade</strong> no Classroom: pontos ÷ 3, com teto 10, em cada ciclo (até a NP1; e da NP1 até a NP2).</li>
          <li>✦ Resposta vazia ou repetida não é aprovada — quem pensa melhor sobe mais rápido que quem só posta muito.</li>
        </ul>
      </div>

      {/* Ranking dos Viajantes: a corrida da turma em barras de néon —
          a mesma linguagem das barras da Página 5. Cada barra é
          proporcional aos pontos do líder (o primeiro é a régua da
          corrida), o preenchimento se anima ao carregar e a ponta
          acesa pulsa; a do líder, mais rápido e mais fundo. Nome e
          pontos visíveis; o RA nunca aparece aqui. */}
      {ranking.data && ranking.data.ranking.length > 0 && (
        <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
          <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">🏆 Ranking dos Viajantes</h3>
          <ol className="mt-3 flex flex-col gap-2.5">
            {ranking.data.ranking.slice(0, 10).map((entry, index) => {
              const leaderPoints = ranking.data.ranking[0]?.points ?? 0;
              const pct = leaderPoints > 0 ? (entry.points / leaderPoints) * 100 : 0;
              const isLeader = index === 0;
              return (
                <li key={`${entry.name}-${index}`} className="rounded-xl bg-[var(--surface-alt)] px-4 py-3">
                  <div className="flex items-baseline gap-3">
                    <span aria-hidden="true" className="w-7 shrink-0 text-center text-base font-bold">
                      {["🥇", "🥈", "🥉"][index] ?? `${index + 1}.`}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{entry.name}</span>
                    <span className="shrink-0 text-sm text-[var(--dim)]">
                      {entry.topics} {entry.topics === 1 ? "tópico" : "tópicos"} · {entry.replies}{" "}
                      {entry.replies === 1 ? "resposta" : "respostas"}
                      {entry.golds > 0 ? ` · ${entry.golds} ✦` : ""}
                    </span>
                    <strong className="shrink-0 text-[var(--gold)]">{entry.points} pts</strong>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={leaderPoints}
                    aria-valuenow={entry.points}
                    aria-label={`${entry.name}: ${entry.points} pontos de participação`}
                    className="relative mt-2 h-2.5 rounded-full"
                    style={{ backgroundColor: "var(--border)" }}
                  >
                    <div
                      className="bar-fill relative h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        animationDelay: `${Math.min(index, 8) * 80}ms`,
                        background: "linear-gradient(90deg, var(--accent), var(--gold))",
                        boxShadow: isLeader
                          ? "0 0 14px 2px color-mix(in srgb, var(--gold) 55%, transparent), 0 0 7px color-mix(in srgb, var(--accent) 50%, transparent)"
                          : "0 0 8px color-mix(in srgb, var(--gold) 45%, transparent), 0 0 4px color-mix(in srgb, var(--accent) 35%, transparent)",
                      }}
                    >
                      {pct > 0 && (
                        <span
                          aria-hidden="true"
                          className={`absolute rounded-full ${isLeader ? "neon-tip-leader" : "neon-tip"}`}
                          style={{
                            right: 0,
                            top: "50%",
                            width: isLeader ? 12 : 10,
                            height: isLeader ? 12 : 10,
                            transform: "translate(50%, -50%)",
                            background: "radial-gradient(circle, #fffbef 0%, var(--gold) 45%, transparent 72%)",
                            boxShadow: `0 0 ${isLeader ? 14 : 10}px ${isLeader ? 3 : 2}px color-mix(in srgb, var(--gold) 60%, transparent)`,
                          }}
                        />
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {/* Abrir um tópico novo */}
      <ForumNewTopicForm studentName={studentName} studentRa={studentRa} authorKind={authorKind} guestRole={guestRole} />

      {/* Os tópicos */}
      {topics.isPending && <p className="mt-6 text-[var(--dim)]">Regando o jardim…</p>}
      {topics.error && (
        <p className="mt-6 rounded-xl bg-[var(--surface)] px-4 py-3 text-sm leading-relaxed text-[var(--dim)]">
          Não consegui abrir o fórum agora. Tenta de novo em instantes.
        </p>
      )}
      {topics.data && topics.data.topics.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <p className="font-[family-name:var(--font-display)] text-lg font-semibold">O jardim ainda está vazio 🌱</p>
          <p className="mx-auto mt-2 max-w-md text-[var(--dim)]">
            Nenhuma semente caiu por aqui — ainda. O fórum cresce no ritmo das aulas: a primeira pergunta-semente
            da Esfinge chega com os primeiros temas, e os viajantes também podem abrir os próprios tópicos.
          </p>
        </div>
      )}
      <div className="mt-5 flex flex-col gap-4">
        {topics.data?.topics.map((topic) => (
          <ForumTopicCard key={topic.id} topic={topic} studentName={studentName} studentRa={studentRa} authorKind={authorKind} guestRole={guestRole} />
        ))}
      </div>
    </section>
  );
}

function ForumNewTopicForm({
  studentName,
  studentRa,
  authorKind,
  guestRole,
}: {
  studentName: string;
  studentRa: string;
  authorKind: AuthorKind;
  guestRole: string;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = useMutation({
    mutationFn: async () =>
      await api.submitForumTopic({
        studentName,
        studentRa: authorKind === "guest" ? "" : studentRa,
        authorKind,
        guestRole: authorKind === "guest" ? (guestRole as GuestRole) : undefined,
        title: title.trim(),
        body: body.trim(),
      }),
    onSuccess: () => {
      setSent(true);
      setTitle("");
      setBody("");
      queryClient.invalidateQueries({ queryKey: ["forum-topics"] });
    },
    onError: (err) => setError(`Não consegui enviar. ${err instanceof Error ? err.message : ""}`),
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSent(false);
    if (title.trim().length < 3) return setError("Dá um título ao teu tópico — é ele que chama os colegas para a conversa.");
    if (body.trim().length < 3) return setError("Escreve a abertura do tópico: a tua ideia, a tua dúvida, a tua provocação.");
    submit.mutate();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
      <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold">🌱 Abrir um tópico</h3>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        Participando como <strong className="text-[var(--text)]">{studentName}</strong>
        {authorKind === "guest" ? (
          <>
            {" "}
            — <strong>visitante{guestRole ? ` (${guestRole})` : ""}</strong>. O teu tópico entra na fila da
            moderação e aparece no jardim, com o teu selo de visitante, quando o Prof. Bene liberar — visitantes
            participam sem pontuar.
          </>
        ) : (
          <>
            . O teu tópico entra na fila da moderação e aparece no jardim quando o Prof. Bene liberar — aprovado,
            vale 10 pontos.
          </>
        )}
      </p>
      <label htmlFor="forum-titulo" className="mt-4 block text-sm font-medium">
        Título do tópico
      </label>
      <input
        {...FIELDS.submitForumTopic.title}
        id="forum-titulo"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Ex.: Se o inconsciente fala nos sonhos, quem está escutando?"
        className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
      />
      <label htmlFor="forum-abertura" className="mt-3 block text-sm font-medium">
        Abertura — a tua ideia para começar a conversa
      </label>
      <textarea
        {...FIELDS.submitForumTopic.body}
        id="forum-abertura"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={4}
        placeholder="Conta a tua ideia, a tua dúvida ou a tua provocação — com as tuas palavras."
        className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
      />
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {sent && (
        <p role="status" className="mt-2 rounded-xl bg-[var(--gold-bg)] px-4 py-3 text-sm font-medium text-[var(--gold)]">
          🌱 Semente recebida! O teu tópico está na fila da moderação — quando for liberado, ele aparece aqui no jardim.
        </p>
      )}
      <button
        type="submit"
        disabled={submit.isPending}
        className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2.5 font-medium text-[var(--on-accent)] disabled:opacity-60"
      >
        {submit.isPending ? "Plantando…" : "Plantar o tópico"}
      </button>
    </form>
  );
}

function ForumTopicCard({
  topic,
  studentName,
  studentRa,
  authorKind,
  guestRole,
}: {
  topic: ForumTopic;
  studentName: string;
  studentRa: string;
  authorKind: AuthorKind;
  guestRole: string;
}) {
  const isSeed = topic.kind === "seed";
  return (
    <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
        {isSeed ? (
          <>
            <img
              src={esfinge}
              alt=""
              aria-hidden="true"
              className="h-8 w-8 rounded-full object-cover object-[50%_30%] ring-2 ring-[#e8c766]/80"
            />
            <span className="rounded-full bg-[var(--gold-bg)] px-2.5 py-0.5 font-semibold text-[var(--gold)]">
              🌱 Pergunta-semente da Esfinge
            </span>
          </>
        ) : (
          <>
            <span className="font-medium text-[var(--text)]">{topic.studentName}</span>
            {topic.authorKind === "guest" && (
              <span className="rounded-full bg-[var(--gold-bg)] px-2.5 py-0.5 font-bold text-[var(--gold)]">
                VISITANTE{topic.guestRole ? ` · ${topic.guestRole}` : ""}
              </span>
            )}
          </>
        )}
        <span className="ml-auto">{formatDate(topic.approvedAt ?? topic.createdAt)}</span>
      </div>
      <h3 className="mt-2.5 font-[family-name:var(--font-display)] text-lg font-semibold leading-snug">
        {topic.title}
      </h3>
      {topic.body && <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">{topic.body}</p>}

      {topic.replies.length > 0 && (
        <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border)] pt-4">
          {topic.replies.map((reply) => (
            <ForumReplyItem key={reply.id} reply={reply} />
          ))}
        </div>
      )}

      <ForumReplyForm topicId={topic.id} studentName={studentName} studentRa={studentRa} authorKind={authorKind} guestRole={guestRole} />
    </article>
  );
}

function ForumReplyItem({ reply }: { reply: ForumReply }) {
  if (reply.kind === "sphinx") {
    // A provocação da Esfinge: ela não responde — ela pergunta. Estilo
    // próprio, dourado, com a guardiã presente ao lado da fala.
    return (
      <div className="flex gap-3 rounded-xl bg-[var(--gold-bg)] px-4 py-3">
        <img
          src={esfinge}
          alt=""
          aria-hidden="true"
          className="h-9 w-9 shrink-0 rounded-full object-cover object-[50%_30%] ring-2 ring-[#e8c766]/80"
        />
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--gold)]">A Esfinge provoca</p>
          <p className="mt-0.5 whitespace-pre-wrap leading-relaxed">{reply.body}</p>
        </div>
      </div>
    );
  }
  return (
    <div
      className={`rounded-xl px-4 py-3 ${reply.isGold ? "bg-[var(--gold-bg)] ring-1 ring-[#e8c766]/70" : "bg-[var(--surface-alt)]"}`}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
        <span className="font-medium text-[var(--text)]">{reply.studentName}</span>
        {reply.authorKind === "guest" && (
          <span className="rounded-full bg-[var(--gold-bg)] px-2.5 py-0.5 font-bold text-[var(--gold)]">
            VISITANTE{reply.guestRole ? ` · ${reply.guestRole}` : ""}
          </span>
        )}
        {reply.isGold && (
          <span className="rounded-full bg-[#e8c766] px-2.5 py-0.5 font-bold text-[#2a1a05]">
            ✦ Intervenção de Ouro
          </span>
        )}
        <span className="ml-auto">{formatDate(reply.approvedAt ?? reply.createdAt)}</span>
      </div>
      <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">{reply.body}</p>
    </div>
  );
}

function ForumReplyForm({
  topicId,
  studentName,
  studentRa,
  authorKind,
  guestRole,
}: {
  topicId: number;
  studentName: string;
  studentRa: string;
  authorKind: AuthorKind;
  guestRole: string;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = useMutation({
    mutationFn: async () =>
      await api.submitForumReply({
        topicId,
        studentName,
        studentRa: authorKind === "guest" ? "" : studentRa,
        authorKind,
        guestRole: authorKind === "guest" ? (guestRole as GuestRole) : undefined,
        body: body.trim(),
      }),
    onSuccess: () => {
      setSent(true);
      setBody("");
      queryClient.invalidateQueries({ queryKey: ["forum-topics"] });
    },
    onError: (err) => setError(`Não consegui enviar. ${err instanceof Error ? err.message : ""}`),
  });

  if (!open) {
    return (
      <div className="mt-4">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium text-[var(--accent)]"
        >
          💬 Responder neste tópico
        </button>
        {sent && (
          <p role="status" className="mt-2 text-sm font-medium text-[var(--gold)]">
            {authorKind === "guest"
              ? "🌱 Resposta recebida! Ela está na fila da moderação — liberada, aparece aqui com o teu selo de visitante (visitantes participam sem pontuar)."
              : "🌱 Resposta recebida! Ela está na fila da moderação — liberada, aparece aqui e vale 5 pontos."}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setError("");
        if (body.trim().length < 3) return setError("Escreve a tua resposta — dialogando com quem veio antes de ti.");
        submit.mutate();
      }}
      className="mt-4 border-t border-[var(--border)] pt-4"
    >
      <label htmlFor={`forum-resposta-${topicId}`} className="block text-sm font-medium">
        A tua resposta, {studentName.split(" ")[0]} — ela espera na moderação antes de aparecer
      </label>
      <textarea
        {...FIELDS.submitForumReply.body}
        id={`forum-resposta-${topicId}`}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={3}
        placeholder="Concordas? Discordas? Que pergunta a resposta do colega te fez nascer?"
        className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
      />
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={submit.isPending}
          className="rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--on-accent)] disabled:opacity-60"
        >
          {submit.isPending ? "Enviando…" : "Enviar para a moderação"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm font-medium"
        >
          Fechar
        </button>
      </div>
    </form>
  );
}

/* A fila do Fórum na Moderação: tópicos e respostas pendentes (com o RA,
   só aqui), aprovar/descartar, o selo de ouro nas respostas — e a gestão
   do ouro nas respostas já publicadas, para destacar (ou desdestacar)
   uma Intervenção de Ouro a qualquer tempo. Fecha com o relatório do
   fórum: pontos e a nota do ciclo de cada aluno, prontos para o
   Classroom. */
function ForumModeracao() {
  const queryClient = useQueryClient();
  const pending = useQuery({ queryKey: ["forum-pending"], queryFn: () => api.listForumPending({ limit: 100 }) });
  const published = useQuery({ queryKey: ["forum-topics"], queryFn: () => api.listForumTopics({ limit: 50 }) });
  const report = useQuery({ queryKey: ["forum-report"], queryFn: () => api.getForumReport({}) });
  const [error, setError] = useState("");

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["forum-pending"] });
    queryClient.invalidateQueries({ queryKey: ["forum-topics"] });
    queryClient.invalidateQueries({ queryKey: ["forum-ranking"] });
    queryClient.invalidateQueries({ queryKey: ["forum-report"] });
  };
  const act = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => await fn(),
    onSuccess: invalidate,
    onError: (err) => setError(`Não consegui concluir. ${err instanceof Error ? err.message : ""}`),
  });
  const run = (fn: () => Promise<unknown>) => {
    setError("");
    act.mutate(fn);
  };

  const pendingTopics = pending.data?.topics ?? [];
  const pendingReplies = pending.data?.replies ?? [];
  const publishedReplies = (published.data?.topics ?? []).flatMap((t) =>
    t.replies
      .filter((r) => r.kind === "student" && r.authorKind === "student")
      .map((r) => ({ reply: r, topicTitle: t.title })),
  );

  return (
    <div className="mt-8">
      <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">Fórum dos Viajantes — fila e ouros</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Nada entra no jardim sem passar por aqui. Aprove ou descarte tópicos e respostas; marque a{" "}
        <strong>Intervenção de Ouro ✦</strong> nas respostas que fizerem a turma pensar (+10 pontos para o autor).
        As sementes 🌱 e as provocações da Esfinge você publica pelos bastidores, com a Iris.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {pending.isPending && <p className="mt-4 text-[var(--dim)]">Carregando a fila do fórum…</p>}
      {pending.data && pendingTopics.length === 0 && pendingReplies.length === 0 && (
        <div className="mt-4 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <p className="font-[family-name:var(--font-display)] text-lg font-semibold">Fila do fórum vazia 🌱</p>
          <p className="mt-1 text-[var(--dim)]">Quando um viajante plantar um tópico ou uma resposta, aparece aqui.</p>
        </div>
      )}
      <div className="mt-4 flex flex-col gap-4">
        {pendingTopics.map((t) => (
          <article key={`ft-${t.id}`} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
              <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 font-bold text-[var(--on-accent)]">TÓPICO</span>
              <span className="font-medium text-[var(--text)]">{t.studentName}</span>
              {t.studentRa && (
                <span className="rounded-full bg-[var(--gold-bg)] px-2.5 py-0.5 font-semibold text-[var(--gold)]">
                  RA {t.studentRa} · conferir
                </span>
              )}
              {t.authorKind === "guest" && (
                <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 font-bold text-[var(--on-accent)]">
                  CONVIDADO{t.guestRole ? ` · ${t.guestRole}` : ""}
                </span>
              )}
              <span className="ml-auto">chegou em {formatDate(t.createdAt)}</span>
            </div>
            <h3 className="mt-2 font-[family-name:var(--font-display)] text-lg font-semibold leading-snug">{t.title}</h3>
            <p className="mt-1 whitespace-pre-wrap leading-relaxed">{t.body}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={act.isPending}
                onClick={() => run(() => api.approveForumTopic({ id: t.id }))}
                className="rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--on-accent)] disabled:opacity-60"
              >
                {t.authorKind === "guest" ? "Aprovar tópico (visitante — sem pontos)" : "Aprovar tópico (10 pts)"}
              </button>
              <button
                type="button"
                disabled={act.isPending}
                onClick={() => run(() => api.dismissForumTopic({ id: t.id }))}
                className="rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm font-medium text-[var(--dim)] disabled:opacity-60"
              >
                Descartar
              </button>
            </div>
          </article>
        ))}
        {pendingReplies.map((r) => (
          <article key={`fr-${r.id}`} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
              <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-0.5 font-bold text-[var(--accent)]">RESPOSTA</span>
              <span className="font-medium text-[var(--text)]">{r.studentName}</span>
              {r.studentRa && (
                <span className="rounded-full bg-[var(--gold-bg)] px-2.5 py-0.5 font-semibold text-[var(--gold)]">
                  RA {r.studentRa} · conferir
                </span>
              )}
              {r.authorKind === "guest" && (
                <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 font-bold text-[var(--on-accent)]">
                  CONVIDADO{r.guestRole ? ` · ${r.guestRole}` : ""}
                </span>
              )}
              <span className="ml-auto">chegou em {formatDate(r.createdAt)}</span>
            </div>
            <p className="mt-2 text-sm text-[var(--dim)]">
              no tópico <strong className="text-[var(--text)]">“{r.topicTitle}”</strong>
            </p>
            <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">{r.body}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={act.isPending}
                onClick={() => run(() => api.approveForumReply({ id: r.id }))}
                className="rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--on-accent)] disabled:opacity-60"
              >
                {r.authorKind === "guest" ? "Aprovar resposta (visitante — sem pontos)" : "Aprovar resposta (5 pts)"}
              </button>
              {r.authorKind === "student" && (
                <button
                  type="button"
                  disabled={act.isPending}
                  onClick={() => run(() => api.setReplyGold({ id: r.id, gold: !r.isGold }))}
                  className="rounded-full bg-[var(--gold-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--gold)] disabled:opacity-60"
                >
                  {r.isGold ? "✦ Ouro marcado (+10)" : "Marcar ouro (+10)"}
                </button>
              )}
              <button
                type="button"
                disabled={act.isPending}
                onClick={() => run(() => api.dismissForumReply({ id: r.id }))}
                className="rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm font-medium text-[var(--dim)] disabled:opacity-60"
              >
                Descartar
              </button>
            </div>
          </article>
        ))}
      </div>

      {publishedReplies.length > 0 && (
        <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
          <h3 className="font-[family-name:var(--font-display)] text-lg font-semibold">Intervenções de Ouro — respostas publicadas</h3>
          <div className="mt-3 flex flex-col gap-2">
            {publishedReplies.map(({ reply, topicTitle }) => (
              <div key={`gold-${reply.id}`} className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--surface-alt)] px-4 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm">
                  <strong>{reply.studentName}</strong> em “{topicTitle}”
                </span>
                <button
                  type="button"
                  disabled={act.isPending}
                  onClick={() => run(() => api.setReplyGold({ id: reply.id, gold: !reply.isGold }))}
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold disabled:opacity-60 ${
                    reply.isGold ? "bg-[#e8c766] text-[#2a1a05]" : "bg-[var(--surface)] text-[var(--gold)]"
                  }`}
                >
                  {reply.isGold ? "✦ Ouro — tocar para retirar" : "Marcar como ouro"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {report.data && report.data.students.length > 0 && (
        <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
          <h3 className="font-[family-name:var(--font-display)] text-lg font-semibold">Relatório do fórum — pontos e nota do ciclo</h3>
          <ul className="mt-2 flex flex-col gap-1 text-sm text-[var(--dim)]">
            {report.data.students.map((s) => (
              <li key={`${s.name}-${s.ra}`}>
                <strong className="text-[var(--text)]">{s.name}</strong>
                {s.ra ? ` (RA ${s.ra})` : ""} — {s.topics} {s.topics === 1 ? "tópico" : "tópicos"}, {s.replies}{" "}
                {s.replies === 1 ? "resposta" : "respostas"}, {s.golds} ✦ · <strong className="text-[var(--text)]">{s.points} pts</strong>{" "}
                · nota {s.nota.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-[var(--dim)]">
            Nota do ciclo = pontos ÷ 3, teto 10 — o relatório por ciclo (até a NP1; até a NP2) a Iris gera pelos bastidores.
          </p>
        </div>
      )}
    </div>
  );
}

function Moderacao() {
  const pending = useQuery({ queryKey: ["pending"], queryFn: () => api.listPending({ limit: 100 }) });
  const report = useQuery({ queryKey: ["report"], queryFn: () => api.getReport({}) });

  return (
    <section aria-label="Moderação e relatório" className="mt-4">
      {report.data && <ReportSummary report={report.data} />}

      <MaterialsManager />

      <SugestoesPrivadas />

      <ForumModeracao />

      <h2 className="mt-6 font-[family-name:var(--font-display)] text-xl font-semibold">Fila de moderação</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Nada aparece no mural sem passar por aqui. Cada pergunta traz o RA do aluno só nesta área, para você
        conferir com a lista oficial da turma — o RA nunca vai para o mural, onde aparece apenas o nome. Escreva
        a resposta da Esfinge (preparada nos bastidores e aprovada por você) e publique — ou descarte o que for duplicado
        ou fora do tema.
      </p>

      {pending.isPending && <p className="mt-4 text-[var(--dim)]">Carregando a fila…</p>}
      {pending.error && (
        <p className="mt-4 rounded-xl bg-[var(--surface)] px-4 py-3 text-sm leading-relaxed text-[var(--dim)]">
          Não consegui carregar a fila. Esta é a área restrita do Prof. Bene — é só nela que os RAs dos alunos
          aparecem, para a conferência dele. Se você é aluno, volte para a Sala dos Mestres: o restante da página
          é seu.
        </p>
      )}
      {pending.data && pending.data.questions.length === 0 && (
        <div className="mt-4 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center">
          <p className="font-[family-name:var(--font-display)] text-lg font-semibold">Fila vazia — tudo respondido 🎉</p>
          <p className="mt-1 text-[var(--dim)]">Quando um aluno deixar uma dúvida nova, ela aparece aqui, na ordem em que chegou.</p>
        </div>
      )}
      <div className="mt-4 flex flex-col gap-4">
        {pending.data?.questions.map((q) => (
          <PendingCard key={q.id} question={q} />
        ))}
      </div>
    </section>
  );
}

function ReportSummary({ report }: { report: Report }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
      <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">Relatório da Esfinge para o Prof. Bene</h2>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <span className="rounded-full bg-[var(--gold-bg)] px-3 py-1 font-semibold text-[var(--gold)]">
          {report.pendingCount} aguardando
        </span>
        <span className="rounded-full bg-[var(--surface-alt)] px-3 py-1 font-semibold text-[var(--accent)]">
          {report.answeredCount} respondidas
        </span>
        <span className="rounded-full bg-[var(--surface-alt)] px-3 py-1 font-medium text-[var(--dim)]">
          {report.dismissedCount} descartadas
        </span>
      </div>
      {report.askers.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-semibold">Quem mais perguntou</p>
          <ul className="mt-1 text-sm text-[var(--dim)]">
            {report.askers.map((a) => (
              <li key={`${a.name}-${a.ra}`}>
                {a.name}
                {a.ra ? ` (RA ${a.ra})` : ""} — {a.count} {a.count === 1 ? "pergunta" : "perguntas"}
              </li>
            ))}
          </ul>
        </div>
      )}
      {report.topics.length > 0 && (
        <div className="mt-3">
          <p className="text-sm font-semibold">Temas que mais aparecem</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {report.topics.map((t) => (
              <span key={t.topic} className="rounded-full bg-[var(--surface-alt)] px-3 py-1 text-xs font-medium text-[var(--accent)]">
                {t.topic} · {t.count}
              </span>
            ))}
          </div>
        </div>
      )}
      {report.pendingCount === 0 && report.answeredCount === 0 && (
        <p className="mt-3 text-sm text-[var(--dim)]">
          Ainda não chegou nenhuma pergunta — o relatório ganha vida com a primeira dúvida da turma.
        </p>
      )}
    </div>
  );
}

function PendingCard({ question }: { question: PendingQuestion }) {
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [confirmingDismiss, setConfirmingDismiss] = useState(false);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["pending"] });
    queryClient.invalidateQueries({ queryKey: ["answered"] });
    queryClient.invalidateQueries({ queryKey: ["report"] });
  };

  const publish = useMutation({
    mutationFn: async () => await api.publishAnswer({ id: question.id, answer: answer.trim() }),
    onSuccess: invalidate,
    onError: (err) => setError(`Não consegui publicar. ${err instanceof Error ? err.message : ""}`),
  });
  const dismiss = useMutation({
    mutationFn: async () => await api.dismissQuestion({ id: question.id }),
    onSuccess: invalidate,
    onError: (err) => setError(`Não consegui descartar. ${err instanceof Error ? err.message : ""}`),
  });

  return (
    <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
        <span className="font-medium text-[var(--text)]">{question.studentName}</span>
        {/* RA visível só aqui, na área do professor, para conferência com a lista oficial. */}
        {question.studentRa && (
          <span className="rounded-full bg-[var(--gold-bg)] px-2.5 py-0.5 font-semibold text-[var(--gold)]">
            RA {question.studentRa} · conferir
          </span>
        )}
        {question.authorKind === "guest" && (
          <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 font-bold text-[var(--on-accent)]">
            CONVIDADO{question.guestRole ? ` · ${question.guestRole}` : ""}
          </span>
        )}
        {question.topic && (
          <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-0.5 font-medium text-[var(--accent)]">
            {question.topic}
          </span>
        )}
        <span className="ml-auto">chegou em {formatDate(question.createdAt)}</span>
      </div>
      <h3 className="mt-2 font-[family-name:var(--font-display)] text-lg font-semibold leading-snug">{question.body}</h3>

      <label htmlFor={`resposta-${question.id}`} className="mt-4 block text-sm font-medium">
        Resposta da Esfinge
      </label>
      <textarea
        {...FIELDS.publishAnswer.answer}
        id={`resposta-${question.id}`}
        value={answer}
        onChange={(event) => setAnswer(event.target.value)}
        rows={4}
        placeholder="Escreva a resposta que será publicada no mural, embaixo desta pergunta."
        className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
      />
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={publish.isPending || !answer.trim()}
          onClick={() => {
            setError("");
            if (!answer.trim()) {
              setError("Escreva a resposta antes de publicar.");
              return;
            }
            publish.mutate();
          }}
          className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-medium text-[var(--on-accent)] disabled:opacity-60"
        >
          {publish.isPending ? "Publicando…" : "Publicar resposta"}
        </button>
        {confirmingDismiss ? (
          <>
            <span className="text-sm text-[var(--dim)]">Descartar esta pergunta?</span>
            <button
              type="button"
              disabled={dismiss.isPending}
              onClick={() => dismiss.mutate()}
              className="rounded-full bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              Sim, descartar
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDismiss(false)}
              className="rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
            >
              Voltar
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingDismiss(true)}
            className="rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm font-medium text-[var(--dim)]"
          >
            Descartar
          </button>
        )}
      </div>
    </article>
  );
}
