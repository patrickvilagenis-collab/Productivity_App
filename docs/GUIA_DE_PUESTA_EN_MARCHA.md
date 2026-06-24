# Guía de puesta en marcha (paso a paso)

Esta guía te lleva desde cero hasta tener la app funcionando: hablas con un bot
de Telegram, tus notas se guardan y categorizan solas, ves un dashboard, y
recibes un resumen cada mañana y noche.

No necesitas ser programador. Sí necesitas crear unas cuentas (todas tienen
plan gratuito suficiente para empezar) y copiar/pegar unas claves.

**Tiempo estimado:** 45–60 minutos la primera vez.

---

## Lo que vas a construir

```
Tú (voz o texto en Telegram)
        │
        ▼
  Bot de Telegram ──► tu app en Vercel ──► transcribe (OpenAI)
                                        └─► categoriza (Claude)
                                        └─► guarda en Supabase
        ▲                                          │
        │                                          ▼
  Resumen mañana/noche ◄── Claude lee tus datos ── Dashboard web (móvil)
```

Necesitas **5 cuentas**:

| Servicio | Para qué | Coste |
|---|---|---|
| **GitHub** | Guardar el código (ya lo tienes) | Gratis |
| **Supabase** | Base de datos + guardar audios | Gratis |
| **Anthropic (Claude)** | Categorizar y escribir los resúmenes | De pago por uso (céntimos/día) |
| **OpenAI** | Transcribir las notas de voz | De pago por uso (céntimos/día) |
| **Vercel** | Alojar la app en internet | Gratis |
| **Telegram** | El bot por el que hablas | Gratis |

> El gasto real de Anthropic + OpenAI para uso personal es de pocos céntimos al
> día. Aun así, conviene poner un límite de gasto (lo vemos en el paso 4).

---

## Paso 0 — Antes de empezar

Ten a mano:

- Tu móvil con **Telegram** instalado.
- Un ordenador con **Node.js 18 o superior**. Para comprobarlo abre una terminal
  y escribe:
  ```bash
  node --version
  ```
  Si da error o un número menor que 18, instálalo desde https://nodejs.org
  (botón "LTS").
- El código del proyecto en tu ordenador. Si aún no lo tienes:
  ```bash
  git clone https://github.com/patrickvilagenis-collab/Productivity_App.git
  cd Productivity_App/apps/web
  npm install
  ```

Vas a ir rellenando un archivo de claves. Crea ya tu copia:

```bash
# desde la carpeta apps/web
cp ../../.env.example .env.local
```

Abre `apps/web/.env.local` en un editor de texto. Cada paso de abajo te dice qué
línea rellenar. **Guarda el archivo cada vez.**

---

## Paso 1 — Supabase (base de datos)

1. Entra en https://supabase.com → **Start your project** → inicia sesión con
   GitHub.
2. **New project**. Ponle un nombre (p. ej. `productividad`), elige una
   contraseña para la base de datos (guárdala) y la región más cercana a ti.
   Espera ~2 minutos a que se cree.
3. **Cargar el esquema (las tablas):**
   - En el menú izquierdo: **SQL Editor** → **New query**.
   - Abre el archivo `supabase/schema.sql` de este repo, copia **todo** su
     contenido, pégalo en el editor y pulsa **Run**.
   - Debe decir "Success". Eso crea todas las tablas (items, hábitos, etc.).
4. **Crear el bucket de audios:**
   - Menú izquierdo: **Storage** → **New bucket**.
   - Nombre exacto: `voice-notes`. Déjalo como **privado**. **Create**.
5. **Copiar las claves:**
   - Menú izquierdo: **Project Settings** (el engranaje) → **API**.
   - Copia estos tres valores a tu `.env.local`:
     - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
     - **anon public** (en "Project API keys") → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     - **service_role** (pulsa "Reveal") → `SUPABASE_SERVICE_ROLE_KEY`

> ⚠️ La clave **service_role** es de administrador. No la compartas ni la subas
> a GitHub. Solo vive en `.env.local` y en Vercel.

---

## Paso 2 — Telegram (el bot)

1. En Telegram, busca **@BotFather** (el oficial, con el tic azul).
2. Escríbele `/newbot`. Te pedirá:
   - Un **nombre** (lo que verás, p. ej. "Mi Productividad").
   - Un **username** que termine en `bot` (p. ej. `mi_productividad_bot`).
3. Te dará un **token** parecido a `123456789:AAE...`. Cópialo a `.env.local` en
   `TELEGRAM_BOT_TOKEN`.
4. **Inventa un secreto** para el webhook (cualquier texto largo al azar, p. ej.
   pega letras y números). Ponlo en `TELEGRAM_WEBHOOK_SECRET`.
5. **Conseguir tu chat_id** (para que el bot solo te haga caso a ti):
   - Abre tu bot (búscalo por su username) y envíale cualquier mensaje, p. ej.
     "hola".
   - En el navegador, abre esta dirección (sustituye `<TOKEN>` por tu token):
     ```
     https://api.telegram.org/bot<TOKEN>/getUpdates
     ```
   - Busca en el texto `"chat":{"id":123456789`. Ese número es tu chat_id.
     Cópialo a `.env.local` en `TELEGRAM_OWNER_CHAT_ID`.

---

## Paso 3 — Claude (Anthropic)

1. Entra en https://console.anthropic.com → crea cuenta / inicia sesión.
2. **Billing** → añade un método de pago y carga un saldo pequeño (p. ej. 5 €).
   - Opcional pero recomendado: pon un **límite de gasto mensual** bajo.
3. **API Keys** → **Create Key**. Cópiala a `.env.local` en `ANTHROPIC_API_KEY`.
   (Empieza por `sk-ant-...`. Solo se muestra una vez.)

---

## Paso 4 — OpenAI (solo para transcribir voz)

1. Entra en https://platform.openai.com → crea cuenta / inicia sesión.
2. **Settings → Billing** → añade saldo pequeño y, si quieres, un límite.
3. **API keys** → **Create new secret key**. Cópiala a `.env.local` en
   `OPENAI_API_KEY`. (Empieza por `sk-...`.)

---

## Paso 5 — Tus contraseñas y zona horaria

En `.env.local` rellena también:

- `APP_PASSWORD` → la contraseña con la que entrarás al dashboard. Invéntala.
- `APP_SESSION_SECRET` → otro texto largo al azar (lo usa la cookie de sesión).
- `CRON_SECRET` → otro texto largo al azar (protege los resúmenes automáticos).
- `USER_TIMEZONE` → tu zona horaria. Para España peninsular: `Europe/Madrid`.
- `MORNING_BRIEFING_LOCAL_TIME` → hora del resumen de la mañana, p. ej. `07:30`.
- `CLOSING_REMINDER_LOCAL_TIME` → hora del repaso de la noche, p. ej. `21:30`.

> Para generar textos al azar puedes ejecutar en la terminal:
> `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`

`NEXT_PUBLIC_APP_URL` lo rellenarás en el paso 7 (cuando sepas la URL de Vercel).

---

## Paso 6 — Probar en tu ordenador (opcional pero recomendado)

Desde `apps/web`:

```bash
npm run dev
```

Abre http://localhost:3000 → te pedirá la contraseña (`APP_PASSWORD`). Entra y
verás el dashboard vacío. Es buena señal: significa que conecta con Supabase.

Para que aparezca tu usuario y unos hábitos de ejemplo:

```bash
npm run seed
```

Recarga la web: deberías ver los hábitos. (El bot de Telegram todavía no
funciona aquí porque necesita una URL pública; eso es el paso 7.)

Para el siguiente paso necesitas tu código en GitHub. Si hiciste cambios:

```bash
git add -A && git commit -m "Mi configuración local" && git push
```

(El archivo `.env.local` **no** se sube: está protegido en `.gitignore`. Bien.)

---

## Paso 7 — Publicar en internet (Vercel)

1. Entra en https://vercel.com → **Sign up** con GitHub.
2. **Add New… → Project** → importa el repositorio `Productivity_App`.
3. **Root Directory:** pulsa **Edit** y selecciona `apps/web`. (Importante: la
   app vive ahí, no en la raíz.)
4. **Environment Variables:** abre tu `.env.local`, y copia **cada variable**
   (nombre y valor) en esta sección. Son todas las que rellenaste salvo que
   `NEXT_PUBLIC_APP_URL` aún no la tienes — la añadimos en el punto 6.
5. Pulsa **Deploy** y espera 1–2 minutos.
6. Vercel te dará una URL como `https://productivity-app-xxxx.vercel.app`.
   - Cópiala. En **Settings → Environment Variables** añade
     `NEXT_PUBLIC_APP_URL` con ese valor (sin barra final).
   - Añádela también en tu `.env.local` local (la usarás en el paso 8).
   - Vuelve a **Deployments → ... → Redeploy** para que tome la nueva variable.

---

## Paso 8 — Conectar el bot de Telegram a tu app

Esto le dice a Telegram a qué dirección enviar tus mensajes. Desde `apps/web`,
con tu `.env.local` ya con `NEXT_PUBLIC_APP_URL` puesto:

```bash
npm run setup:webhook
```

Debe responder `✅ Webhook set`. Si dice error, revisa que
`TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` y `NEXT_PUBLIC_APP_URL` estén
bien.

Si aún no ejecutaste `npm run seed` en local (paso 6), créalo ahora apuntando a
producción (mismo comando; usa las mismas claves de Supabase):

```bash
npm run seed
```

---

## Paso 9 — ¡Pruébalo!

1. Abre tu bot en Telegram y envíale una **nota de voz** diciendo algo como:
   > "Mañana tengo que llamar al dentista y hoy aprendí que madrugar me cuesta
   > menos si me acuesto antes."
2. En segundos debería responder algo como **"✅ Apuntado: 2 cosas."**
3. Abre tu dashboard (la URL de Vercel) → verás:
   - En **Open points**: "Llamar al dentista" (con fecha de mañana).
   - En **Reflection**: el aprendizaje.
4. Marca una tarea como hecha tocando el círculo. Haz check-in de un hábito.

A la hora que pusiste en `MORNING_BRIEFING_LOCAL_TIME` y
`CLOSING_REMINDER_LOCAL_TIME`, recibirás los resúmenes por Telegram.

> Los resúmenes automáticos los dispara **Vercel Cron**. En el plan gratuito de
> Vercel los crons se ejecutan según el archivo `vercel.json` del proyecto. Si
> no recibes el resumen, ve a **Vercel → Settings → Cron Jobs** y confirma que
> están activos; puedes probar manualmente añadiendo `?force=1` a la URL del cron
> con la cabecera de autorización (ver más abajo).

---

## Comprobaciones rápidas si algo falla

| Síntoma | Qué revisar |
|---|---|
| El bot no responde nada | ¿Ejecutaste `npm run setup:webhook` con la URL correcta? ¿`TELEGRAM_OWNER_CHAT_ID` es el tuyo? El bot ignora a cualquiera que no seas tú. |
| "Apuntado: 0 cosas" | El mensaje no contenía nada accionable, o falló Claude. Mira los logs en **Vercel → Deployments → Functions**. |
| La voz no se transcribe | Revisa `OPENAI_API_KEY` y que tengas saldo en OpenAI. |
| El dashboard pide contraseña una y otra vez | `APP_PASSWORD` y `APP_SESSION_SECRET` deben estar puestos en Vercel y desplegados. |
| No llegan los resúmenes | Hora/zona horaria (`USER_TIMEZONE`) y que los Cron Jobs estén activos en Vercel. |

**Probar un resumen manualmente** (sustituye la URL y el `CRON_SECRET`):

```bash
curl "https://TU-APP.vercel.app/api/cron/morning-briefing?force=1" \
  -H "Authorization: Bearer TU_CRON_SECRET"
```

---

## Resumen de las variables de `.env.local`

| Variable | De dónde sale |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API (secreta) |
| `ANTHROPIC_API_KEY` | console.anthropic.com → API Keys |
| `OPENAI_API_KEY` | platform.openai.com → API keys |
| `TELEGRAM_BOT_TOKEN` | @BotFather |
| `TELEGRAM_WEBHOOK_SECRET` | te lo inventas |
| `TELEGRAM_OWNER_CHAT_ID` | getUpdates (paso 2.5) |
| `APP_PASSWORD` | te la inventas (login del dashboard) |
| `APP_SESSION_SECRET` | texto al azar |
| `CRON_SECRET` | texto al azar |
| `USER_TIMEZONE` | p. ej. `Europe/Madrid` |
| `MORNING_BRIEFING_LOCAL_TIME` | p. ej. `07:30` |
| `CLOSING_REMINDER_LOCAL_TIME` | p. ej. `21:30` |
| `NEXT_PUBLIC_APP_URL` | la URL que te da Vercel |

---

## Instalar la app en el móvil (PWA)

1. Abre la URL de Vercel en el navegador del móvil.
2. **iPhone (Safari):** Compartir → "Añadir a pantalla de inicio".
   **Android (Chrome):** menú ⋮ → "Instalar app" / "Añadir a pantalla de inicio".
3. Se abrirá como una app normal.

> Para que el icono se vea bonito, mete dos imágenes cuadradas llamadas
> `icon-192.png` y `icon-512.png` en `apps/web/public/`. No es obligatorio.

---

¡Listo! A partir de aquí solo tienes que hablarle al bot cuando se te ocurra
algo, y revisar el dashboard cuando quieras. Cualquier ajuste de horas o de
hábitos se hace en Supabase (tablas `app_user` y `habits`) o, más adelante,
desde la propia web.
