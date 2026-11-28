import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

/**
 * Configuración del proyecto Firebase propio de DISANO SALES.
 * Los valores se leen de variables de entorno (.env.local en local,
 * secretos de GitHub en el despliegue). Nunca se escriben en el código.
 */
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

/** Devuelve los nombres de las variables que faltan. */
export function variablesFaltantes(config: Record<string, string | undefined>): string[] {
  return Object.entries(config)
    .filter(([, valor]) => !valor || valor.trim() === '')
    .map(([clave]) => clave);
}

export const firebaseConfigurado = variablesFaltantes(firebaseConfig).length === 0;

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (firebaseConfigurado) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  // Caché local persistente: los datos ya descargados se reutilizan (menos lecturas y uso sin conexión).
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
}

export { app, auth, db };
