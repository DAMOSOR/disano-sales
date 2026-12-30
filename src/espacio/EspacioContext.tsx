import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { activarEspacio, ESPACIO_ADMIN, entrarEnEspacio, leerElegido, UID_ADMIN, type Espacio } from './espacio';
import { leerCompaneros, leerMiEspacio } from './usuarios';

interface EstadoEspacio {
  espacio: Espacio;
  /** Solo para el administrador: espacios en los que puede entrar. */
  companeros: Espacio[];
}
const Contexto = createContext<EstadoEspacio>({ espacio: ESPACIO_ADMIN, companeros: [] });
export const useEspacio = () => useContext(Contexto);

/** Decide de quién son los datos ANTES de montar nada que lea o escriba en Firestore. */
export function EspacioProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const { salir } = useAuth();
  const esAdmin = uid === UID_ADMIN;
  const [espacio, setEspacio] = useState<Espacio | null>(() => {
    if (!esAdmin) return null;
    const e = leerElegido() ?? ESPACIO_ADMIN;
    activarEspacio(e);
    return e;
  });
  const [companeros, setCompaneros] = useState<Espacio[]>([]);
  const [aviso, setAviso] = useState('');
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    setAviso('');
    if (esAdmin) {
      // Si falla (sin conexión), simplemente no sale el selector.
      leerCompaneros().then((c) => vivo && setCompaneros(c)).catch(() => {});
    } else {
      leerMiEspacio(uid)
        .then((e) => {
          if (!vivo) return;
          if (!e) return setAviso('Esta cuenta todavía no está dada de alta en DISANO SALES. Avisa al administrador.');
          activarEspacio(e);
          setEspacio(e);
        })
        .catch(() => vivo && setAviso('No se ha podido abrir tu información. Comprueba la conexión.'));
    }
    return () => {
      vivo = false;
    };
  }, [uid, esAdmin, intento]);

  if (!espacio) {
    return (
      <main className="centrado">
        {aviso ? (
          <div className="aviso-cuenta">
            <p className="error" role="alert">{aviso}</p>
            <button type="button" className="boton" onClick={() => setIntento((n) => n + 1)}>Reintentar</button>
            <button type="button" className="boton-secundario-claro" onClick={() => void salir()}>Salir</button>
          </div>
        ) : (
          <p className="nota">Cargando…</p>
        )}
      </main>
    );
  }
  return (
    <Contexto.Provider value={{ espacio, companeros }}>
      <Fragment key={espacio.uid ?? 'admin'}>{children}</Fragment>
    </Contexto.Provider>
  );
}

/** Barra para que el administrador pase de su información a la de un compañero (los demás no la ven). */
export function SelectorEspacio() {
  const { espacio, companeros } = useEspacio();
  const dentro = espacio.uid !== null;
  const { usuario } = useAuth();
  if (usuario?.uid !== UID_ADMIN) return null;
  const opciones = dentro && !companeros.some((c) => c.uid === espacio.uid) ? [espacio, ...companeros] : companeros;
  if (opciones.length === 0) return null;
  return (
    <div className={`barra-espacio ${dentro ? 'barra-espacio-otro' : ''}`}>
      <label htmlFor="espacio-datos">{dentro ? 'Estás en los datos de' : 'Datos de'}</label>
      <select id="espacio-datos" value={espacio.uid ?? ''} onChange={(e) => entrarEnEspacio(opciones.find((c) => c.uid === e.target.value) ?? ESPACIO_ADMIN)}>
        <option value="">{ESPACIO_ADMIN.nombre}</option>
        {opciones.map((c) => (
          <option key={c.uid} value={c.uid!}>{c.nombre}</option>
        ))}
      </select>
    </div>
  );
}
