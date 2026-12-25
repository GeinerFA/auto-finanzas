# Auto Finanzas

App web personal para armar un **presupuesto mensual y quincenal por categoría** y llevar el control diario de gastos. Los pagos con **Apple Pay** se registran solos desde un Atajo de iOS; el efectivo y el SINPE Móvil se anotan en segundos. Cada noche a las 8:00 p.m. (hora de Costa Rica) una notificación invita a hacer el **cierre del día**.

Está pensada para **un solo usuario** y funciona como **PWA instalable** en iPhone, macOS y Windows.

## Qué hace

| Área | Funcionalidad |
|------|---------------|
| Inicio | Gasto del mes o de la quincena contra el presupuesto, avance por categoría y alertas al 80 % y 100 %. |
| Registro rápido | Monto, método y categoría en pocos toques, pensado para el teclado del iPhone. |
| Apple Pay automático | Un Atajo de iOS envía cada compra de Wallet a la app; queda pendiente de categorizar. |
| Cierre diario | El día agrupado por método de pago (Apple Pay, efectivo, SINPE), edición en línea, conteo de efectivo y calendario de días sin cerrar. |
| Plan mensual | Ingreso del mes y gastos planeados (mensual, quincenal, semanal o diario) con calendario de repeticiones. |
| Pagos planeados | Marcar cada pago hecho, ligarlo a un cobro de Apple Pay para no duplicarlo y arrastrar lo que faltó a la siguiente fecha. |
| Gastos ajenos | Marcar compras hechas con una tarjeta que no es propia para que no sumen en el presupuesto. |
| Recordatorio | Notificación push diaria con el resumen del día. |

## Inicio rápido

Requisitos: **Node.js 20.12+** y una base de datos **Postgres en [Neon](https://neon.tech)**.

```bash
git clone <url-del-repo> auto-finanzas
cd auto-finanzas
npm install
cp .env.example .env.local   # completar las variables (ver abajo)
npm run vapid                # genera las llaves para las notificaciones push
npm run db:migrate           # crea las tablas en Neon
npm run db:seed              # carga las categorías por defecto
npm run dev                  # http://localhost:3000
```

Si aparece la pantalla de login con el botón **Continuar con Google**, la instalación quedó bien.

## Variables de entorno

| Variable | Para qué sirve |
|----------|----------------|
| `DATABASE_URL` | Cadena de conexión de Neon. |
| `SESSION_SECRET` | Secreto para firmar la cookie de sesión (una cadena larga y aleatoria). |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Credenciales OAuth de Google Cloud. La URI de redirección es `<APP_URL>/api/auth/google/callback`. |
| `AUTH_ALLOWED_EMAILS` | Correos autorizados a entrar, separados por coma. Nadie más puede iniciar sesión. |
| `APP_URL` | URL pública de la app (opcional; por defecto se usa el origen de la petición). |
| `INGEST_TOKEN` | Token que usa el Atajo de iOS para enviar las compras de Apple Pay. |
| `CRON_SECRET` | Secreto con que Vercel Cron llama al recordatorio diario. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Llaves de las notificaciones push (`npm run vapid`). |

> No subas `.env.local` al repositorio: ya está en `.gitignore`.

## Despliegue

1. Importa el repositorio en **Vercel** y carga las mismas variables de entorno.
2. Ejecuta `npm run db:migrate` contra la base de producción antes del primer despliegue y cada vez que haya una migración nueva en `drizzle/`.
3. El recordatorio diario ya está configurado en [`vercel.json`](vercel.json): corre a las 02:00 UTC (20:00 en Costa Rica).
4. Configura el Atajo de Apple Pay siguiendo [`docs/atajo-apple-pay.md`](docs/atajo-apple-pay.md).

## Stack

**Next.js 15** (App Router, Server Actions) · **TypeScript** · **Tailwind CSS v4** · **Neon** + **Drizzle ORM** · **Zod** · **web-push** · **jose** · **Vercel**.

## Comandos

| Comando | Qué hace |
|---------|----------|
| `npm run dev` | Servidor de desarrollo. |
| `npm run build` / `npm start` | Compilar y servir en producción. |
| `npm run lint` / `npm run typecheck` | Revisiones de código. |
| `npm run db:generate` | Generar una migración desde `src/db/schema.ts`. |
| `npm run db:migrate` | Aplicar las migraciones en la base. |
| `npm run db:seed` | Cargar las categorías por defecto. |
| `npm run vapid` | Generar llaves VAPID para push. |
| `npm run pwa:icons` | Copiar los íconos desde `media/`. |

## Cómo está organizado

```
src/app/          Páginas: inicio, registro, cierre, plan, login y API (auth, cron, webhook, push)
src/db/           Esquema y conexión (Drizzle + Neon)
src/lib/          Dominio: períodos y quincenas, dinero, plan, validación, auth, push
src/components/   Componentes de interfaz y de PWA
drizzle/          Migraciones SQL
media/            Fuente única de logo e íconos
docs/             Guía del Atajo de Apple Pay
```

Las reglas de dominio (quincenas, montos en unidad mínima, zona horaria de Costa Rica, cierre diario, arrastre de pagos) están documentadas en [`CLAUDE.md`](CLAUDE.md). La configuración PWA está en [`PWA.md`](PWA.md).

## Privacidad

- No se guardan números de tarjeta ni de cuenta: del Atajo solo se guardan comercio, monto, moneda y nombre de la tarjeta.
- Solo entran los correos de `AUTH_ALLOWED_EMAILS` con el correo verificado por Google.
- El service worker no guarda páginas ni datos en caché: los montos siempre se leen frescos del servidor.
