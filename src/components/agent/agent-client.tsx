"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Cable, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { BrainStatusCard } from "@/components/agent/brain-status-card";
import {
  externalAnswerLabel,
  externalAnswering,
  externalDown,
  type BrainStatusDto,
} from "@/lib/brain-status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

type Profile = {
  enabled: boolean;
  name: string;
  tone: string | null;
  instructions: string | null;
  escalationRules: string | null;
  greeting: string | null;
};

type KbEntry = {
  id: string;
  kind: "qa" | "block";
  question: string | null;
  answer: string | null;
  content: string | null;
};

export function AgentClient() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [aiMensaje, setAiMensaje] = useState<string | null>(null);
  const [entries, setEntries] = useState<KbEntry[]>([]);
  // 167 — Las entradas que genera la lista de precios (vacío sin la bandera).
  const [listaPreciosIds, setListaPreciosIds] = useState<string[]>([]);
  const [kbSize, setKbSize] = useState<{ chars: number; warnAt: number; warning: boolean } | null>(null);
  const [saved, setSaved] = useState(false);
  // 117 — A quién avisar cuando escala. Vive en la organización, no en el
  // perfil del agente, así que viaja aparte en la misma respuesta.
  const [avisos, setAvisos] = useState<{
    phone: string | null;
    name: string | null;
  }>({ phone: null, name: null });
  // «Quién responde»: se refresca solo, porque la última llamada del cerebro
  // externo y su /health cambian sin que nadie toque esta pantalla.
  const [brain, setBrain] = useState<BrainStatusDto | null>(null);

  const loadBrain = useCallback(async () => {
    const b = await fetch("/api/agent/brain-status")
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    setBrain(b);
  }, []);

  const refetch = useCallback(async () => {
    const [p, kb, size] = await Promise.all([
      fetch("/api/agent/profile").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/kb").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/kb/size").then((r) => (r.ok ? r.json() : null)),
      loadBrain(),
    ]).catch(() => [null, null, null]);
    if (p) {
      setProfile(p.profile);
      setAiConfigured(p.aiConfigured);
      setAiMensaje(p.aiMensaje ?? null);
      setAvisos(p.avisos ?? { phone: null, name: null });
    }
    if (kb) {
      setEntries(kb.entries);
      setListaPreciosIds(kb.listaPreciosIds ?? []);
    }
    if (size) setKbSize(size);
  }, [loadBrain]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  useEffect(() => {
    const id = setInterval(() => void loadBrain(), 30_000);
    return () => clearInterval(id);
  }, [loadBrain]);

  if (!profile) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Cargando…
      </div>
    );
  }

  async function saveProfile(
    patch: Partial<Profile> & { alertPhone?: string | null; alertName?: string | null }
  ) {
    await fetch("/api/agent/profile", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    }).catch(() => null);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    void refetch();
  }

  // Sin token de IA, este aviso pedía configurarlo aunque contestara un
  // cerebro externo, y eso mentía. Con uno contestando, se dice eso; con uno
  // caído, ya lo dice la tarjeta de arriba.
  const aiCallout = aiConfigured
    ? null
    : brain && externalAnswering(brain)
      ? "externo"
      : brain && externalDown(brain)
        ? null
        : "configurar";

  return (
    <div className="h-full overflow-y-auto">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-6 sm:py-4">
        <h2 className="text-[17px] font-bold tracking-tight">Agente de IA</h2>
        <div className="flex items-center gap-3">
          {saved && <span className="text-xs text-primary">Guardado ✓</span>}
          <span className="text-sm text-muted-foreground">
            {profile.enabled ? "Encendido" : "Apagado"}
          </span>
          {/* El interruptor compartido (#53): el pomo propio de aquí era
              `absolute` sin `left`, arrancaba del centro de la pista y
              encendido quedaba afuera. */}
          {/* Encender exige IA; APAGAR se puede siempre. Con la llave pausada
              (#85) el agente sigue «encendido» sin poder pensar, y un
              interruptor bloqueado dejaría al dueño sin forma de callarlo. */}
          <Switch
            checked={profile.enabled}
            disabled={!aiConfigured && !profile.enabled}
            label="Agente encendido"
            onCheckedChange={(enabled) => void saveProfile({ enabled })}
          />
        </div>
      </header>

      {brain && (
        <div className="mx-4 mt-4 sm:mx-6 sm:mt-6">
          <BrainStatusCard status={brain} />
        </div>
      )}

      {aiCallout === "externo" && brain && (
        <div className="mx-4 mt-4 rounded-lg border border-brand-soft bg-brand-tint p-5 text-center sm:mx-6 sm:mt-6 sm:p-6">
          <Cable className="mx-auto mb-2 h-8 w-8 text-primary" strokeWidth={1.7} />
          <p className="font-medium">{externalAnswerLabel(brain)}</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            No necesitas el agente incluido: el comportamiento y el conocimiento
            que dejes aquí abajo quedan disponibles para tu cerebro externo por
            la API.
          </p>
        </div>
      )}
      {aiCallout === "configurar" && (
        <div className="mx-4 mt-4 rounded-lg border border-brand-soft bg-brand-tint p-5 text-center sm:mx-6 sm:mt-6 sm:p-6">
          <Sparkles className="mx-auto mb-2 h-8 w-8 text-primary" />
          <p className="font-medium">
            {aiMensaje ? "Tu agente no puede contestar" : "Configura tu proveedor de IA para activar el agente"}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {aiMensaje ??
              "Elige el proveedor, el modelo y pega tu llave: sin reiniciar nada."}{" "}
            Mientras tanto puedes dejar listo el comportamiento y el conocimiento aquí
            abajo.
          </p>
          <Link
            href="/settings/ai"
            className="mt-3 inline-block text-sm font-medium text-brand-text underline underline-offset-2"
          >
            Ir a Ajustes → IA →
          </Link>
        </div>
      )}

      {/*
        Dos columnas y TRES tarjetas hacían que el conocimiento cayera solo a
        la izquierda, dejando media pantalla en blanco a la derecha. La
        columna izquierda apila lo que configura al agente; la derecha es para
        el conocimiento, que es la que crece sin techo.
      */}
      <div className="grid gap-4 p-4 sm:gap-6 sm:p-6 lg:grid-cols-2 lg:items-start">
        <div className="flex flex-col gap-4 sm:gap-6">
          <ProfileSection profile={profile} onSave={saveProfile} />
          <AvisoSection avisos={avisos} onSave={saveProfile} />
        </div>
        <KbSection entries={entries} listaPreciosIds={listaPreciosIds} kbSize={kbSize} onChanged={() => void refetch()} />
      </div>
    </div>
  );
}

function ProfileSection({
  profile,
  onSave,
}: {
  profile: Profile;
  onSave: (
    patch: Partial<Profile> & { alertPhone?: string | null; alertName?: string | null }
  ) => Promise<void>;
}) {
  const [form, setForm] = useState(profile);
  useEffect(() => setForm(profile), [profile]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Comportamiento</CardTitle>
        <CardDescription>
          Cómo se presenta y actúa el agente al responder a tus clientes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="agent-name">Nombre del agente</Label>
          <Input
            id="agent-name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="agent-tone">Tono</Label>
          <Input
            id="agent-tone"
            placeholder="p. ej. cercano y directo, con usted"
            value={form.tone ?? ""}
            onChange={(e) => setForm({ ...form, tone: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="agent-instructions">Instrucciones</Label>
          <Textarea
            id="agent-instructions"
            rows={5}
            placeholder="Qué debe y no debe hacer el agente…"
            value={form.instructions ?? ""}
            onChange={(e) => setForm({ ...form, instructions: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="agent-escalation">Reglas de escalado</Label>
          <Textarea
            id="agent-escalation"
            rows={3}
            placeholder="Cuándo pasar la conversación a un humano…"
            value={form.escalationRules ?? ""}
            onChange={(e) => setForm({ ...form, escalationRules: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="agent-greeting">Saludo</Label>
          <Input
            id="agent-greeting"
            placeholder="Saludo para conversaciones nuevas"
            value={form.greeting ?? ""}
            onChange={(e) => setForm({ ...form, greeting: e.target.value })}
          />
        </div>
        <Button onClick={() => void onSave(form)}>Guardar comportamiento</Button>
      </CardContent>
    </Card>
  );
}

function KbSection({
  entries,
  listaPreciosIds,
  kbSize,
  onChanged,
}: {
  entries: KbEntry[];
  listaPreciosIds: string[];
  kbSize: { chars: number; warnAt: number; warning: boolean } | null;
  onChanged: () => void;
}) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [block, setBlock] = useState("");

  async function addQa() {
    if (!question.trim() || !answer.trim()) return;
    await fetch("/api/kb", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "qa", question, answer }),
    }).catch(() => null);
    setQuestion("");
    setAnswer("");
    onChanged();
  }

  async function addBlock() {
    if (!block.trim()) return;
    await fetch("/api/kb", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "block", content: block }),
    }).catch(() => null);
    setBlock("");
    onChanged();
  }

  async function remove(id: string) {
    await fetch(`/api/kb/${id}`, { method: "DELETE" }).catch(() => null);
    onChanged();
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Knowledge base</CardTitle>
            <CardDescription>
              La única fuente de verdad del agente: lo que no está aquí, no lo
              afirma.
            </CardDescription>
          </div>
          {kbSize && (
            <Badge variant={kbSize.warning ? "warning" : "secondary"}>
              {kbSize.chars.toLocaleString("es-MX")} caracteres
            </Badge>
          )}
        </div>
        {kbSize?.warning && (
          <p className="text-xs text-warning-text">
            El conocimiento se acerca al límite del contexto del modelo (v1 lo
            inyecta completo en cada turno). Considera depurar entradas.
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2 rounded-md border p-3">
          <p className="text-sm font-medium">Nueva pregunta / respuesta</p>
          <Input
            placeholder="Pregunta (p. ej. ¿Hacen envíos?)"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <Textarea
            placeholder="Respuesta"
            rows={2}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
          />
          <Button
            size="sm"
            onClick={() => void addQa()}
            disabled={!question.trim() || !answer.trim()}
          >
            <Plus className="h-4 w-4" /> Agregar P/R
          </Button>
        </div>

        <div className="space-y-2 rounded-md border p-3">
          <p className="text-sm font-medium">Nuevo bloque de texto libre</p>
          <Textarea
            placeholder="Horarios, direcciones, políticas…"
            rows={3}
            value={block}
            onChange={(e) => setBlock(e.target.value)}
          />
          <Button size="sm" onClick={() => void addBlock()} disabled={!block.trim()}>
            <Plus className="h-4 w-4" /> Agregar bloque
          </Button>
        </div>

        <ul className="space-y-2">
          {entries.map((e) => (
            <EntryRow
              key={e.id}
              entry={e}
              generada={listaPreciosIds.includes(e.id)}
              onChanged={onChanged}
              onRemove={() => void remove(e.id)}
            />
          ))}
          {entries.length === 0 && (
            <p className="py-2 text-center text-xs text-muted-foreground">
              Sin entradas todavía: agrega lo que el agente debe saber.
            </p>
          )}
        </ul>
      </CardContent>
    </Card>
  );
}


/**
 * Los topes del servidor (`src/app/api/kb/[id]/route.ts`), repetidos aquí a
 * propósito: sin ellos el guardado se rechaza con un 400 y la persona no
 * sabe cuál de los tres campos se pasó ni por cuánto.
 */
const TOPE_PREGUNTA = 500;
const TOPE_RESPUESTA = 4000;
const TOPE_BLOQUE = 8000;

/**
 * Una entrada del conocimiento: se lee, se edita en el sitio y se borra.
 *
 * **Editar llegó tarde y se notó.** El `PATCH /api/kb/{id}` existía desde el
 * principio y ningún botón lo llamaba, así que corregir una coma era borrar
 * la entrada y volver a escribirla. El 30-dic, para cambiar la fecha de
 * inicio de Robótica, eso significaba recrear a mano un bloque de 4.200
 * caracteres de Colegio Cerritos — y el bloque recreado se habría ido al
 * final de la lista, porque el alta agrega al final. Editar en el sitio
 * conserva el texto y el orden.
 *
 * Las entradas que genera la lista de precios NO se editan: la próxima carga
 * las reemplaza y el cambio se perdería sin que nadie se entere. Ahí el botón
 * no aparece, y el cartel que ya estaba dice dónde se cambian de verdad.
 */
function EntryRow({
  entry,
  generada,
  onChanged,
  onRemove,
}: {
  entry: KbEntry;
  generada: boolean;
  onChanged: () => void;
  onRemove: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [content, setContent] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const esQa = entry.kind === "qa";

  function abrir() {
    // Se parte SIEMPRE de lo guardado. Si una edición anterior se canceló, el
    // borrador que quedó en memoria no es lo que el agente está usando, y
    // mostrarlo como si lo fuera es la forma de publicar algo sin querer.
    setQuestion(entry.question ?? "");
    setAnswer(entry.answer ?? "");
    setContent(entry.content ?? "");
    setError(null);
    setEditando(true);
  }

  const pregunta = question.trim();
  const respuesta = answer.trim();
  const bloque = content.trim();
  const vacio = esQa ? !pregunta || !respuesta : !bloque;
  const excedido = esQa
    ? pregunta.length > TOPE_PREGUNTA || respuesta.length > TOPE_RESPUESTA
    : bloque.length > TOPE_BLOQUE;
  const largo = esQa ? respuesta.length : bloque.length;
  const tope = esQa ? TOPE_RESPUESTA : TOPE_BLOQUE;

  async function guardar() {
    if (vacio || excedido || guardando) return;
    setGuardando(true);
    setError(null);
    const res = await fetch(`/api/kb/${entry.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        esQa ? { question: pregunta, answer: respuesta } : { content: bloque }
      ),
    }).catch(() => null);
    setGuardando(false);
    if (!res?.ok) {
      // Importa decir qué quedó vigente: si no, se cierra la pantalla
      // creyendo que el agente ya cambió.
      setError(
        "No se pudo guardar. El agente sigue usando el texto anterior; probá de nuevo."
      );
      return;
    }
    setEditando(false);
    onChanged();
  }

  if (!editando) {
    return (
      <li className="flex items-start gap-2 rounded-md border p-3">
        <div className="min-w-0 flex-1 text-sm">
          {esQa ? (
            <>
              <p className="font-medium">{entry.question}</p>
              <p className="mt-0.5 text-muted-foreground">{entry.answer}</p>
            </>
          ) : (
            <>
              {generada && (
                <p className="mb-1 text-xs font-medium text-text-3">
                  Generado por la lista de precios · se reemplaza en cada carga; se cambia desde Ajustes → Lista de precios
                </p>
              )}
              <p className="whitespace-pre-wrap text-muted-foreground">{entry.content}</p>
            </>
          )}
        </div>
        {!generada && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Editar entrada"
            onClick={abrir}
          >
            <Pencil className="h-4 w-4" />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Eliminar entrada"
          onClick={onRemove}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </li>
    );
  }

  return (
    <li className="space-y-2 rounded-md border border-accent-soft bg-accent-tint p-3">
      {esQa ? (
        <>
          <Input
            aria-label="Pregunta"
            value={question}
            onChange={(ev) => setQuestion(ev.target.value)}
          />
          <Textarea
            aria-label="Respuesta"
            rows={filasPara(answer)}
            value={answer}
            onChange={(ev) => setAnswer(ev.target.value)}
          />
        </>
      ) : (
        <Textarea
          aria-label="Contenido"
          rows={filasPara(content)}
          value={content}
          onChange={(ev) => setContent(ev.target.value)}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          className={
            excedido
              ? "text-xs font-medium text-danger-text"
              : "text-xs text-text-3"
          }
        >
          {largo.toLocaleString("es-MX")} de {tope.toLocaleString("es-MX")} caracteres
          {excedido && " · hay que recortar para poder guardar"}
        </p>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditando(false)}
            disabled={guardando}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            onClick={() => void guardar()}
            disabled={vacio || excedido || guardando}
          >
            {guardando ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-danger-text">
          {error}
        </p>
      )}
    </li>
  );
}

/**
 * Alto del cuadro de texto. Un bloque de 4.200 caracteres en tres filas se
 * edita a ciegas; uno de una línea no necesita media pantalla. Se mira el
 * texto, con un techo para que la entrada más larga no empuje al resto de la
 * lista fuera de la vista.
 *
 * **60 caracteres por renglón, medidos, no estimados.** La primera versión
 * suponía 90 y en producción se quedó corta: la respuesta de la colonia, de
 * 253 caracteres, abrió en cuatro filas con la última línea cortada. El
 * cuadro vive en una columna angosta y el texto envuelve antes de lo que
 * sugiere su largo. Quedarse largo no molesta a nadie; quedarse corto obliga
 * a desplazarse dentro del cuadro, que es justo lo que este botón vino a
 * evitar.
 */
export function filasPara(texto: string): number {
  const lineas = texto.split("\n").length + Math.floor(texto.length / 60);
  return Math.min(22, Math.max(3, lineas + 1));
}


/**
 * 117 — A quién avisar cuando una conversación necesita a una persona.
 *
 * Vacío apaga la función, y eso se dice en la pantalla: un campo en blanco
 * que no explica nada parece algo sin terminar, no una decisión.
 */
function AvisoSection({
  avisos,
  onSave,
}: {
  avisos: { phone: string | null; name: string | null };
  onSave: (patch: {
    alertPhone?: string | null;
    alertName?: string | null;
  }) => Promise<void>;
}) {
  const [phone, setPhone] = useState(avisos.phone ?? "");
  const [name, setName] = useState(avisos.name ?? "");
  const [guardado, setGuardado] = useState(false);
  useEffect(() => {
    setPhone(avisos.phone ?? "");
    setName(avisos.name ?? "");
  }, [avisos]);

  const encendido = Boolean(avisos.phone);
  /**
   * Un botón que siempre se puede apretar no distingue «guardado» de «sin
   * guardar», y el acuse de la pantalla vive arriba del todo, lejos de aquí:
   * el dueño guardó y no supo si había guardado. El botón apagado cuando no
   * hay nada que guardar es la respuesta, y el acuse va al lado.
   */
  const sinCambios =
    phone.trim() === (avisos.phone ?? "").trim() &&
    name.trim() === (avisos.name ?? "").trim();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Aviso de atención humana</CardTitle>
        <CardDescription>
          {encendido
            ? "Cuando una conversación necesite a una persona, llega un WhatsApp a este número con el motivo."
            : "Sin número, nadie recibe aviso: la escalada solo se ve entrando a la Bandeja."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="aviso-phone">Número que recibe el aviso</Label>
          <Input
            id="aviso-phone"
            placeholder="+595 981 123456"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Con código de país. Dejalo vacío para no recibir avisos.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="aviso-name">A nombre de quién</Label>
          <Input
            id="aviso-name"
            placeholder="David"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Es el saludo del mensaje: «Hola David: la conversación con…».
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            disabled={sinCambios}
            onClick={async () => {
              await onSave({
                alertPhone: phone || null,
                alertName: name || null,
              });
              setGuardado(true);
              setTimeout(() => setGuardado(false), 2500);
            }}
          >
            Guardar aviso
          </Button>
          {guardado && (
            <span className="text-xs text-primary">Guardado ✓</span>
          )}
          {!guardado && sinCambios && encendido && (
            <span className="text-xs text-muted-foreground">
              Guardado. Los avisos van a {avisos.phone}.
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
