import { firebaseConfig, variablesFaltantes } from '../firebase/config';

/** Se muestra si faltan las variables de entorno de Firebase. */
export function ConfigPendiente() {
  // apiKey -> VITE_FIREBASE_API_KEY
  const faltan = variablesFaltantes(firebaseConfig).map(
    (clave) => 'VITE_FIREBASE_' + clave.replace(/([A-Z])/g, '_$1').toUpperCase(),
  );
  return (
    <main className="centrado">
      <h1 className="marca">DISANO SALES</h1>
      <p className="error">Firebase no está configurado.</p>
      <p className="nota">
        Crea el archivo <code>.env.local</code> a partir de <code>.env.example</code>. Faltan:
      </p>
      <ul className="nota">
        {faltan.map((v) => (
          <li key={v}>{v}</li>
        ))}
      </ul>
    </main>
  );
}
