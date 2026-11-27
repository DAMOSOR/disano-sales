# DISANO SALES

PWA comercial independiente para la actividad en DISANO. Optimizada para móviles Android.
Ámbito geográfico: provincias de **Valencia** y **Castellón**.

**App publicada:** https://damosor.github.io/disano-sales/
(GitHub Pages, se publica sola en cada `push` a `main` si pasan las pruebas).

## Módulos

| Módulo | Estado |
| --- | --- |
| Mapa | Fase 2 hecha (con empresas ficticias de prueba) |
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

## Mapa (Fase 2)

Código en `src/mapa/` y `src/pages/MapaPage.tsx`.

- Leaflet 1.9 + teselas de OpenStreetMap. Se descarga aparte, solo al abrir el Mapa.
- Vista inicial en la provincia de Valencia; botón «Valencia y Castellón» para ver ambas.
- Botón «Mi ubicación» (GPS). Requiere https o localhost y permiso del navegador.
- Buscador por nombre o municipio (sin distinguir tildes ni mayúsculas).
- Marcadores agrupados (`leaflet.markercluster` 1.5.3) y ficha con dirección,
  municipio, teléfono y botón «Abrir en Google Maps».
- Empresas: `src/mapa/useEmpresasMapa.ts` es el único punto de origen de datos.
  Hoy devuelve las 14 empresas **ficticias** de `src/mapa/datosPrueba.ts`
  (nombre «PRUEBA …», marcador naranja, aviso «DATOS DE PRUEBA»). En la Fase 3 se
  sustituirán por las empresas reales de Firestore.

## Seguridad

- Las credenciales de Firebase van en `.env.local` (ignorado por Git) y en los *secrets* de GitHub.
- No existe pantalla de registro y el registro libre está desactivado en Firebase.
- Firestore solo permite acceso al UID autorizado (`firestore.rules`, publicado con `firebase.json`).
- Proyecto Firebase: `disano-sales`, Firestore en Madrid (`europe-southwest1`).

## Probar en Android

Ver [docs/FIREBASE.md](docs/FIREBASE.md) para la configuración y la sección "Probar en Android".
