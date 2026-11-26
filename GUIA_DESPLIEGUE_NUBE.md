# Guía de Despliegue en la Nube (SIRED · KevinCastro25 · $0 USD)

Esta guía explica cómo volver a levantar todo el sistema SIRED desde cero en cuentas gratuitas usando tu cuenta de GitHub **KevinCastro25**.

---

## 1. Arquitectura de Despliegue

| Componente | Proveedor | Plan | Notas |
| :--- | :--- | :--- | :--- |
| **Base de Datos** | [Supabase](https://supabase.com) | Free ($0) | PostgreSQL + Realtime (`database/full_setup.sql`) |
| **Backend + Bot QR** | [Render](https://render.com) | Free ($0) | Node.js + Express + Baileys WhatsApp QR |
| **Frontend Visor** | [Vercel](https://vercel.com) | Hobby ($0) | React + Vite + Recharts |
| **Cron Recordatorios** | [cron-job.org](https://cron-job.org) | Free ($0) | Opcional: mantiene vivo el backend y envía recordatorios |

---

## 2. Base de Datos en Supabase (Nuevo Proyecto)

1. Inicia sesión en [https://supabase.com](https://supabase.com) con tu cuenta de GitHub (**KevinCastro25**).
2. Haz clic en **"New Project"** (por ejemplo, nombre: `sired-reservas`, región: `East US` o `São Paulo`).
3. Cuando termine de crearse, entra en **SQL Editor** > **New query**.
4. Copia todo el contenido de [`database/full_setup.sql`](./database/full_setup.sql), pégalo y ejecútalo (**Run**).
   - Esto crea todas las tablas (`complejos`, `canchas`, `clientes`, `reservas`, `pagos_anticipos`, `bloqueos_horario`, `perfiles_usuario`), funciones RPC, Realtime y datos semilla.
5. Ve a **Project Settings > API** y guarda estos 3 valores:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **`service_role` secret key** (solo para Render / `backend/.env`)
   - **`anon` / `publishable` key** (para Vercel / `frontend/.env`)

---

## 3. Backend en Render.com (API + Bot WhatsApp QR Baileys)

1. Inicia sesión en [https://render.com](https://render.com) con GitHub (**KevinCastro25**).
2. Haz clic en **"New +" > "Web Service"** y selecciona el repositorio `KevinCastro25/SIRED`.
3. Configura:
   - **Name:** `sired-backend`
   - **Root Directory:** `backend`
   - **Runtime:** `Node`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
4. En **Environment Variables**, agrega:
   - `PORT`: `3000`
   - `NODE_ENV`: `production`
   - `SUPABASE_URL`: *(tu URL de Supabase)*
   - `SUPABASE_SERVICE_ROLE_KEY`: *(tu `service_role` key de Supabase)*
   - `DEFAULT_COMPLEJO_ID`: `a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d`
   - `GEMINI_API_KEY`: *(tu clave de Google AI Studio para auditoría de comprobantes)*
   - *(Opcional si usas Meta API en lugar de QR)*: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`
5. Haz clic en **"Deploy Web Service"** y copia la URL pública que te asigne Render (ej. `https://sired-backend-xxxx.onrender.com`).
6. Verifica en `frontend/vercel.json` que las rutas `/api/:path*` y `/qr` apunten exactamente a tu URL de Render.

---

## 4. Frontend en Vercel.com

1. Inicia sesión en [https://vercel.com](https://vercel.com) con GitHub (**KevinCastro25**).
2. Haz clic en **"Add New..." > "Project"** e importa `KevinCastro25/SIRED`.
3. Configura:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
4. En **Environment Variables**, añade:
   - `VITE_SUPABASE_URL`: *(tu URL de Supabase)*
   - `VITE_SUPABASE_ANON_KEY`: *(tu `anon/publishable` key de Supabase)*
5. Haz clic en **"Deploy"**.

---

## 5. Vincular el Bot de WhatsApp por Código QR (Sin App de Meta)

1. Abre tu Visor Web en Vercel (o `http://localhost:5173` en local).
2. En la barra superior derecha, haz clic en el botón **Bot WhatsApp QR** (o visita `/qr`).
3. En tu celular, abre **WhatsApp > Dispositivos vinculados > Vincular un dispositivo** y escanea el QR que aparece en pantalla.
4. La sesión se respalda automáticamente en Supabase (`complejos.whatsapp_token`) para restaurarse ante reinicios en Render.
