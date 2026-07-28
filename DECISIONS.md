# Flasher — DECISIONS

Decisiones técnicas fundadoras del proyecto, justificadas.

## D1 — Stack: Next.js 14 App Router + TS + Tailwind, SIN backend aparte
**Por qué:** el brief lo fija. Deploy en Vercel, sin servidor. Route handlers server-side de Next cubren la única pieza que necesita servidor (ocultar la API key de OpenAI en el browser).

## D2 — Sin base de datos; estado en localStorage del navegador
**Por qué:** app compartida por link en Vercel, sin usuarios ni auth. El flashcard state de cada usuario vive en su browser. Ponytail: cero infra de persistencia, cero coste, cero泄露 de datos de terceros.
**Techo:** no hay sync entre dispositivos. Si se necesita sync futuro → introducir DB + auth (Vercel Postgres + NextAuth). Avisar en STATUS cuando se cruce ese límite.

## D3 — Una sola colección global de flashcards (sin decks ni tags en MVP)
**Por qué:** the `6.5 Lo mínimo mínimo (ponytail)` de la investigación lo avala. Decks se añaden si el uso real los pide.
**Upgrade path:** modelo `Deck` ya descrito en la sección `6.2` de la investigación, listo para activar.

## D4 — Scheduler: SM-2 simplificado (4 botones Anki-style) + learning steps configurables
**Por qué:** FSRS es mucho más preciso pero excesivamente complejo para reimplementar en un MVP. SM-2 es ~15 líneas.
**Pasos de aprendizaje por defecto:** `[5m, 10m, 20m]` (lo que el brief pide como recordatorio de repaso a 5/10/20 min — se alinea con learning steps de Anki).
**FSRS futuro:** existe `ts-fsrs` (lib TS) si flasher crece. Documentado en `6.4` de la research.

## D5 — Generación de flashcards con IA: route handler server-side `/api/generate`
**Por qué:** la API key de OpenAI NUNCA va al browser (brief). Patrón canónico: `openai.beta.chat.completions.parse` + `zodResponseFormat(ZodSchema, 'Flashcards')` — sacado de `cronos-backend/wt-t1/src/hooks/labs/format_labs.ts:30-63`.
**Input:** texto bruto pegado por el usuario o texto extraído de páginas PDF seleccionadas. El cliente extrae el texto del PDF (con `pdfjs-dist` en el browser) y envía `string` al endpoint. El servidor no recibe PDFs, solo texto — simplifica el route handler.
**Output validado con Zod:**
```
{
  flashcards: [{ front: string, back: string }]
}
```

## D6 — PDF parsing en el browser con `pdfjs-dist`
**Por qué:** mantener la extracción de PDF en cliente evita procesar PDFs en el route handler. El flujo "subir PDF → mostrar páginas → seleccionar → extraer texto de esas páginas" ocurre 100% en el browser; solo el texto resultante viaja al endpoint `/api/generate`.
**Vista de selección:** grid de miniaturas, checkbox por página, "Generar flashcards de las páginas seleccionadas".

## D7 — Recordatorios a 5/10/20 min: Notification API + Web Audio API en cliente
**Por qué:** son los learning steps del scheduler. Cuando una tarjeta pasa a "learning" con `due_at = ahora + 5m`, un timer client-side lanza:
  - Notificación del navegador (`Notification API` con permiso).
  - Sonido corto (`Web Audio API` o `<audio>` con data-URI embebido para no cargar assets).
El timer vive en el tab abierto. Ponytail: sin service worker, sin push server (YAGNI para MVP). Si la pestaña se cierra, los timers se pierden — aceptable para MVP.

## D8 — Testing: skill Agent Browser (NO Playwright)
**Por qué:** lo fija el brief. Verificar manualmente los flujos: (1) pegar texto → generar flashcards, (2) subir PDF → seleccionar páginas → generar, (3) repasar con 4 botones, (4) recibir notificación a los 5 min.

## D9 — Sin dependencias externas más allá de las estrictamente necesarias
Stack inicial:
- `next`, `react`, `react-dom`, `tailwindcss` (los provee `create-next-app`).
- `openai` (SDK oficial; viene con `zod` en peer/use).
- `zod` (validación del esquema de flashcards).
- `pdfjs-dist` (extracción de PDF en cliente).
Todo lo demás: stdlib del navegador y CSS.

El SDK `openai` queda fijado en `4.104.0`: la rama 5 eliminó `beta.chat`, mientras el patrón canónico acordado usa `openai.beta.chat.completions.parse`.

## D10 — Worker de PDF.js servido localmente
**Diagnóstico (2026-07-27):** `loadPdf` dependía en runtime de `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`. Si el navegador no puede importar ese módulo externo, PDF.js no inicia el worker y rechaza la carga con `Setting up fake worker failed: "Failed to fetch dynamically imported module..."`; el `catch` ocultaba el detalle con un mensaje genérico. La URL y la API instaladas sí coinciden actualmente en `5.6.205`, por lo que no se confirmó un error `API version does not match Worker version`, sino una dependencia de red innecesaria.

**Firma verificada:** en `node_modules/pdfjs-dist/types/src/display/api.d.ts`, `RenderParameters` de `pdfjs-dist@5.6.205` requiere `{ canvas, viewport }`. `canvasContext` es opcional, se conserva por compatibilidad y los propios tipos recomiendan `canvas`; por tanto, la llamada existente a `page.render` era correcta y no se cambia.

**Decisión:** copiar `node_modules/pdfjs-dist/build/pdf.worker.min.mjs` a `public/pdf.worker.min.mjs`, servirlo desde `/pdf.worker.min.mjs` y repetir la copia en `postinstall`. Así la API y el worker proceden siempre de la misma dependencia instalada, sin CDN ni empaquetado del worker por Next.js.

## D11 — API de PDF.js como módulo nativo, fuera del bundle de Next
**Diagnóstico (2026-07-27):** `GINE.pdf` no está dañado. Con Node `24.14.0` y `pdfjs-dist/legacy/build/pdf.mjs`, `getDocument` + `getTextContent` procesaron sus 38 páginas y extrajeron 140,420 caracteres. En navegador, la instrumentación por etapas confirmó que el fallo ocurría en `await import("pdfjs-dist")`, antes de configurar el worker, abrir el documento, renderizar o generar miniaturas.

**Stack real:** `TypeError: Object.defineProperty called on non-object` en `__webpack_require__.r`, seguido por `node_modules/pdfjs-dist/build/pdf.mjs:1` y `loadPdf`. Next.js 14 generó `__webpack_require__.r()` sin pasarle el objeto `exports` al transformar el ESM de PDF.js. El import del paquete ya resuelve a `build/pdf.mjs`, así que escribir esa ruta explícitamente no cambia el archivo afectado.

**Sospechas descartadas:** no falla la asignación a `GlobalWorkerOptions` porque el import nunca llega a resolverse; tampoco falla el worker, que responde `200` con `Content-Type: application/javascript`, ni `page.render`, `getTextContent` o `canvas.toDataURL`. El problema confirmado es la transformación de `pdf.mjs` por webpack/Next, no el namespace del módulo ni el PDF.

**Decisión:** copiar también `node_modules/pdfjs-dist/build/pdf.min.mjs` a `public/pdf.min.mjs` en `postinstall` y cargarlo con un import nativo ignorado por webpack. La API y el worker siguen siendo locales y pertenecen a la misma versión instalada, pero Next no transpila el módulo incompatible. La prueba en Chrome con `GINE.pdf` terminó sin error, con 38 páginas y 38 miniaturas JPEG; `setPdfPages` sólo ocurre después de completar render, extracción de texto y `toDataURL` de todas las páginas.
