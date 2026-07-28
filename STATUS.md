# Flasher — STATUS

> Última actualización: 2026-07-27, carga de PDF.js en Next corregida y verificada con PDF real.

## Estado actual

**Fase:** MVP funcional.

## Qué existe

- `docs/anki-research.md` — investigación completa de Anki (SM-2, FSRS, modelo de datos, algoritmos). Base de diseño para el scheduler.
- Patrón OpenAI+Zod para extracción JSON tipada tomado de `cronos-backend` (`wt-t1/src/hooks/labs/format_labs.ts`):
  `openai.beta.chat.completions.parse({ ..., response_format: zodResponseFormat(Schema, 'Name') })`.
- Proyecto Next.js 14.2.35 con App Router, TypeScript, Tailwind y dependencias mínimas instalado en la raíz.
- Scheduler 5/10/20 min implementado y cubierto por 6 pruebas unitarias.
- Route handler `/api/generate` implementado con OpenAI + Zod; la clave solo se lee en servidor.
- UI completa para cargar texto o PDF, generar flashcards y repasarlas.
- Lectura de PDF corregida: la API y el worker de `pdfjs-dist@5.6.205` se sirven desde `public/pdf.min.mjs` y `public/pdf.worker.min.mjs`; `postinstall` los sincroniza con la versión instalada.
- Los errores de PDF muestran el motivo real al usuario y se registran en consola.
- Verificación 2026-07-27: `npm run build`, `npm run lint` y las 6 pruebas de `lib/scheduler.test.ts` pasan; el servidor en puerto 3002 entrega un worker idéntico al instalado.
- Segunda verificación 2026-07-27: `GINE.pdf` fue validado en Node (38 páginas, 140,420 caracteres) y procesado completo en Chrome (38 páginas y 38 miniaturas). La API se importa como módulo nativo para evitar la transformación defectuosa de `pdf.mjs` por webpack en Next.js 14.

## Qué falta (prioridades de coordinación)

1. Validar la generación contra OpenAI con una clave configurada.
2. Testing manual adicional de flujos completos en navegadores objetivo (NO Playwright).

## Bloqueos / preguntas abiertas

- `OPENAI_API_KEY` (siguiendo el patrón cronos se llama `NOT_OPEN_AI_KEY`); definirla en `.env.local` antes de probar la generación.
- Next.js 14 continúa bajo avisos de seguridad de npm incluso en `14.2.35`; no se migra a 16 porque el stack acordado exige 14.
