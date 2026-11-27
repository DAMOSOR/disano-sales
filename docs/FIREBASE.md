# Configuración de Firebase y publicación

## Estado actual (configurado automáticamente con Firebase CLI)

| Elemento | Valor |
| --- | --- |
| Proyecto Firebase | `disano-sales` (independiente del de ofertas) |
| App web | `DISANO SALES` |
| Configuración local | `.env.local` generado automáticamente, ignorado por Git |
| Authentication | Correo/contraseña activado. **Registro libre desactivado** (solo el administrador crea cuentas) |
| Usuario administrador | Cuenta de damosor, creada sin contraseña; se elige con el correo de "restablecer contraseña" |
| Firestore | Base `(default)` en `europe-southwest1` (Madrid). No se puede cambiar |
| Reglas | `firestore.rules`: solo el UID del administrador lee y escribe. Todo lo demás se deniega |

Volver a publicar las reglas tras cambiarlas:

```
firebase.cmd deploy --only firestore:rules --project disano-sales
```

Volver a generar `.env.local` (si se pierde): `firebase.cmd apps:sdkconfig WEB --project disano-sales`
y copiar los seis valores en las variables de `.env.example`.

Publicación: https://damosor.github.io/disano-sales/ (repositorio DAMOSOR/disano-sales).
`damosor.github.io` ya está en los dominios autorizados de Authentication.
Los seis `VITE_FIREBASE_*` están como *secrets* del repositorio (no en el código).

## 1. Probar en el ordenador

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

## 2. Probar en Android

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
