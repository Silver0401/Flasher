# Investigación profunda: Anki (SRS, flashcards y repaso espaciado)

> Documento de investigación técnica para informar el diseño de **flasher**, una
> app web simple inspirada en el modelo de Anki (flashcards + recordatorios con
> repaso espaciado). No contiene código de la app; solo describe los conceptos,
> el modelo de datos esencial y los algoritmos.

Fuentes consultadas (oficiales):
- Anki Manual — `docs.ankiweb.net/getting-started.html`, `/deck-options.html`, `/studying.html`, `/editing.html`
- Anki FAQs — `faqs.ankiweb.net/the-anki-2.1-scheduler.html`, `/what-spaced-repetition-algorithm.html`, `/frequently-asked-questions-about-fsrs.html`
- SuperMemo guru — `supermemo.guru/wiki/SuperMemo_1.0_for_DOS_(1987)` (publicación original del algoritmo SM-2 por Piotr Wozniak, 1990)
- FSRS wiki — `github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm`

---

## 1. Qué es Anki

### 1.1 Definición
Anki es un programa **open source** de **repaso espaciado** (Spaced Repetition System, SRS) basado en flashcards. Permite al usuario crear tarjetas pregunta/respuesta, repasarlas en intervalos crecientes y sincronizar el progreso entre dispositivos. Es multiplataforma (Windows, macOS, Linux, Android, iOS, web) y gratuito salvo AnkiMobile (iOS, pago) cuya venta financia el desarrollo.

### 1.2 Historia
- **1985** — Piotr Wozniak (Poznań, Polonia) registra el nacimiento del método de repetición espaciada en papel.
- **13 dic 1987** — Wozniak implementa el primer SuperMemo para DOS en Turbo Pascal. Nace el **algoritmo SM-2**, núcleo del método.
- **2006** — Damien Elmes publica la primera versión de **Anki** como una reimplementación libre y moderna de SM-2, con énfasis en sincronización, notas con múltiples campos y plantillas.
- **2023+** — Anki (23.10) introduce **FSRS** como algoritmo alternativo y, gradualmente, lo promueve a reemplazo recomendado de SM-2.

### 1.3 Propósito
**Memorización eficiente a largo plazo** mediante la programación óptima de repeticiones. La idea es mostrar cada tarjeta justo antes de que el cerebro vaya a olvidarla, minimizando tiempo total de estudio mientras se mantiene alta la retención.

### 1.4 Público
- Estudiantes de idiomas (el caso de uso más visible).
- Estudiantes de medicina y ciencias (anatomía, farmacología).
- Programadores, abogados, opositores.
- Aprendices de cualquier tema basado en hechos discretos.

### 1.5 Ecosistema
- **Anki Desktop** (gratuito, referencia).
- **AnkiWeb** (sincronización y repaso web).
- **AnkiDroid** (Android, libre).
- **AnkiMobile** (iOS, pago, financia el proyecto).
- **Shared Decks** — Repositorio comunitario de mazos descargables.

---

## 2. Modelo de datos de Anki

El modelo es notablemente más sofisticado que el de un flashcard de papel. Hay una separación clara entre **contenido** (la información introducida por el usuario) y **presentación** (cómo se muestra esa información y cómo se programa la repetición).

### 2.1 Conceptos jerárquicos

```
Collection
└── Deck (mazos, árbol con "::")
    └── Note (nota) — información semántica
        ├── Field 1, Field 2, ... (campos)
        └── Tag(s)
    └── …
    Note Type (plantilla, global a la colección)
    ├── Field list (cuáles campos tiene una nota de este tipo)
    └── Card Type(s) (plantillas de tarjetas)
        └── Template (front + back)
    → genera → Card(s) (una por Card Type)
```

### 2.2 Cards (tarjetas)
- Unidad mínima de estudio. Pregunta en el **front**, respuesta en el **back**.
- **Estados de una tarjeta:**
  - **New** — nunca estudiada.
  - **Learning** — vista por primera vez recientemente, todavía en pasos de aprendizaje.
  - **Review** — ya graduada. Se muestra cuando vence su intervalo.
    - **Young** — intervalo < 21 días.
    - **Mature** — intervalo ≥ 21 días.
  - **Relearn** — tarjeta de review que el usuario falló; vuelve a pasos de reaprendizaje.

### 2.3 Decks (mazos)
- Agrupaciones de tarjetas para estudiar por partes.
- Pueden anidarse con `::` (`Idiomas::Japonés::Kanji`).
- Cada deck tiene su **preset** de opciones (límites diarios, pasos de aprendizaje, etc.).
- Recomendación oficial: pocas categorías amplias (no un deck por lección).

### 2.4 Notes y Fields (notas y campos)
- Una **nota** es la unidad semántica de información: agrupa los campos relacionados a un mismo concepto.
- Cada nota tiene un **note type** que define qué campos contiene y cómo se generan las tarjetas.
- Una nota puede generar **varias tarjetas** (p. ej. front→back y back→front) sobre los mismos datos.
- Los **campos** son las piezas individuales de información (`Front`, `Back`, `Pronunciación`, `Ejemplo`).
- La separación nota/campo permite editar una sola vez y actualizar todas las tarjetas derivadas.

### 2.5 Card Types y Note Types
- **Card Type** — *blueprint* que define el HTML/plantilla del front y back de una tarjeta, usando reemplazo de campos (`{{Front}}`, `{{Back}}`).
- **Note Type** — colección de campos + uno o varios card types. Genera una tarjeta por cada card type.
- Tipos de nota incluidos:
  - **Basic** — Front/Back, 1 tarjeta.
  - **Basic (and reversed card)** — genera 2 tarjetas (idéntica mirror).
  - **Basic (optional reversed card)** — genera la inversa solo si se rellena un 3er campo.
  - **Basic (type in the answer)** — incluye caja de texto para comparar la respuesta escrita.
  - **Cloze** — notas con elisiones: `"Capital de Francia: {{c1::París}}"`. Una nota puede generar N tarjetas, una por cada cloze-id diferente.
  - **Image Occlusion** — cloze sobre regiones de una imagen (para anatomía, mapas).

### 2.6 Tags
- Etiquetas libres, multimarca por nota, separadas por espacios.
- Sirven para búsqueda y para construir **filtered decks** temporales.
- Operan a nivel de **nota** (afectan a todas las tarjetas hermanas).

### 2.7 Flags (marcadores)
- Etiquetas coloreadas a nivel de **tarjeta** (no nota).
- Solo una flag por tarjeta a la vez.
- Se usan para "marcar y revisar después" sin recurrir a decks separados.

### 2.8 Collection
- Todo el contenido del usuario: notas, tarjetas, decks, note types, options, logs.
- En desktop se guarda en un SQLite `.colpkg`/`.anki2`.

### 2.9 Siblings y burying
- Tarjetas generadas de la misma nota son **siblings**.
- Anki puede **enterrar** (bury) siblings para que no aparezcan en la misma sesión (evita que el contexto de una sugiera la otra).
- Distinto de **suspend**: el bury es temporal (hasta el cambio de día), el suspend es manual y persistente.

---

## 3. El algoritmo SM-2 (estrella de esta investigación)

> Esta es la sección central. SM-2 es la base del algoritmo legacy de Anki y
> el modelo que flasher puede reimplementar sinón de la app.

### 3.1 Contexto histórico
SM-2 fue publicado por **Piotr Wozniak** en 1987, descrito formalmente en su tesis de maestría (1990). El nombre viene de SuperMemo 2.0, la versión más popular que lo implementó. **No existe SM-1**: se saltó al 2 porque la versión 1.0 del programa fue irrelevante en comparación con la 2.0.

SM-2 sigue vigente **idéntico** en SuperMemo 1.0–3.0 y es el algoritmo que Anki usó como inspiración (no copia literal) desde su origen hasta 2023. Aunque Anki lo modifica (ver 3.5), la idea matemática central — un **ease factor** por ítem multiplicando intervalos sucesivos — es de SM-2.

### 3.2 Idea central
> Tras observar que intervalos consecutivos crecen por un factor aproximadamente
> constante, Wozniak propuso que cada ítem tuviera un **E-Factor** ( Ease Factor)
> propio que representara **cuán fácil es de recordar**. El siguiente intervalo
> se calcula como el anterior multiplicado por el E-Factor.

### 3.3 Estados del E-Factor
- Rango inicial: `1.1` (difícil) … `2.5` (fácil).
- Valor inicial por defecto al crear un ítem: **2.5**.
- Mínimo absoluto tras cada ajuste: **1.3**. Wozniak encontró que valores menores obligaban a repeticiones demasiado frecuentes y suelen indicar tarjetas mal formuladas.

### 3.4 Intervalos
SM-2 define los intervalos base:

```
I(1) = 1 día
I(2) = 6 días
para n > 2:  I(n) = I(n-1) * EF
```

- `I(n)` es el intervalo (días) después de la n-ésima repetición.
- `EF` es el E-Factor del ítem.
- Si el resultado es fraccionario, se redondea al entero superior.

### 3.5 Calidad de respuesta (q ∈ {0..5})
El usuario debe **autocalificarse** con un grado 0–5:

| q   | Significado                                              |
|-----|-----------------------------------------------------------|
| 5   | Respuesta perfecta                                        |
| 4   | Correcta tras una vacilación                              |
| 3   | Correcta recordada con mucha dificultad                   |
| 2   | Incorrecta; la correcta parecía fácil de recordar         |
| 1   | Incorrecta; pero la correcta sí se recordó al verla       |
| 0   | Apagón total; ni la recuerdas al verla                    |

`q ≥ 3` se considera repaso **exitoso**; `q < 3` se considera **lapse** (olvido).

### 3.6 Fórmula de actualización del E-Factor
Tras cada repaso, antes de calcular el nuevo intervalo:

```
EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
```

Formas equivalentes a partir del original (ambas dan lo mismo):

```
   EF' = EF - 0.8 + 0.28 * q - 0.02 * q * q
```

Propiedades clave:
- Para `q = 5`: incremento máximo de `EF` (+0.1).
- Para `q = 4`: `EF` **no cambia** (punto de equilibrio).
- Para `q = 3`: ligera disminución.
- Para `q < 3`: disminución mayor.
- Después del cálculo, si `EF' < 1.3` se fuerza `EF = 1.3`.

### 3.7 Regla de reinicio (lapse)
> Si `q < 3`, el ítem **vuelve a empezar** la secuencia de intervalos (como si
> se estuviera aprendiendo desde cero), **sin** cambiar el E-Factor.

Es decir, ante un olvido:
- No se castiga el EF (esto quedó ya castigado por la propia fórmula si `q` fuera 2, 1, 0).
- Se reinicia la cuenta de repeticiones: próximos intervalos serán `I(1)=1`, `I(2)=6`, `I(3)=6*EF`, etc.

### 3.8 Repetición dentro de la sesión
> Después de cada sesión del día, se repasan de nuevo todos los ítems que
> obtuvieron `q < 4`. Se repite hasta que todos obtengan `q ≥ 4`.

Esto es la versión original de las **learning steps** modernas.

### 3.9 Algoritmo SM-2 — texto original (resumen del paper)

> 1. Divide el conocimiento en los ítems más pequeños posibles.
> 2. Asocia a cada ítem un E-Factor inicial de 2.5.
> 3. Repite los ítems usando los intervalos `I(1)=1`, `I(2)=6`, `I(n)=I(n-1)*EF`. Redondea hacia arriba.
> 4. Tras cada repetición, evalúa la calidad de la respuesta con `q ∈ 0..5`.
> 5. Actualiza el E-Factor con la fórmula `EF' = EF + (0.1 - (5-q)*(0.08+(5-q)*0.02))`.
> 6. Si `EF < 1.3` entonces `EF = 1.3`.
> 7. Si `q < 3`, reinicia las repeticiones del ítem desde `I(1)` sin cambiar el EF.
> 8. Tras cada sesión, vuelve a repasar hasta que todo ítem tenga `q ≥ 4`.

### 3.10 Pseudocódigo de SM-2

```
# Estado persistente por tarjeta
intervalo      = 0           # días; 0 indica "nueva"
repeticion     = 0           # cuenta de repasos exitosos consecutivos
ef             = 2.5         # E-Factor inicial
ULTIMO_REVIEW  = null        # timestamp

_funcion repasar(q):
    # q ∈ {0,1,2,3,4,5}
    # 1) Actualizar EF primero
    ef = ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))

    si ef < 1.3:
        ef = 1.3

    # 2) Decidir intervalo
    si q < 3:
        # Lapse: volver a empezar la secuencia
        repeticion = 0
        intervalo = 1            # I(1)
        # EF no se toca más allá del cálculo anterior
    sino:
        repeticion = repeticion + 1
        si repeticion == 1:
            intervalo = 1         # I(1)
        sino si repeticion == 2:
            intervalo = 6         # I(2)
        sino:                     # n > 2
            intervalo = ceil(intervalo * ef)

    # 3) Programar siguiente repaso
    ULTIMO_REVIEW = ahora
    proximo_review = ahora + intervalo días
    devolver { intervalo, ef, repeticion, proximo_review }

# Nota: tras cada sesión se repiten nuevamente los ítems con q < 4 hasta q >= 4
```

### 3.11 Resultados empíricos reportados por Wozniak
- 10.255 ítems memorizados de vocabulario inglés en 365 días.
- 41 minutos/día de media.
- Retención global: 89.3%.
- Retención excluyendo ítems con intervalos < 3 semanas (sin EF determinado): **92%**.

### 3.12 Cómo Anki se desvía de SM-2
Anki no implementa SM-2 al pie de la letra. Diferencias oficiales:

1. **Pasos de aprendizaje configurables** (`1m 10m 1d`...) en lugar de `I(1)=1`, `I(2)=6` fijos.
2. **4 botones en review** (`Again / Hard / Good / Easy`) en lugar de 6 grados. Solo `Again` es fallo. Los demás modifican el ease:
   - `Again` → restaura la tarjeta a relearning; ease −0.20; intervalo × `new interval` (default 0).
   - `Hard` → ease −0.15; intervalo × `hard interval` (default 1.20).
   - `Good` → intervalo × ease; ease sin cambio.
   - `Easy` → intervalo × ease × `easy bonus` (default 1.30); ease +0.15.
3. **Review tardío premiado**: si repasas con días de retraso y nonetheless aciertas, el siguiente intervalo se calcula sobre `(intervalo + días de retraso)`, no sobre el intervalo nominal.
4. **Interval modifier** — multiplicador global aplicable a todos los cálculos.
5. **Mínimo de "+1 día"** — cada intervalo nuevo siempre es al menos 1 día mayor que el anterior (evita estancamiento).
6. **Fuzz factor** — pequeño jitter aleatorio para que tarjetas introducidas juntas no venzan siempre el mismo día.
7. **Ease floor = 1.30** — igual que en SM-2.
8. **"Ease hell" mitigado** — fallos durante learning no reducen el ease de la tarjeta.

### 3.13 Lo más importante para flasher (resumen SM-2)

| Elemento            | Importancia para flasher |
|---------------------|----------------------------|
| EF propio por carta | **imprescindible**          |
| Intervalo = anterior × EF | **imprescindible**     |
| EF floor 1.3        | recomendado                 |
| 4 botones (de Anki) | más simple para UX          |
| Pasos iniciales configurables | **imprescindible** (es lo que flasher quiere: 5m, 10m, 20m...)|
| Lapse reinicia intervalo pero castiga EF | **imprescindible** |

---

## 4. FSRS (Free Spaced Repetition Scheduler)

### 4.1 Qué es
- Alternativa open-source a SM-2 adoptada progresivamente por Anki desde la 23.10.
- Basada en el **modelo DSR** (Difficulty, Stability, Retrievability) — variantes del modelo de tres componentes de memoria de MaiMemo.
- Usa **machine learning** para ajustar 17–21 parámetros personales a partir del historial de repasos del usuario.

### 4.2 Variables del modelo
- **R** (Retrievability) — probabilidad actual de recordarlo. Cambia cada día.
- **S** (Stability) — días necesarios para que `R` caiga de 100% a 90%.
- **D** (Difficulty) — dificultad inherente (`1..10`). Cambia solo tras repaso.
- El **memory state** de cada tarjeta es su terna `(D, S, R)`.

### 4.3 Fórmulas centrales (FSRS-4.5 / FSRS-5 / FSRS-6)
Simplificadas; ver wiki para detalle exacto.

**Curva de olvido** (FSRS-4.5 en adelante):

```
R(t, S) = (1 + FACTOR * t / S) ^ DECAY
donde DECAY = -0.5, FACTOR = 19/81  (FSRS-4.5+)
        DECAY = -1,   FACTOR = 1/9   (FSRS v4)
```

en FSRS v3 era exponencial `R = 0.9^(t/S)`.

**Próximo intervalo** (resolviendo `t` para una `r` deseada — desired retention):

```
I(r, S) = (S / FACTOR) * (r^(1/DECAY) - 1)
```

**Nueva stability tras repaso exitoso** (resumen, FSRS v4):

```
S'_r = S * (1 + e^w8 * (11 - D) * S^(-w9) * (e^(w10*(1-R)) - 1))
```

- Stochastic shortest path para que el sistema elija review scheduling óptimo.
- Hard/Easy aplican multiplicadores `w15`, `w16`.

**Post-lapse stability** (tras `Again`):

```
S'_f = w11 * D^(-w12) * ((S+1)^w13 - 1) * e^(w14*(1-R))
```

### 4.4 Diferencias FSRS vs SM-2

| Aspecto                  | SM-2 (Anki legacy)              | FSRS                                   |
|--------------------------|---------------------------------|----------------------------------------|
| Modelo                   | EF por ítem + intervalos geométricos | DSR + curva de olvido aprendida     |
| Parámetros               | 1 por ítem (EF)                 | 17–21 globales por usuario (ML)         |
| Personalización          | Casi none                       | Optimiza con tu historial mensualmente |
| Retención objetivo       | Implícita en el EF              | Configurable (*desired retention*)     |
| Review tardía            | Bonus lineal básico            | Converge a un límite (no se dispara)   |
| Ease hell                | Posible (EF bajo)               | Mitigado con mean reversion en D       |
| Requiere datos           | No                              | Sí (unas centenas de reviews para óptimo) |

### 4.5 Qué cambia para el usuario
- Botones de respuesta iguales (`Again/Hard/Good/Easy`), pero la lógica interna es distinta.
- Pasos de aprendizaje largos ya no son necesarios (FSRS programa solo).
- `Hard` ya no significa "no la recordé bien": es un pase con esfuerzo (importante; el usuario no debe usar `Hard` cuando falló).
- Se recomienda **reoptimizar parámetros ~1 vez al mes**.

### 4.6 Recomendación para flasher
FSRS es más preciso pero **mucho más complejo** de reimplementar para un MVP.
La recomendación práctica: implementar SM-2 (o su variante Anki de 4 botones)
en primera instancia. Si flasher crece, evaluar la librería `ts-fsrs` (TS) que ya
existe como puerto libre de FSRS.

---

## 5. Sistema de recordatorios / notificaciones de Anki

### 5.1 Cómo "avisa" Anki al usuario
Anki **NO tiene un sistema de notificaciones push** en el sentido tradicional.
Es un modelo **pull, no push**:

- El usuario abre la app cuando quiere.
- Anki calcula las tarjetas que **están "due" (vencidas)** para hoy.
- Muestra un contador en la pantalla de decks: `New / Learning / Due`.

### 5.2 El "due" es el recordatorio
Estados en que una tarjeta es "due" y se mostrará al abrir la app:
- Tarjetas **Learning** intra-día cuyo paso programado ya pasó (p. ej. el `10m` hace más de 10 min).
- Tarjetas **Review** cuyo intervalo ya expiró (la fecha de `next_review ≤ hoy`).
- Tarjetas **Relearn** en sus pasos.

### 5.3 Límite diario
- `New cards/day` — cuántas tarjetas nuevas introducir por día (por defecto 20).
- `Maximum reviews/day` — techo para tarjetas de revisión (default "sin límite").
- Límites por deck (parent y subdeck) controlan el flujo.

### 5.4 AnkiDroid / AnkiMobile: recordatorios opcionales
- Las apps móviles pueden ofrecer una **notificación local** diaria
  ("tienes X repasos pendientes") que el usuario puede activar.
- No es parte estricta del algoritmo; es una capa de UX del cliente.

### 5.5 AnkiWeb
- No envía correos ni push web. El usuario debe entrar al sitio.

### 5.6 Implicación para flasher
Si flasher quiere "avisar" al usuario:
- **In-app**: tarjeta due → se muestra al abrir. Equivalente a Anki.
- **Notificación externa** (push web, email, scheduler): es un extra ajeno a Anki,
  pero es exactamente el gap que flasher quiere cubrir según el brief.

---

## 6. Aplicación a flasher (MVP)

**Objetivo del MVP**: app web simple que copia:
- Modelo de flashcards básicas (front/back).
- Sistema de mazos simples.
- Recordatorio de repaso (notificación/aviso de que hay tarjetas due).
- Repaso espaciado con intervalos cortos y controlables por el usuario (5m, 10m, 20m…).

No se incluyen nesta MVP:
- Cloze, image occlusion, multiple card types.
- FSRS (complejo).
- Sincronización entre dispositivos (puede ser, si la app ya es web).
- Shared decks.

### 6.1 Elementos del modelo Anki imprescindibles

| Elemento                          | Imprescindible? | Justificación                                  |
|-----------------------------------|-----------------|-------------------------------------------------|
| **Card** front/back               | ✅ Sí           | Núcleo.                                         |
| **Deck**                          | ✅ Sí (mínimo)  | Aunque sea 1 solo, el concepto existe.          |
| **Note ↔ Card separation**        | ❌ No           | Simplificación: 1 nota = 1 tarjeta Basic.        |
| **Tags**                          | ⚠️ Opcional    | Útil para filtros mínimos; se puede postergar. |
| **Note Types / Card Types**       | ❌ No           | Solo "Básica" en el MVP.                         |
| **Learning steps**                | ✅ Sí           | **Es exactamente** lo que el usuario pide (5m, 10m, 20m…). |
| **Review state con EF**           | ✅ Sí           | Para los intervalos post-aprendizaje.          |
| **Lapse / Relearn**               | ✅ Sí           | Si el usuario falla, la tarjeta vuelve.        |
| **4 botones (Again/Hard/Good/Easy)** | ✅ Sí        | UX estándar, ya probada.                        |
| **Fuzz factor**                   | ⚠️ Opcional    | Bueno pero no crítico para MVP.                 |
| **Bury siblings**                 | ❌ No           | No hay siblings (no hay card types múltiples).  |
| **Daily limits**                  | ⚠️ Mínimo      | Tener al menos un "max new cards/day" simple. |
| **Notificación push**             | ✅ Diferenciador | Es lo que aleja a flasher de Anki-core.        |

### 6.2 Modelo de datos mínimo (descrito, no implementado)

```
Deck
  id, nombre

Card  (≈ Basic note + card fundidos en uno)
  id
  deck_id
  front  (texto)
  back   (texto)
  tags   (array opcional)

  # Estado de scheduling (tipo SM-2 / Anki)
  estado           : "new" | "learning" | "review" | "relearn"
  step_index       : índice dentro de learning/relearn steps
  intervalo_dias   : intervalo actual (review)
  repeticion       : cuenta de repasos consecutivos exitosos
  ef               : ease factor (inicial 2.5, floor 1.3)
  due_at           : timestamp del próximo repaso
  last_review_at   : timestamp
  created_at

ReviewLog
  id
  card_id
  timestamp
  boton            : "again" | "hard" | "good" | "easy"
  estado_previo
  intervalo_previo
  due_previo

DeckOptions (por deck)
  learning_steps      : lista de duraciones (ej. ["5m", "10m", "20m", "1d"])
  relearning_steps    : lista equivalente para relearn (ej. ["10m"])
  graduating_interval : días tras finalizar learning (default 1)
  easy_interval       : días si el usuario presiona Easy la primera vez (default 4)
  new_interval_mult   : multiplicador de intervalo al fallar review (default 0)
  hard_interval_mult  : multiplicador para Hard (default 1.2)
  easy_bonus          : multiplicador extra para Easy (default 1.3)
  starting_ease       : EF inicial (default 2.5)
  max_interval        : días (opcional, default alto)
  new_cards_per_day   : límite (default 20)
  max_reviews_per_day : límite (default ilimitado)

Notificaciones (propio de flasher, no de Anki)
  user_id
  canal           : "web_push" | "email" | "in_app"
  hora_local      : "09:00"
  zona_horaria
  ultima_enviada  : timestamp
  mensaje          : generado (ej. "Tienes 7 tarjetas para repasar")
```

### 6.3 Flujo de repaso (propuesta para el MVP, basado en SM-2/Anki)

```
al abrir la app →
  deck overview:
     - nuevas:    <= new_cards_per_day)
     - learning: (tarjetas cuyo paso actual ya pasó)
     - due:      (review con due_at <= hoy)

al estudiar una tarjeta:
  1) mostrar front
  2) mostrar back tras "Show Answer"
  3) usuario presiona Again / Hard / Good / Easy

  SI estado == "new" o "learning":
    learning_steps = deck.learning_steps    # ej ["5m","10m","20m","1d"]

    Again → step_index = 0
              due_at = ahora + learning_steps[0]
    Hard  → si primer paso: due_at = ahora + (learning_steps[0]+learning_steps[1])/2
            si no: due_at = ahora + learning_steps[step_index]   (repite paso)
    Good  → step_index += 1
            si step_index >= len(learning_steps):
                # gradúa
                estado = "review"
                intervalo_dias = graduating_interval
                due_at = hoy + intervalo_dias
            si no:
                due_at = ahora + learning_steps[step_index]
    Easy  → # gradúa de inmediato
            estado = "review"
            intervalo_dias = easy_interval
            due_at = hoy + intervalo_dias

  SI estado == "review":
    # Aplicar SM-2 / reglas Anki
   Again → estado = "relearn"
            ef = max(1.3, ef - 0.20)
            intervalo_dias = round(intervalo_dias * new_interval_mult)  # default 0
            step_index = 0
            due_at = ahora + relearning_steps[0]   # relearn ahora
    Hard  → ef = max(1.3, ef - 0.15)
            intervalo_dias = round(intervalo_dias * hard_interval_mult)   # 1.2
            due_at = hoy + intervalo_dias
    Good  → intervalo_dias = round(intervalo_dias * ef)
            due_at = hoy + intervalo_dias
    Easy  → ef = ef + 0.15
            intervalo_dias = round(intervalo_dias * ef * easy_bonus)    # *1.3
            due_at = hoy + intervalo_dias

    # Importantísimo: forzar +1 día mínimo
    si intervalo_dias <= intervalo_anterior:
        intervalo_dias = intervalo_anterior + 1

    # Fuzz opcional:
    intervalo_dias += jitter pequeño (±5%, redondeado)
    intervalo_dias = min(intervalo_dias, max_interval)

  SI estado == "relearn":
    # Igual que learning pero con relearning_steps
    Again → step_index = 0; due_at = ahora + relearning_steps[0]
    Good  → step_index += 1; si último paso: estado="review"; due_at = hoy + max(1, intervalo_dias)
    Hard/Easy → comportamientos simplificados en MVP

  log en ReviewLog (boton, estado previo, intervalo previo)

al final del día →
  progra notificación:
    contar due_at <= (mañana hora_local del usuario)
    enviar "tienes X tarjetas para repasar mañana a las 9:00"
```

### 6.4 Recordatorio: el diferenciador de flasher

Mientras Anki depende de que el usuario **abra** la app para ver el contador de `due`,
flasher debe **empujar** el recordatorio. Opciones viables para un MVP web:

- **Web Push API** (suscripción PWA, permite notificaciones incluso cerradas).
- **Email** (cron diario: "tienes X tarjetas").
- **In-app badge** ( contador en una posible PWA instalada).

El recordatorio debe indicar el **número** de tarjetas due y un CTA a la sesión.
El horario debe configurable por el usuario (Anki no lo ofrece).

### 6.5 Lo mínimo mínimo (ponytail)
Si tuviéramos que cortar todo lo cortable, el MVP podría ser:

- Una sola colección global (sin decks) → 1 paso más tarde: añadir decks.
- Modelo Basic puro (front/back), sin tags.
- 4 botones predeterminados con `learning_steps` por defecto `["5m","10m","20m"]`.
- EF fijo en 2.5 al principio.
- Web Push + email.
- Estadísticas mínimas (tarjetas repasadas hoy, racha).

Con esto se cubre **lo esencial del modelo de Anki** y el **gap de los recordatorios** que
el brief explicita como diferenciador de flasher.

---

## 7. Apéndice: Algoritmo SM-2 (reproducción literal adaptada)

Reproducción para referencia histórica, conservando la notación del paper de Wozniak (1990).

```
ALGORITHM SM-2 (SuperMemo 1.0–3.0, 1987–1989)

1. Divide el conocimiento en los ítems más pequeños posibles.
2. Asocia a cada ítem un E-Factor inicial igual a 2.5.
3. Repite los ítems usando las siguientes intervalos:
       I(1) = 1
       I(2) = 6
       para n > 2:  I(n) = I(n-1) * EF
   Si el intervalo es fraccionario, redondea al entero superior.
4. Tras cada repetición evalúa la calidad de la respuesta con q ∈ {0,1,2,3,4,5}:
       5 — perfecta
       4 — correcta tras vacilación
       3 — correcta con mucha dificultad
       2 — incorrecta, correcta parecía fácil
       1 — incorrecta, pero sí recordaste la correcta
       0 — apagón total
5. Tras cada repetición, antes de calcular el nuevo intervalo, actualiza el EF:
       EF' = EF + (0.1 - (5-q) * (0.08 + (5-q) * 0.02))
   Si EF < 1.3, fuerza EF = 1.3.
6. Si q < 3, reinicia las repeticiones del ítem desde I(1) SIN cambiar el EF.
7. Tras cada sesión del día, repasa de nuevo todos los ítems con q < 4
   hasta que todos logren q ≥ 4.
```

**Equivalencia con los 4 botones de Anki** (mapeo estándar de la comunidad):

| Botón Anki | q de SM-2 (aprox.) | Comentario                       |
|-----------|--------------------|----------------------------------|
| Again      | 0/1                | Fallo, va a relearning            |
| Hard       | 2/3                | Pasa pero con dificultad          |
| Good       | 4                  | Punto de equilibrio (EF estable)  |
| Easy       | 5                  | Pase trivial; EF sube             |

---

## 8. Referencias

- Anki Manual — https://docs.ankiweb.net/
- Anki FAQs — https://faqs.ankiweb.net/
- Wozniak, P. (1990). *Optimization of learning*. Tesis de Maestría. SuperMemo guru — https://supermemo.guru/
- FSRS Wiki — https://github.com/open-spaced-repetition/awesome-fsrs/wiki
- Ye, J. et al. *A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling* (KDD 2022, MaiMemo).
- Ye, J. *DSR Model* — https://www.maimemo.com/paper/

---

*Fin del documento de investigación.*
