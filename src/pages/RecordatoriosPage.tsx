import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useComercial } from '../comercial/ComercialContext';
import { useEmpresas } from '../empresas/EmpresasContext';
import { eliminarRecordatorio, guardarRecordatorio } from '../comercial/repositorio';
import { FormRecordatorio, ItemRecordatorio, useAhora } from '../comercial/componentes/Recordatorios';
import { vencido } from '../comercial/recordatorios';
import type { Recordatorio } from '../comercial/tipos';
import { Icono } from '../components/Icono';

const RUTA = { obra: '/obras', constructora: '/constructoras', instaladora: '/instaladoras' } as const;

/** Todos los recordatorios: los que ya tocan, los próximos y los hechos. */
export default function RecordatoriosPage() {
  const { recordatorios, obras, constructoras, cargando } = useComercial();
  const { empresas } = useEmpresas();
  const autor = useAuth().usuario?.email ?? undefined;
  const ahora = useAhora();
  const [verHechos, setVerHechos] = useState(false);
  const [fallo, setFallo] = useState('');
  const [editando, setEditando] = useState<string | null>(null);

  const nombreDe = (r: Recordatorio) =>
    (r.entidadTipo === 'obra'
      ? obras.find((o) => o.id === r.entidadId)?.nombre
      : r.entidadTipo === 'constructora'
        ? constructoras.find((c) => c.id === r.entidadId)?.nombre
        : empresas.find((e) => e.id === r.entidadId)?.nombre) ?? '(eliminada)';

  const hacer = async (p: Promise<unknown>) => {
    setFallo('');
    try {
      await p;
    } catch {
      setFallo('No se ha podido guardar. Comprueba la conexión.');
    }
  };

  const fila = (r: Recordatorio) =>
    editando === r.id ? (
      <li key={r.id}>
        <p className="recordatorio-de"><Icono nombre={r.entidadTipo} cuadro /> {nombreDe(r)}</p>
        <FormRecordatorio inicial={r} onCerrar={() => setEditando(null)} onGuardar={(d) => guardarRecordatorio(r.id, d, autor)} />
      </li>
    ) : (
    <ItemRecordatorio
      key={r.id}
      r={r}
      nombre={nombreDe(r)}
      ahora={ahora}
      onHecho={() => void hacer(guardarRecordatorio(r.id, { hecho: !r.hecho }, autor))}
      onEditar={() => setEditando(r.id)}
      onEliminar={() => void hacer(eliminarRecordatorio(r.id))}
      enlace={
        <Link className="recordatorio-de" to={`${RUTA[r.entidadTipo]}/${r.entidadId}`}>
          <Icono nombre={r.entidadTipo} cuadro /> {nombreDe(r)} ›
        </Link>
      }
    />
  );

  const yaTocan = recordatorios.filter((r) => vencido(r, ahora));
  const proximos = recordatorios.filter((r) => !r.hecho && !vencido(r, ahora));
  const hechos = recordatorios.filter((r) => r.hecho).reverse();

  return (
    <section className="pagina">
      <h1 className="con-icono"><Icono nombre="recordatorio" cuadro /> Recordatorios</h1>
      <p className="ayuda">Se crean desde la ficha de una obra, constructora o instaladora. Con «Al calendario» el móvil te avisa aunque la app esté cerrada.</p>
      {fallo && <p className="error" role="alert">{fallo}</p>}
      {cargando && recordatorios.length === 0 && <p className="nota">Cargando…</p>}

      <section className="bloque" aria-label="Ya tocan">
        <h2>Ya tocan ({yaTocan.length})</h2>
        {yaTocan.length === 0 ? <p className="nota">Nada pendiente para ahora.</p> : <ul className="lista-recordatorios">{yaTocan.map(fila)}</ul>}
      </section>

      <section className="bloque" aria-label="Próximos">
        <h2>Próximos ({proximos.length})</h2>
        {proximos.length === 0 ? <p className="nota">Sin recordatorios próximos.</p> : <ul className="lista-recordatorios">{proximos.map(fila)}</ul>}
      </section>

      {hechos.length > 0 && (
        <section className="bloque" aria-label="Hechos">
          <button type="button" className="enlace-boton" aria-expanded={verHechos} onClick={() => setVerHechos((v) => !v)}>
            {verHechos ? 'Ocultar hechos' : `Ver hechos (${hechos.length})`}
          </button>
          {verHechos && <ul className="lista-recordatorios recordatorios-hechos">{hechos.map(fila)}</ul>}
        </section>
      )}
    </section>
  );
}
