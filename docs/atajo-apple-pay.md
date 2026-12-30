# Atajo de iOS: Apple Pay → Auto Finanzas

Cada vez que pagás con Apple Pay, iOS ejecuta una automatización que manda el gasto a la app.
Queda como **pendiente** (sin categoría) y lo categorizás en el cierre de las 8:00 p.m.

## Requisitos

- iPhone con iOS 17 o más reciente (automatización "Transacción" de Wallet).
- La app desplegada en Vercel (ej. `https://auto-finanzas.vercel.app`).
- El valor de `INGEST_TOKEN` (está en las variables de entorno de Vercel).

## Crear la automatización

1. Abrí **Atajos** → pestaña **Automatización** → **+** → **Transacción**.
2. Elegí las tarjetas de Wallet que querés registrar. En "Categoría" dejá todas.
3. Marcá **Ejecutar inmediatamente** (para que no pregunte cada vez) → **Siguiente** → **Nuevo atajo en blanco**.
4. Agregá la acción **Diccionario** con estas claves (tipo Texto), tocando cada valor y eligiendo la *variable mágica* de "Entrada del atajo":
   | Clave      | Valor                          |
   |------------|--------------------------------|
   | `merchant` | Entrada del atajo → **Comerciante** |
   | `amount`   | Entrada del atajo → **Monto**       |
   | `card`     | Entrada del atajo → **Tarjeta** (nombre) |
5. Agregá **Obtener contenido de URL**:
   - URL: `https://TU-DOMINIO/api/ingest/apple-pay`
   - Método: **POST**
   - Encabezados:
     - `Authorization` = `Bearer TU_INGEST_TOKEN`
     - `Content-Type` = `application/json`
   - Cuerpo de la solicitud: **JSON** → **Archivo** → elegí la variable **Diccionario**.
6. (Opcional) Agregá **Mostrar notificación** con el texto "Gasto registrado ✓" para confirmar.

## Qué se guarda

Solo **comercio, monto, moneda y nombre de la tarjeta**. Nunca números de tarjeta ni de cuenta.

- La moneda se deduce del monto: si trae `$` o `USD` se guarda en dólares; si no, en colones.
  También podés mandar `"currency": "USD"` o `"CRC"` explícito.
- Los dólares se convierten con el último tipo de cambio guardado.
- Si el día del gasto ya estaba cerrado, se reabre para que lo categoricés y lo volvás a cerrar.
- `date` (ISO 8601) es opcional; si no viene, se usa la hora en que llega.

## Probar sin el iPhone

```bash
curl -X POST https://TU-DOMINIO/api/ingest/apple-pay \
  -H "Authorization: Bearer TU_INGEST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"merchant":"Automercado","amount":"₡12 500,00","card":"BAC Visa"}'
```

Respuesta esperada: `{"ok":true,"id":"…","reopened":false}` (HTTP 201). Luego aparece en `/cierre` como pendiente.

## Problemas comunes

- **401 No autorizado**: el token no coincide. Revisá que el encabezado sea exactamente `Bearer ` + token.
- **400 Datos inválidos**: el monto llegó vacío. Revisá que la variable sea "Monto" y no el atajo completo.
- **No se ejecuta solo**: confirmá que la automatización tenga "Ejecutar inmediatamente" activado.
