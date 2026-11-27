# DISANO SALES

PWA comercial independiente para la actividad en DISANO. Optimizada para móviles Android.
Ámbito geográfico: provincias de **Valencia** y **Castellón**.

## Módulos

| Módulo | Estado |
| --- | --- |
| Mapa | Pendiente (fase 2) |
| Empresas | Pendiente |
| Licitaciones | Pendiente |
| Seguimiento | Pendiente |

## Tecnología

- React 19 + TypeScript + Vite
- PWA (`vite-plugin-pwa`): instalable en Android, funciona sin conexión para la interfaz
- Firebase Authentication (email + contraseña) y Firestore, en un **proyecto Firebase propio**
- React Router con `HashRouter` (rutas tipo `#/mapa`, compatibles con GitHub Pages)
- Leaflet + OpenStreetMap (se añadirá en la fase del mapa)
- Vitest + Testing Library para las pruebas
- GitHub Actions para publicar en GitHub Pages

## Estructura

```
.github/workflows/deploy.yml   Publicación automática en GitHub Pages
public/                        Favicon e iconos de la PWA
src/
  auth/                        Sesión (AuthContext) y mensajes de error
  components/                  Cabecera y navegación inferior
  firebase/                    Inicialización de Firebase y nombres de colecciones
  pages/                       Login y pantallas de los módulos
  test/                        Pruebas automáticas
firestore.rules                Reglas de seguridad de Firestore
.env.example                   Plantilla de variables de entorno (sin valores)
docs/FIREBASE.md               Guía de configuración de Firebase
```

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm install` | Instala dependencias |
| `npm run dev` | Arranca en local (http://localhost:5173) |
| `npm test` | Ejecuta las pruebas |
| `npm run build` | Comprueba tipos y genera `dist/` |
| `npm run preview` | Sirve la versión compilada (para probar la PWA) |

## Seguridad

- Las credenciales de Firebase van en `.env.local` (ignorado por Git) y en los *secrets* de GitHub.
- No existe pantalla de registro y el registro libre está desactivado en Firebase.
- Firestore solo permite acceso al UID autorizado (`firestore.rules`, publicado con `firebase.json`).
- Proyecto Firebase: `disano-sales`, Firestore en Madrid (`europe-southwest1`).

## Probar en Android

Ver [docs/FIREBASE.md](docs/FIREBASE.md) para la configuración y la sección "Probar en Android".
