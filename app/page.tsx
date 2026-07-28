"use client";

import { useEffect, useRef, useState } from "react";
import {
  createFlashcards,
  isDue,
  reviewCard,
  type Flashcard,
  type GeneratedCard,
  type Rating,
} from "@/lib/scheduler";

const STORAGE_KEY = "flasher:cards";

type PdfPage = {
  number: number;
  thumbnail: string;
  text: string;
  selected: boolean;
};

const ratings: Array<{ value: Rating; label: string; hint: string; color: string }> = [
  { value: "again", label: "Otra vez", hint: "5 min", color: "border-red-300 bg-red-50 text-red-800" },
  { value: "hard", label: "Difícil", hint: "repetir", color: "border-amber-300 bg-amber-50 text-amber-900" },
  { value: "good", label: "Bien", hint: "avanzar", color: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  { value: "easy", label: "Fácil", hint: "graduar", color: "border-sky-300 bg-sky-50 text-sky-900" },
];

function validCards(value: unknown): value is Flashcard[] {
  return (
    Array.isArray(value) &&
    value.every(
      (card) =>
        typeof card === "object" &&
        card !== null &&
        typeof (card as Flashcard).id === "string" &&
        typeof (card as Flashcard).front === "string" &&
        typeof (card as Flashcard).back === "string" &&
        typeof (card as Flashcard).dueAt === "string",
    )
  );
}

function beep() {
  try {
    const AudioContextClass = window.AudioContext;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 720;
    gain.gain.setValueAtTime(0.12, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.22);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.22);
    oscillator.addEventListener("ended", () => void context.close());
  } catch {
    // Browsers may block audio until the first user gesture.
  }
}

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [mode, setMode] = useState<"text" | "pdf">("text");
  const [text, setText] = useState("");
  const [pdfName, setPdfName] = useState("");
  const [pdfPages, setPdfPages] = useState<PdfPage[]>([]);
  const [readingPdf, setReadingPdf] = useState(false);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const [notifications, setNotifications] = useState<NotificationPermission | "unsupported">("default");
  const notified = useRef(new Set<string>());

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      if (validCards(saved)) setCards(saved);
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
    setNotifications("Notification" in window ? Notification.permission : "unsupported");
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    const checkDue = () => {
      const now = new Date();
      setClock(now.getTime());
      const newDue = cards.filter((card) => {
        const key = `${card.id}:${card.dueAt}`;
        if (!isDue(card, now) || notified.current.has(key)) return false;
        notified.current.add(key);
        return true;
      });

      if (newDue.length > 0) {
        beep();
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("Flasher: es hora de repasar", {
            body: `${newDue.length} tarjeta${newDue.length === 1 ? " está" : "s están"} lista${newDue.length === 1 ? "" : "s"}.`,
            tag: "flasher-review",
          });
        }
      }
    };

    checkDue();
    const timer = window.setInterval(checkDue, 30_000);
    return () => window.clearInterval(timer);
  }, [cards, mounted]);

  const persist = (next: Flashcard[]) => {
    setCards(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  const dueCards = cards
    .filter((card) => isDue(card, new Date(clock)))
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  const current = dueCards[0];
  const selectedPages = pdfPages.filter((page) => page.selected);

  const loadPdf = async (file: File) => {
    setReadingPdf(true);
    setError("");
    setPdfName(file.name);
    setPdfPages([]);
    let stage = "importar PDF.js";
    try {
      const pdfjsUrl = "/pdf.min.mjs";
      const pdfjs = (await import(/* webpackIgnore: true */ pdfjsUrl)) as typeof import("pdfjs-dist");
      stage = "configurar el worker";
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      stage = "abrir el documento";
      const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      const pages: PdfPage[] = [];

      for (let number = 1; number <= document.numPages; number += 1) {
        stage = `abrir la página ${number}`;
        const page = await document.getPage(number);
        const viewport = page.getViewport({ scale: 0.35 });
        const canvas = window.document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        stage = `renderizar la página ${number}`;
        await page.render({ canvas, viewport }).promise;
        stage = `extraer el texto de la página ${number}`;
        const content = await page.getTextContent();
        const pageText = content.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        stage = `crear la miniatura de la página ${number}`;
        pages.push({ number, thumbnail: canvas.toDataURL("image/jpeg", 0.72), text: pageText, selected: true });
      }

      setPdfPages(pages);
    } catch (caught) {
      const details = caught instanceof Error
        ? { stage, name: caught.name, message: caught.message, stack: caught.stack }
        : { stage, name: "Error desconocido", message: String(caught), stack: undefined };
      console.error("Error al leer el PDF:", details, caught);
      const reason = caught instanceof Error ? caught.message : String(caught);
      setError(`No pude leer ese PDF al ${stage}: ${reason}`);
      setPdfName("");
    } finally {
      setReadingPdf(false);
    }
  };

  const generate = async () => {
    const source = mode === "text" ? text.trim() : selectedPages.map((page) => page.text).join("\n\n").trim();
    if (source.length < 50) {
      setError("Necesito al menos 50 caracteres para crear tarjetas útiles.");
      return;
    }
    if (source.length > 20_000) {
      setError("El texto seleccionado supera 20,000 caracteres. Elige menos páginas o acorta el texto.");
      return;
    }

    setGenerating(true);
    setError("");
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: source }),
      });
      const data: { flashcards?: GeneratedCard[]; error?: string } = await response.json();
      if (!response.ok || !data.flashcards) throw new Error(data.error || "No se generaron tarjetas.");
      persist([...createFlashcards(data.flashcards), ...cards]);
      setRevealed(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No fue posible generar las tarjetas.");
    } finally {
      setGenerating(false);
    }
  };

  const rate = (rating: Rating) => {
    if (!current) return;
    persist(cards.map((card) => (card.id === current.id ? reviewCard(card, rating) : card)));
    setRevealed(false);
    setClock(Date.now());
  };

  const enableNotifications = async () => {
    if (!("Notification" in window)) return;
    beep();
    setNotifications(await Notification.requestPermission());
  };

  const clearCards = () => {
    if (window.confirm("¿Borrar todas las tarjetas y su progreso?")) {
      persist([]);
      notified.current.clear();
      setRevealed(false);
    }
  };

  if (!mounted) return <main className="min-h-screen" aria-busy="true" />;

  return (
    <main className="min-h-screen px-4 py-6 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-5 border-b border-[#17211b]/15 pb-5">
          <div>
            <div className="mb-2 flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-[#173f2b] font-mono text-sm font-bold text-[#f5f0df]">F</span>
              <p className="font-mono text-xs uppercase tracking-[0.28em] text-[#526157]">memoria activa</p>
            </div>
            <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-6xl">Flasher</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#526157] sm:text-base">
              Convierte tus apuntes en preguntas y vuelve a ellas justo antes de olvidarlas.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <span className="rounded-full border border-[#17211b]/20 bg-white/60 px-3 py-2"><strong>{dueCards.length}</strong> pendientes</span>
            <span className="rounded-full border border-[#17211b]/20 bg-white/60 px-3 py-2"><strong>{cards.length}</strong> totales</span>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(420px,1.1fr)]">
          <section className="rounded-[1.75rem] border border-[#17211b]/15 bg-[#fbfaf5] p-5 shadow-[0_18px_60px_rgba(23,33,27,0.08)] sm:p-7">
            <div className="mb-6 flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#718077]">01 / Crear</p>
                <h2 className="mt-1 font-serif text-2xl font-semibold">Carga el material</h2>
              </div>
              <div className="flex rounded-full bg-[#e7e3d9] p-1" role="tablist" aria-label="Fuente del contenido">
                {(["text", "pdf"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={mode === item}
                    onClick={() => { setMode(item); setError(""); }}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition ${mode === item ? "bg-[#173f2b] text-white" : "text-[#526157] hover:text-[#17211b]"}`}
                  >
                    {item === "text" ? "Pegar texto" : "Subir PDF"}
                  </button>
                ))}
              </div>
            </div>

            {mode === "text" ? (
              <div>
                <label htmlFor="study-text" className="mb-2 block text-sm font-semibold">Texto de estudio</label>
                <textarea
                  id="study-text"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder="Pega aquí apuntes, un capítulo o una explicación..."
                  className="min-h-64 w-full resize-y rounded-2xl border border-[#17211b]/20 bg-white p-4 leading-7 outline-none transition focus:border-[#2e7952] focus:ring-4 focus:ring-[#2e7952]/10"
                  maxLength={20_000}
                />
                <p className="mt-2 text-right font-mono text-xs text-[#718077]">{text.length.toLocaleString()} / 20,000</p>
              </div>
            ) : (
              <div>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#173f2b]/25 bg-[#eef0e8] px-5 py-8 text-center transition hover:border-[#173f2b]/60">
                  <span className="text-sm font-bold">{readingPdf ? "Leyendo páginas..." : "Elige un PDF"}</span>
                  <span className="mt-1 text-xs text-[#718077]">El archivo se procesa solo en tu navegador</span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    className="sr-only"
                    disabled={readingPdf}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void loadPdf(file);
                    }}
                  />
                </label>

                {pdfPages.length > 0 && (
                  <div className="mt-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold">{pdfName} · {selectedPages.length}/{pdfPages.length} páginas</p>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setPdfPages(pdfPages.map((page) => ({ ...page, selected: true })))} className="text-xs font-bold underline underline-offset-4">Todas</button>
                        <button type="button" onClick={() => setPdfPages(pdfPages.map((page) => ({ ...page, selected: false })))} className="text-xs font-bold underline underline-offset-4">Ninguna</button>
                      </div>
                    </div>
                    <div className="grid max-h-[26rem] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
                      {pdfPages.map((page) => (
                        <label key={page.number} className={`relative cursor-pointer overflow-hidden rounded-xl border-2 bg-white p-2 transition ${page.selected ? "border-[#2e7952] shadow-md" : "border-transparent opacity-55"}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={page.thumbnail} alt={`Vista previa de la página ${page.number}`} className="aspect-[3/4] w-full object-contain" />
                          <span className="mt-2 flex items-center justify-between text-xs font-bold">
                            Página {page.number}
                            <input
                              type="checkbox"
                              checked={page.selected}
                              onChange={() => setPdfPages(pdfPages.map((item) => item.number === page.number ? { ...item, selected: !item.selected } : item))}
                              className="h-4 w-4 accent-[#2e7952]"
                            />
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
            <button
              type="button"
              onClick={() => void generate()}
              disabled={generating || readingPdf || (mode === "pdf" && selectedPages.length === 0)}
              className="mt-5 w-full rounded-2xl bg-[#173f2b] px-5 py-4 font-bold text-white shadow-lg shadow-[#173f2b]/15 transition hover:bg-[#205c3c] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {generating ? "Sintetizando..." : "Generar flashcards"}
            </button>
          </section>

          <section className="flex min-h-[38rem] flex-col rounded-[1.75rem] bg-[#173f2b] p-5 text-[#f7f3e7] shadow-[0_24px_70px_rgba(23,63,43,0.22)] sm:p-7">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#b6cabc]">02 / Repasar</p>
                <h2 className="mt-1 font-serif text-2xl font-semibold">Pon a prueba el recuerdo</h2>
              </div>
              {dueCards.length > 0 && <span className="rounded-full bg-[#d9f99d] px-3 py-1.5 text-xs font-bold text-[#173f2b]">Tarjeta lista para repasar</span>}
            </div>

            {current ? (
              <div className="flex flex-1 flex-col">
                <article className="flex min-h-72 flex-1 flex-col justify-center rounded-[1.5rem] bg-[#fffdf6] p-7 text-[#17211b] sm:p-10">
                  <p className="mb-4 font-mono text-[10px] uppercase tracking-[0.25em] text-[#718077]">Pregunta</p>
                  <h3 className="font-serif text-2xl font-semibold leading-snug sm:text-3xl">{current.front}</h3>
                  {revealed && (
                    <div className="mt-8 border-t border-[#17211b]/15 pt-7">
                      <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.25em] text-[#718077]">Respuesta</p>
                      <p className="whitespace-pre-wrap text-base leading-7 sm:text-lg">{current.back}</p>
                    </div>
                  )}
                </article>

                {!revealed ? (
                  <button type="button" onClick={() => setRevealed(true)} className="mt-4 rounded-2xl border border-white/30 bg-white/10 px-5 py-4 font-bold transition hover:bg-white/20">
                    Mostrar respuesta
                  </button>
                ) : (
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {ratings.map((rating) => (
                      <button key={rating.value} type="button" onClick={() => rate(rating.value)} className={`rounded-xl border px-2 py-3 text-sm font-bold transition hover:-translate-y-0.5 ${rating.color}`}>
                        {rating.label}<span className="block text-[10px] font-normal opacity-70">{rating.hint}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid flex-1 place-items-center rounded-[1.5rem] border border-white/15 bg-black/5 p-8 text-center">
                <div>
                  <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-full border border-[#d9f99d]/40 text-2xl">✓</div>
                  <h3 className="font-serif text-2xl font-semibold">No hay tarjetas pendientes</h3>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#b6cabc]">
                    {cards.length === 0 ? "Genera tu primera colección con el panel de la izquierda." : "Vuelve cuando llegue el próximo recordatorio."}
                  </p>
                  {cards.length > 0 && (
                    <p className="mt-4 font-mono text-xs text-[#d9f99d]">Próxima: {new Date([...cards].sort((a, b) => +new Date(a.dueAt) - +new Date(b.dueAt))[0].dueAt).toLocaleString("es-MX")}</p>
                  )}
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-5 text-xs">
              <button
                type="button"
                onClick={() => void enableNotifications()}
                disabled={notifications === "granted" || notifications === "unsupported"}
                className="rounded-full border border-white/25 px-3 py-2 font-bold transition hover:bg-white/10 disabled:opacity-50"
              >
                {notifications === "granted" ? "Notificaciones activas" : notifications === "unsupported" ? "Notificaciones no disponibles" : "Activar notificaciones y sonido"}
              </button>
              {cards.length > 0 && <button type="button" onClick={clearCards} className="text-[#b6cabc] underline underline-offset-4 hover:text-white">Borrar colección</button>}
            </div>
          </section>
        </div>

        <footer className="mt-7 flex flex-wrap justify-between gap-2 px-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#718077]">
          <span>Datos guardados en este navegador</span>
          <span>Repasos · 5 min · 10 min · 20 min</span>
        </footer>
      </div>
    </main>
  );
}
