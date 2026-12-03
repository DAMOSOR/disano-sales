import { useEffect, useState } from 'react';
import { agregarNota, escucharNotas } from '../repositorio';
import { useAuth } from '../../auth/AuthContext';
import type { Nota, TipoEntidad } from '../tipos';
import { BotonDictar } from './BotonDictar';

/** Notas comerciales de una empresa u obra. Solo se añaden: no se pueden borrar desde la app. */
export function Notas({ entidadTipo, entidadId }: { entidadTipo: TipoEntidad; entidadId: string }) {
  const { usuario } = useAuth();
  const [notas, setNotas] = useState<Nota[]>([]);
  const [texto, setTexto] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => escucharNotas(entidadTipo, entidadId, setNotas, () => setError('No se han podido cargar las notas.')), [entidadTipo, entidadId]);

  const guardar = async () => {
    setError('');
    setGuardando(true);
    try {
      await agregarNota(entidadTipo, entidadId, texto, usuario?.email ?? undefined);
      setTexto('');
    } catch {
      setError('No se ha podido guardar la nota.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className="bloque" aria-label="Notas comerciales">
      <h2>Notas comerciales</h2>
      <textarea aria-label="Nueva nota" placeholder="Escribe una nota…" rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} />
      <BotonDictar texto={texto} onTexto={setTexto} />
      <button type="button" className="boton" disabled={guardando || !texto.trim()} onClick={() => void guardar()}>
        {guardando ? 'Guardando…' : 'Añadir nota'}
      </button>
      {error && <p className="error">{error}</p>}
      {notas.length === 0 ? (
        <p className="nota">Sin notas todavía.</p>
      ) : (
        <ul className="lista-notas">
          {notas.map((n) => (
            <li key={n.id}>
              <p>{n.texto}</p>
              <small>{n.creadaEn ? new Date(n.creadaEn).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : 'Guardando…'}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
