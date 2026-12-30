# CLAUDE.md — Auto Finanzas

**Auto Finanzas** es una app web personal (un solo usuario) para crear un presupuesto **quincenal por categoría** y llevar el control diario de gastos, con un **cierre diario a las 8:00 p.m.** (hora de Costa Rica) que compara lo registrado por método de pago: **Apple Pay (Wallet)**, **efectivo** y **SINPE Móvil**.

El dueño usa **Windows (PC), macOS (MacBook Air 2015, Monterey) e iOS (iPhone)**. Todo debe funcionar como PWA instalable en los tres.

## Stack

- **Next.js 15** (App Router, Server Components, Server Actions) + **TypeScript** estricto
- **Tailwind CSS v4**
- **Neon** (Postgres serverless) + **Drizzle ORM** (`@neondatabase/serverless`, driver HTTP)
- **Zod** para validar toda entrada (forms, API, webhook de Apple Pay)
- **web-push** (VAPID) para notificaciones push
- **jose** para la cookie de sesión firmada (JWT)
- Deploy en **Vercel**; recordatorio con **Vercel Cron**

## Reglas de dominio

### Usuario y auth
- Un solo usuario. No hay registro. **Login con Google** (OAuth 2.0 + OIDC, PKCE, hecho a mano con `jose` en `src/lib/google.ts`): solo entran los correos de `AUTH_ALLOWED_EMAILS` con `email_verified`. Rutas `/api/auth/google` (inicio) y `/api/auth/google/callback`. Luego → cookie `session` (JWT HS256, `httpOnly`, `secure`, `sameSite=lax`, 30 días).
- `src/middleware.ts` protege todo excepto `/login`, `/manifest.webmanifest`, `/sw.js`, íconos, `/api/auth/*` y `/api/ingest/*` + `/api/cron/*` (estos usan su propio token).

### Dinero
- Montos se guardan como **enteros en la unidad mínima**: colones (CRC) sin decimales prácticos → se guarda en céntimos igual que USD (`amount_minor`, bigint). **Nunca usar floats.**
- Cada transacción tiene `currency` (`CRC` | `USD`).
- Totales y presupuestos se muestran en **CRC**. USD se convierte con el tipo de cambio guardado en la transacción (`fx_rate`, colones por dólar, al momento del registro). Si no hay tipo de cambio, usar el último de la tabla `fx_rates`.
- Formato: `₡12 500` y `$25.00` (`Intl.NumberFormat('es-CR')`).

### Quincenas
- Q1 = día **1 al 15**; Q2 = día **16 al último día del mes**.
- Toda la lógica de fechas usa la zona **America/Costa_Rica** (UTC−6, sin horario de verano). Ver `src/lib/periods.ts`. Nunca usar `new Date()` "a pelo" para decidir el día; usar los helpers.
- El presupuesto se define por categoría y quincena (`budgets`). Se puede copiar el de la quincena anterior.

### Plan mensual: ingreso + gastos planeados (`/plan`)
- **Ingreso mensual total** por mes (`monthly_incomes`, clave `YYYY-MM`). Si un mes no tiene registro, se hereda el último anterior.
- **Gastos planeados** (`planned_expenses`) con frecuencia `mensual` | `quincenal` | `semanal` | `diario`; el monto se ingresa en la unidad de su frecuencia (por mes, por quincena, por semana, por día).
- Cada gasto planeado tiene una **primera fecha** (`start_date`) que se elige en un calendario (`src/components/date-picker.tsx`), el cual marca también las repeticiones. Con `start_date`, el monto completo se cuenta en cada repetición (`occurrencesInRange`), nunca antes de esa fecha:
  - mensual → el mismo día cada mes (último día si el mes es más corto).
  - quincenal → el mismo día en cada quincena (ej. 5 y 20; 15 y último).
  - semanal → cada 7 días.
  - diario → cada día (`weekdays_only` = solo L–V).
- Registros viejos sin `start_date` usan la conversión anterior en `amountInRange`:
  - mensual con `due_day` → cuenta completo en la quincena donde cae ese día; sin `due_day` → prorrateo por días.
  - quincenal → un monto por quincena, prorrateado si el rango la corta.
  - semanal → `monto / 7` por día del rango.
  - diario → monto por día (`weekdays_only` = solo L–V).
- El presupuesto de cada categoría en la quincena es el de `budgets` si existe (ajuste manual); si no, la suma de los gastos planeados de esa categoría en esa quincena.
- **Marcar pagos hechos**: cada gasto planeado muestra un check por fecha de pago del mes (`paymentDueDates`; los diarios no se marcan). Marcarlo abre un diálogo (monto, método, fecha ≤ hoy) y **crea el gasto real** (categoría del plan, nota = nombre) enlazado en `planned_payments` (único por gasto + `due_date`). Desmarcarlo borra ese gasto (no si su día está cerrado); borrar el gasto en el cierre también borra el pago (`ON DELETE CASCADE`). `/plan` muestra **Pagado** (monto real) y **Falta** (lo planeado de las fechas sin marcar). Si el pago fue con Apple Pay, no se marca en `/plan`: en el cierre, al categorizar el movimiento pendiente, el chip **Gasto planeado** lo enlaza a una fecha del mes (`linkToPlanned`): toma la categoría del plan y, si esa fecha ya estaba marcada con un movimiento manual, lo borra y lo reemplaza (si el anterior vino del Atajo o su día está cerrado, se rechaza). Lo mismo desde `/plan`: la ventana de una fecha sin pagar lista los movimientos de Apple Pay del mes sin ligar (`getLinkableApplePay`, los del mismo monto primero) y usa la misma acción `linkToPlanned`.
- **Arrastre entre fechas del mes** (`scheduleDues`): lo que un pago quedó corto (o se pasó) se suma (o resta) a la siguiente fecha del mismo mes; nunca baja de 0 y una fecha sin pagar no arrastra. Ej.: Gasolina ₡15 000 por quincena, pagado ₡10 000 el 1 → el 16 espera ₡20 000. Ese monto esperado se usa en el "Falta" de `/plan`, el monto por defecto al marcar, la lista "Gasto planeado" del cierre y el presupuesto por quincena (`quincenaBudget`: una fecha pagada aporta lo pagado; una sin pagar, lo esperado). No pasa de un mes al siguiente.
- En `/plan`: Ingreso − Planeado = **Libre** (o Faltante en rojo). Borrar un gasto planeado lo desactiva (`active=false`), no lo elimina. El lápiz de cada gasto planeado cambia su monto (`updatePlannedAmount`): aplica a todos los meses, también a los pasados; los pagos ya marcados conservan su monto real.

### Inicio (`/`)
- Selector **Mes / Quincena** (por defecto el mes; `/?v=quincena` muestra la quincena actual). En Mes, el gasto es el de todo el mes y el presupuesto es la suma por categoría de las dos quincenas (`quincenaBudget` de Q1 + Q2, así respeta ajustes manuales y arrastre). El "≈ por día" se calcula hasta el fin del período elegido.

### Métodos de pago
`apple_pay` | `efectivo` | `sinpe` | `tarjeta` (otra tarjeta sin Apple Pay) | `transferencia`.

### Ingreso de gastos
1. **Apple Pay → automático**: Atajo de iOS (automatización "Transacción" de Wallet) hace `POST /api/ingest/apple-pay` con `Authorization: Bearer ${INGEST_TOKEN}`. Se guarda con `source='shortcut'` y `status='pending'` (sin categoría) hasta revisarlo en el cierre. Ver `docs/atajo-apple-pay.md`.
2. **Efectivo / SINPE → manual rápido**: formulario en `/gastos/nuevo` optimizado para iPhone: monto (teclado numérico) → método → categoría (chips) → guardar. Máximo 3 toques además del monto.

### Cierre diario (8:00 p.m.)
- Vercel Cron llama `GET /api/cron/daily-reminder` a las **02:00 UTC** (= 20:00 CR). Verifica `Authorization: Bearer ${CRON_SECRET}`.
- Envía push a todas las suscripciones: "¿Cómo te fue hoy? Revisá tus gastos" con resumen (`₡X en N movimientos`), abre `/cierre`.
- `/cierre` muestra el día agrupado por método de pago, permite categorizar pendientes de Apple Pay, agregar lo que falte (efectivo/SINPE) y marcar el día como cerrado (`daily_closes`). Opcional: ingresar el efectivo contado en billetera para ver diferencia.
- Mientras el día está abierto, cada movimiento se edita en línea (monto, método, categoría, nota) o se borra (`updateTransaction` / `deleteTransaction` en `src/app/cierre/actions.ts`). La moneda y el `fx_rate` se conservan. Sin categoría → vuelve a `pending`. El servidor rechaza editar, categorizar o borrar movimientos de un día cerrado: hay que reabrirlo.
- `/cierre/dias?m=YYYY-MM`: calendario del mes con el estado de cada día (cerrado / sin cerrar / sin movimientos) y total. Un día "sin cerrar" = día anterior a hoy con movimientos y sin `daily_closes` (`getUnclosedDays`). Se puede cerrar cualquier día pasado desde `/cierre?d=YYYY-MM-DD`; "Editar día" lo reabre. El cierre y el Inicio avisan de días pendientes y sugieren el más antiguo primero (para que el efectivo esperado cuadre en orden).
- Al categorizar como **Otros** se abre un diálogo centrado: nota opcional y el check "Cuenta para mis finanzas". Desmarcado (`counts_as_own=false`, ej. compra con una tarjeta ajena) el movimiento se sigue mostrando, con la etiqueta "No cuenta en tus gastos", pero no suma en el Inicio, el presupuesto, los totales del cierre ni la notificación (`ownCRC`). El efectivo esperado sí lo cuenta, porque ese efectivo salió de la billetera. El check también está en el editor de cada movimiento.
- **Días cerrados**: no se les agregan gastos manuales ni pagos del plan (el servidor los rechaza y pide reabrir). Un cobro de Apple Pay sí entra: el webhook lo guarda y reabre el día en la misma transacción (borra su `daily_closes`, con el efectivo contado y la nota, igual que "Editar día"), así vuelve a salir como día sin cerrar.
- Borrar un movimiento, desmarcar un pago y quitar un gasto planeado piden confirmación (`src/components/confirm-button.tsx`).
- Si el día ya está cerrado, el cron no notifica.

### Push en cada plataforma
- **iOS**: solo funciona si la PWA está **agregada a la pantalla de inicio** (iOS 16.4+) y el permiso se pide desde un toque del usuario. Mostrar instrucciones si `navigator.standalone` es falso.
- **macOS / Windows**: Chrome, Edge o Safari 16+ (Safari en Monterey NO soporta web push; en la Mac usar Chrome/Edge).
- Suscripciones en `push_subscriptions` (una por dispositivo). Si web-push responde 404/410, borrar la suscripción.

## Estructura

```
src/
  app/
    page.tsx                 # Dashboard de la quincena actual
    login/                   # Botón "Continuar con Google"
    gastos/nuevo/            # Registro rápido
    cierre/                  # Cierre diario
    plan/                    # Ingreso mensual + gastos planeados (mensual/quincenal/semanal/diario)
    presupuesto/             # (pendiente) ajustes manuales por quincena
    api/
      cron/daily-reminder/   # Vercel Cron
      ingest/apple-pay/      # Webhook del Atajo de iOS
      auth/google/           # Login con Google (inicio + callback)
      push/subscribe/        # Guardar / borrar suscripción push
    manifest.ts              # Manifest PWA
  db/schema.ts, db/index.ts  # Drizzle + Neon
  lib/                       # periods, money, auth, push, validation
  components/pwa/            # RegisterServiceWorker (solo prod) + StandaloneZoomLock
  config/touch-icons.ts      # Ícono de iOS como data: URI (generado, no editar)
media/                       # FUENTE ÚNICA de íconos y logo (logo.svg, icon-*, apple-touch-icon, badge, favicon)
public/sw.js                 # Service worker: offline.html (network-only) + push + notificationclick
public/offline.html          # Página sin conexión autocontenida
public/icons/, public/apple-touch-icon*.png, public/logo.svg   # Copiados desde media/ (no editar a mano)
PWA.md                       # Guía de la configuración PWA que sigue este proyecto
docs/atajo-apple-pay.md
```

## Comandos

```bash
npm install
npm run dev            # http://localhost:3000
npm run db:generate    # generar migración desde schema.ts
npm run db:migrate     # aplicar migraciones en Neon
npm run db:seed        # categorías por defecto
npm run vapid          # generar llaves VAPID
npm run pwa:icons      # copiar íconos desde media/ (luego subir ICONS_VERSION en manifest.ts)
npm run lint && npm run typecheck
```

## Convenciones

- Nombre de la app: **Auto Finanzas** (manifest `name`; `short_name`: "AutoFinanzas"). UI y textos en **español de Costa Rica** (voseo: "Registrá", "Revisá").
- Mobile-first: diseñar primero para iPhone; respetar `env(safe-area-inset-*)`.
- Mutaciones con **Server Actions** + `revalidatePath`. API routes solo para auth (OAuth), cron, webhook y push.
- Consultas de página en paralelo (`Promise.all`). Las que varias funciones repiten en una misma visita van con `cache` de React en `src/lib/data.ts`; `getDailyClose` no, porque las acciones deben leer siempre el estado actual del cierre.
- Pantalla de carga: `src/components/page-skeleton.tsx`, usada por los `loading.tsx`.
- Validar con Zod en el borde; nunca confiar en el cliente.
- No guardar números de tarjeta ni de cuenta. Del Atajo solo se guarda comercio, monto, moneda y nombre de la tarjeta.
- Movimiento: responde a lo que se toca, no decora la llegada. Las pantallas entran con un solo fundido corto; los montos solo cuentan cuando cambian. Menos de 300 ms, `transform`/`opacity`, y siempre con su versión para `prefers-reduced-motion` (`globals.css`). Los enlaces que solo cambian parámetros de la URL llevan `LinkPending`, porque ahí `loading.tsx` no aparece.
- Sin emojis en la UI ni en los datos; para íconos de interfaz usar SVG inline.
- Logo e íconos de la app salen **solo de `media/`**: para cambiarlos, reemplazar ahí y correr `npm run pwa:icons`. No usar `app/apple-icon.*` (compite con el ícono de iOS incrustado).
- PWA según `PWA.md`: el service worker no cachea páginas ni datos (los montos siempre vienen frescos); al cambiar `offline.html` subir la versión de `CACHE` en `sw.js`.
- Commits pequeños en español, estilo convencional (`feat:`, `fix:`).

## Roadmap

- [x] Base: schema, auth, PWA, push, cron, webhook Apple Pay, registro rápido, cierre diario
- [x] Plan mensual: ingreso total + gastos planeados por frecuencia
- [ ] Ajuste manual del presupuesto por quincena (sobrescribe el plan)
- [ ] Dashboard con barras de avance por categoría y alertas al 80 % / 100 %
- [ ] Editar un gasto planeado (hoy solo agregar/quitar)
- [ ] Historial con filtros y exportar CSV
- [ ] Tipo de cambio automático (BCCR) diario
- [ ] Gastos recurrentes (suscripciones, servicios)
