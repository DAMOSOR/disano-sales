# DISANO SALES

PWA comercial independiente para la actividad en DISANO. Optimizada para móviles Android.
Ámbito geográfico: provincias de **Valencia** y **Castellón**.

**App publicada:** https://damosor.github.io/disano-sales/
(GitHub Pages, se publica sola en cada `push` a `main` si pasan las pruebas).

## Módulos

| Módulo | Estado |
| --- | --- |
| Mapa | Fase 3: empresas reales con ubicación verificada |
| Empresas | Fase 3: listado completo y «Empresas cercanas» |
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
- Solo muestra empresas con coordenadas **verificadas al portal exacto** (nunca el centro del municipio).

## Empresas (Fase 3)

- Colección Firestore `empresas`: 1.110 empresas admitidas de ASELEC (Valencia) y AIECS (Castellón).
  ID fijo por fuente (`aselec-1000813`, `aiecs-001`): reimportar sobrescribe, no duplica.
- Campos: nombre, direccion, cp, municipio, provincia, telefono, email, web, actividad,
  servicios, fuente, idFuente, urlFuente, clasificacion, `ubicacion` {lat, lng} (solo si
  verificada), geoEstado, geoDetalle y `duplicado` {estado PROBABLE|POSIBLE, con, revisado}.
- `src/empresas/EmpresasContext.tsx` carga la colección una vez por sesión, con caché local
  de Firestore: reutiliza la copia 12 h (menos lecturas, funciona sin conexión) y tiene botón «Actualizar».
- Pantalla Empresas: buscador, filtros (todas / en el mapa / sin ubicación) y «Empresas cercanas»
  (ordenadas por distancia en línea recta; si no hay permiso de GPS, el listado sigue funcionando).
- Los scripts de recopilación, clasificación, geolocalización e importación están en `directorios/`
  (fuera de Git porque contiene datos personales).

## Seguridad

- Las credenciales de Firebase van en `.env.local` (ignorado por Git) y en los *secrets* de GitHub.
- No existe pantalla de registro y el registro libre está desactivado en Firebase.
- Firestore solo permite acceso al UID autorizado (`firestore.rules`, publicado con `firebase.json`).
- Proyecto Firebase: `disano-sales`, Firestore en Madrid (`europe-southwest1`).

## Probar en Android

Ver [docs/FIREBASE.md](docs/FIREBASE.md) para la configuración y la sección "Probar en Android".
