# Flasher — PROGRESS

Log line-based, newest first. Una línea por unidad de trabajo.

- [2026-07-23] Implementado scheduler local con pasos 5/10/20 min, ratings Again/Hard/Good/Easy y 6 pruebas unitarias aprobadas (`npm test`).
- [2026-07-23] Implementado `/api/generate`: validación Zod, OpenAI server-side con salida JSON tipada, límites de entrada y errores sin filtrar secretos.
- [2026-07-23] Inicializado Next.js 14.2.35 App Router + TypeScript + Tailwind; instaladas dependencias OpenAI, Zod y pdfjs-dist. Se eligió el último parche de la rama 14 tras detectar alertas en 14.2.31.
- [2026-07-22] HUB reinició; retomando sesión de coordinador. No había STATUS/PROGRESS/DECISIONS previos → creados desde cero.
- [2026-07-22] Verificado `docs/anki-research.md` ya existente (investigación de SM-2/FSRS completa). Nada de código todavía.
- [2026-07-22] Localizado patrón OpenAI+Zod en cronos-backend (`wt-t1/src/hooks/labs/format_labs.ts`) para reutilizar en route handler.
- [2026-07-22] Próximo paso: inicializar Next.js + Plan técnico del MVP (ver DECISIONS.md).
