import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useEmpresas } from '../../empresas/EmpresasContext';
import { useComercial } from '../ComercialContext';
import type { Relacion } from '../tipos';
import { FormRelacion } from './FormRelacion';

interface Props {
  /** Desde qué lado se mira: ficha de constructora o de instaladora. */
  lado: 'constructora' | 'instaladora';
  entidadId: string;
}

const clasesEstado: Record<string, string> = {
  VERIFICADA: 'estado-ok',
  'PENDIENTE DE CONFIRMACIÓN': 'estado-pendiente',
  DESCARTADA: 'estado-descartado',
};

/** Relaciones constructora ↔ instaladora de una empresa, con alta y edición. */
export function ListaRelaciones({ lado, entidadId }: Props) {
  const { relaciones, constructoras, obras } = useComercial();
  const { empresas } = useEmpresas();
  const [editando, setEditando] = useState<Relacion | 'nueva' | null>(null);
  const propias = relaciones.filter((r) => (lado === 'constructora' ? r.constructoraId : r.instaladoraId) === entidadId);
  const nombreDe = (r: Relacion) =>
    lado === 'constructora'
      ? empresas.find((e) => e.id === r.instaladoraId)?.nombre ?? r.instaladoraId
      : constructoras.find((c) => c.id === r.constructoraId)?.nombre ?? r.constructoraId;
  const enlaceDe = (r: Relacion) => (lado === 'constructora' ? null : `/constructoras/${r.constructoraId}`);

  return (
    <section className="bloque" aria-label={lado === 'constructora' ? 'Instaladoras relacionadas' : 'Constructoras relacionadas'}>
      <h2>{lado === 'constructora' ? 'Instaladoras relacionadas' : 'Constructoras relacionadas'}</h2>
      {propias.length === 0 && <p className="nota">Sin relaciones registradas.</p>}
      <ul className="lista-relaciones">
        {propias.map((r) => (
          <li key={r.id}>
            <div>
              {enlaceDe(r) ? <Link to={enlaceDe(r)!}>{nombreDe(r)}</Link> : <strong>{nombreDe(r)}</strong>}
              <span className={`estado ${clasesEstado[r.estado] ?? ''}`}>{r.estado}</span>
            </div>
            <small>
              {r.tipo}
              {r.obraId && ` · Obra: ${obras.find((o) => o.id === r.obraId)?.nombre ?? r.obraId}`}
              {` · Fuente: ${r.fuente}`}
              {r.fechaComprobacion && ` · Comprobada: ${r.fechaComprobacion}`}
            </small>
            {r.observaciones && <small>{r.observaciones}</small>}
            <button type="button" className="enlace-boton" onClick={() => setEditando(r)}>
              Editar / cambiar estado
            </button>
          </li>
        ))}
      </ul>
      {editando ? (
        <FormRelacion
          relacion={editando === 'nueva' ? undefined : editando}
          inicial={editando === 'nueva' ? (lado === 'constructora' ? { constructoraId: entidadId } : { instaladoraId: entidadId }) : undefined}
          onCerrar={() => setEditando(null)}
        />
      ) : (
        <button type="button" className="boton-secundario-claro" onClick={() => setEditando('nueva')}>
          + Añadir {lado === 'constructora' ? 'instaladora' : 'constructora'} relacionada
        </button>
      )}
    </section>
  );
}
