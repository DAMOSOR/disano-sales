# Configuración de Firebase y publicación

## 1. Crear el proyecto Firebase (independiente)

1. Entra en https://console.firebase.google.com con tu cuenta.
2. **Agregar proyecto** → nombre: `disano-sales`. Google Analytics: no es necesario.
3. No uses ni modifiques el proyecto de la aplicación de ofertas.

## 2. Registrar la app web

1. En el proyecto: **Configuración del proyecto** (rueda dentada) → **Tus apps** → icono **Web `</>`**.
2. Nombre: `DISANO SALES`. No marques Firebase Hosting (usamos GitHub Pages).
3. Copia los valores de `firebaseConfig` que aparecen.
4. En la carpeta del proyecto, copia `.env.example` como `.env.local` y rellena cada variable:

   | Variable | Valor de `firebaseConfig` |
   | --- | --- |
   | `VITE_FIREBASE_API_KEY` | `apiKey` |
   | `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
   | `VITE_FIREBASE_PROJECT_ID` | `projectId` |
   | `VITE_FIREBASE_STORAGE_BUCKET` | `storageBucket` |
   | `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
   | `VITE_FIREBASE_APP_ID` | `appId` |

## 3. Authentication

1. **Authentication** → **Comenzar** → **Sign-in method** → activa **Correo electrónico/contraseña** (solo la primera opción).
2. **Users** → **Agregar usuario**: tu email y una contraseña. La app no tiene pantalla de registro.
3. Copia el **User UID** de ese usuario (lo necesitas en el paso 4).
4. **Settings** → **Dominios autorizados**: añade `TU_USUARIO.github.io` (cuando publiques en GitHub Pages). `localhost` ya viene incluido.

## 4. Firestore

1. **Firestore Database** → **Crear base de datos**.
2. Ubicación: `europe-southwest1 (Madrid)` o `eur3 (europe-west)`. **No se puede cambiar después.**
3. Modo: **producción**.
4. Pestaña **Reglas**: pega el contenido de `firestore.rules`, sustituye `REEMPLAZAR_CON_TU_UID` por tu UID y pulsa **Publicar**.
   (En el repositorio el archivo se queda con el marcador, sin tu UID.)

## 5. Probar en el ordenador

```
npm install
npm run dev
```

Abre http://localhost:5173 e inicia sesión con el usuario creado.
Si falta alguna variable, la app muestra cuál.

Para probar la PWA (service worker, instalación):

```
npm run build
npm run preview
```

## 6. Probar en Android

**Opción A — misma red WiFi (rápida, sin instalar la PWA):**

1. `npm run dev -- --host`
2. Vite muestra una dirección `Network: http://192.168.x.x:5173`. Ábrela en Chrome del móvil.
3. Añade también esa IP en *Dominios autorizados* de Firebase si el login falla.
   Nota: el GPS y la instalación como app requieren HTTPS, así que en esta opción no funcionarán.

**Opción B — GitHub Pages (recomendada, HTTPS real):**

1. Crea un repositorio en GitHub (puede ser privado si tu plan lo permite para Pages; si no, público — no contiene credenciales).
2. **Settings → Secrets and variables → Actions → New repository secret**: crea los seis `VITE_FIREBASE_*` con los mismos valores de `.env.local`.
3. **Settings → Pages → Source: GitHub Actions**.
4. Sube el código a la rama `main`. El workflow ejecuta pruebas, compila y publica.
5. Abre `https://TU_USUARIO.github.io/NOMBRE_REPO/` en Chrome Android → menú ⋮ → **Instalar aplicación**.

## Nota sobre la apiKey de Firebase

La configuración web de Firebase acaba incluida en el JavaScript que descarga el navegador; no es un secreto en sentido estricto. La protección real son las **reglas de Firestore** y que solo exista tu usuario. Aun así, no se sube al repositorio, como pediste.
