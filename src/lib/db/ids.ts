import { customAlphabet } from "nanoid";

const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";
const nano = customAlphabet(alphabet, 20);

const prefixes = {
  organization: "org",
  member: "mem",
  contact: "ct",
  conversation: "cv",
  message: "msg",
  lead: "ld",
  stage: "stg",
  leadStageEvent: "lse",
  credentials: "cred",
  agentProfile: "agp",
  accessLink: "alk",
  adSpend: "spd",
  repasoEnviado: "rps",
  payment: "pay",
  teamAudit: "tau",
  kbEntry: "kb",
  template: "tpl",
  testRun: "run",
  testCase: "case",
  mediaAsset: "ma",
  // 015 — motor de agenda
  calendarSettings: "cal",
  booking: "bk",
  offeredSlot: "ofs",
  // 146 — agenda por recurso
  agendaResource: "res",
  // 151 — la consulta al sistema del negocio
  consultaExterna: "cext",
  zoomCredentials: "zcred",
  googleCredentials: "gcred",
  // 016 — atribución de anuncios
  adAttribution: "att",
  conversionEvent: "cve",
  capiSettings: "capi",
  // Ajustes → IA (issue #85)
  aiCredentials: "aicred",
  aiUsage: "aiuse",
  // 021 — despacho al cerebro
  dispatch: "dsp",
  // 026 — el aviso de que una conversación se eliminó
  olvido: "olv",
  /**
   * 127 — El cuestionario de puesta en marcha que completa un cliente ANTES de
   * existir como organización. Se llama «cuestionario» y no «onboarding»
   * porque `onboarding` ya es la guía de inicio DENTRO del CRM
   * (`src/server/onboarding/guide.ts`): son dos cosas distintas y compartir el
   * nombre las confunde. El subdominio público sí es `onboarding.…`, que es
   * como lo llama el dueño de cara al cliente.
   */
  cuestionario: "cue",
  /** La llave que viaja en la URL. 20 caracteres de 36: no se adivina. */
  cuestionarioLlave: "cuek",
  /**
   * 166 — Un archivo que el negocio reparte: su catálogo, su brochure, su menú.
   *
   * Entidad propia y no un `mediaAsset` marcado: un `mediaAsset` es algo que
   * pasó UNA vez en una conversación, y esto es algo que el negocio manda
   * MUCHAS veces. Mezclarlos obligaría a filtrar los adjuntos de los clientes
   * en cada listado, y un olvido ahí publica la foto que mandó alguien.
   */
  archivoDelNegocio: "arc",
  /** 167 — Una carga de la lista de precios semanal (Excel o recálculo). */
  listaPreciosCarga: "lpc",
} as const;

export type IdKind = keyof typeof prefixes;

export function newId(kind: IdKind): string {
  return `${prefixes[kind]}_${nano()}`;
}
