import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useComercialOpcional } from '../ComercialContext';
import { eliminarRecordatorio, guardarRecordatorio } from '../repositorio';
import { ahoraLocal, enlaceCalendario, formatoLocal, textoFecha, vencido } from '../recordatorios';
import type { Recordatorio, TipoRecordatorio } from '../tipos';
import { BotonDictar } from './BotonDictar';
import { Icono } from '../../components/Icono';

const FALLO = 'No se ha podido guardar. Comprueba la conexión.';

/** Mañana a las 9:00, como propuesta para un recordatorio nuevo. */
function propuesta() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return formatoLocal(d);
}

/** Hora actual que se refresca cada minuto (para marcar los vencidos). */
export function useAhora() {
  const [ahora, setAhora] = useState(ahoraLocal);
  useEffect(() => {
    const t = setInterval(() => setAhora(ahoraLocal()), 60_000);
    return () => clearInterval(t);
  }, []);
  return ahora;
}

/** Recordatorios de una obra, constructora o instaladora. Van aparte de las notas. */
export function Recordatorios({ entidadTipo, entidadId, nombre }: { entidadTipo: TipoRecordatorio; entidadId: string; nombre: string }) {
  const comercial = useComercialOpcional();
  const autor = useAuth().usuario?.email ?? undefined;
  const ahora = useAhora();
  const todos = (comercial?.recordatorios ?? []).filter((r) => r.entidadTipo === entidadTipo && r.entidadId === entidadId);
  const pendientes = todos.filter((r) => !r.hecho);
  const hechos = todos.filter((r) => r.hecho);
  const [editando, setEditando] = useState<Recordatorio | 'nuevo' | null>(null);
  const [verHechos, setVerHechos] = useState(false);
  const [fallo, setFallo] = useState('');

  const hacer = async (p: Promise<unknown>) => {
    setFallo('');
    try {
      await p;
    } catch {
      setFallo(FALLO);
    }
  };

  return (
    <section className="bloque bloque-recordatorios" aria-label="Recordatorios">
      <h2 className="con-icono"><Icono nombre="recordatorio" cuadro /> Recordatorios ({pendientes.length})</h2>
      {pendientes.length === 0 && editando === null && <p className="nota">Sin recordatorios pendientes.</p>}
      {pendientes.length > 0 && (
        <ul className="lista-recordatorios" aria-label="Recordatorios pendientes">
          {pendientes.map((r) =>
            editando !== 'nuevo' && editando?.id === r.id ? (
              <li key={r.id}>
                <FormRecordatorio inicial={r} onCerrar={() => setEditando(null)} onGuardar={(d) => guardarRecordatorio(r.id, d, autor)} />
              </li>
            ) : (
              <ItemRecordatorio
                key={r.id}
                r={r}
                nombre={nombre}
                ahora={ahora}
                onHecho={() => void hacer(guardarRecordatorio(r.id, { hecho: true }, autor))}
                onEditar={() => setEditando(r)}
                onEliminar={() => void hacer(eliminarRecordatorio(r.id))}
              />
            ),
          )}
        </ul>
      )}
      {editando === 'nuevo' ? (
        <FormRecordatorio
          onCerrar={() => setEditando(null)}
          onGuardar={(d) => guardarRecordatorio(null, { entidadTipo, entidadId, ...d, hecho: false }, autor)}
        />
      ) : (
        <button type="button" className="boton-secundario-claro" onClick={() => setEditando('nuevo')}>
          + Nuevo recordatorio
        </button>
      )}
      {fallo && <p className="error">{fallo}</p>}
      {hechos.length > 0 && (
        <>
          <button type="button" className="enlace-boton" aria-expanded={verHechos} onClick={() => setVerHechos((v) => !v)}>
            {verHechos ? 'Ocultar hechos' : `Ver hechos (${hechos.length})`}
          </button>
          {verHechos && (
            <ul className="lista-recordatorios recordatorios-hechos" aria-label="Recordatorios hechos">
              {hechos.map((r) => (
                <ItemRecordatorio
                  key={r.id}
                  r={r}
                  nombre={nombre}
                  ahora={ahora}
                  onHecho={() => void hacer(guardarRecordatorio(r.id, { hecho: false }, autor))}
                  onEliminar={() => void hacer(eliminarRecordatorio(r.id))}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/** Una fila de recordatorio (se usa también en la lista general). */
export function ItemRecordatorio({
  r,
  nombre,
  ahora,
  onHecho,
  onEditar,
  onEliminar,
  enlace,
}: {
  r: Recordatorio;
  nombre: string;
  ahora: string;
  onHecho: () => void;
  onEditar?: () => void;
  onEliminar: () => void;
  enlace?: ReactNode;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const atrasado = vencido(r, ahora);
  return (
    <li className={`recordatorio ${atrasado ? 'recordatorio-vencido' : ''} ${r.hecho ? 'recordatorio-hecho' : ''}`} aria-label={`Recordatorio: ${r.mensaje}`}>
      <div className="recordatorio-fecha">
        {atrasado && <span className="etiqueta etiqueta-vencido">Toca ya</span>}
        <span>{textoFecha(r.fecha)}</span>
      </div>
      {enlace}
      <p className="recordatorio-mensaje">{r.mensaje}</p>
      {confirmar ? (
        <div className="botones-fila">
          <span>¿Eliminar este recordatorio?</span>
          <button type="button" className="boton-peligro" onClick={onEliminar}>
            Sí, eliminar
          </button>
          <button type="button" className="boton-secundario-claro" onClick={() => setConfirmar(false)}>
            No
          </button>
        </div>
      ) : (
        <div className="recordatorio-acciones">
          <button type="button" className="boton-secundario-claro" onClick={onHecho}>
            {r.hecho ? <><Icono nombre="deshacer" /> Pendiente</> : <><Icono nombre="hecho" /> Hecho</>}
          </button>
          {!r.hecho && (
            <a className="boton-secundario-claro" href={enlaceCalendario(r, nombre)} target="_blank" rel="noreferrer">
              <Icono nombre="calendario" /> Al calendario
            </a>
          )}
          {onEditar && (
            <button type="button" className="boton-secundario-claro" onClick={onEditar}>
              Editar
            </button>
          )}
          <button type="button" className="boton-secundario-claro" onClick={() => setConfirmar(true)}>
            Eliminar
          </button>
        </div>
      )}
    </li>
  );
}

export function FormRecordatorio({
  inicial,
  onGuardar,
  onCerrar,
}: {
  inicial?: Recordatorio;
  onGuardar: (d: { mensaje: string; fecha: string }) => Promise<unknown>;
  onCerrar: () => void;
}) {
  const base = inicial?.fecha ?? propuesta();
  const [mensaje, setMensaje] = useState(inicial?.mensaje ?? '');
  const [dia, setDia] = useState(base.slice(0, 10));
  const [hora, setHora] = useState(base.slice(11, 16));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const guardar = async () => {
    if (!mensaje.trim()) return setError('Escribe el mensaje del recordatorio.');
    if (!dia || !hora) return setError('Elige el día y la hora.');
    setError('');
    setGuardando(true);
    try {
      await onGuardar({ mensaje: mensaje.trim(), fecha: `${dia}T${hora}` });
      onCerrar();
    } catch {
      setError(FALLO);
      setGuardando(false);
    }
  };

  return (
    <div className="formulario-bloque" role="form" aria-label={inicial ? 'Editar recordatorio' : 'Nuevo recordatorio'}>
      <div className="campo">
        <label htmlFor="rec-mensaje">Mensaje</label>
        <textarea id="rec-mensaje" rows={3} placeholder="Ej.: Hablar con el jefe de obra sobre el alumbrado del garaje" value={mensaje} onChange={(e) => setMensaje(e.target.value)} />
        <BotonDictar texto={mensaje} onTexto={setMensaje} />
      </div>
      <div className="fila-campos">
        <div className="campo">
          <label htmlFor="rec-dia">Día</label>
          <input id="rec-dia" type="date" value={dia} onChange={(e) => setDia(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="rec-hora">Hora</label>
          <input id="rec-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="botones-fila">
        <button type="button" className="boton" disabled={guardando} onClick={() => void guardar()}>
          {guardando ? 'Guardando…' : 'Guardar recordatorio'}
        </button>
        <button type="button" className="boton-secundario-claro" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
