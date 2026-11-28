import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useEmpresas } from '../../empresas/EmpresasContext';
import { enlaceTelefono } from '../../mapa/busqueda';
import { useComercial } from '../ComercialContext';
import type { Contacto } from '../tipos';
import { FormContacto } from './FormContacto';
import { ImportarContactos } from './ImportarContactos';

interface Props {
  empresaTipo: 'constructora' | 'instaladora';
  empresaId: string;
  titulo: string;
}

/** Jefes de obra de una empresa (nombre, móvil y correo), con alta a mano o desde la agenda del teléfono. */
export function ContactosEmpresa({ empresaTipo, empresaId, titulo }: Props) {
  const { contactos, obras } = useComercial();
  const { empresas } = useEmpresas();
  const [modo, setModo] = useState<{ editar?: Contacto | 'nuevo'; importar?: boolean }>({});
  const propios = contactos.filter((c) => c.empresaTipo === empresaTipo && c.empresaId === empresaId);
  const nombreInst = (id: string) => empresas.find((e) => e.id === id)?.nombre ?? id;

  return (
    <section className="bloque" id={`contactos-${empresaTipo}`} aria-label={titulo}>
      <h2>
        {titulo} ({propios.length})
      </h2>
      {propios.length === 0 && <p className="nota">Ninguno registrado.</p>}
      <ul className="lista-contactos">
        {propios.map((c) => {
          const obrasDe = obras.filter((o) => o.jefeObraIds.includes(c.id));
          return (
            <li key={c.id}>
              <strong>{c.nombre}</strong>
              <div className="contacto-enlaces">
                {c.telefonos.map((t) => (
                  <a key={t} className="enlace-llamar" href={enlaceTelefono(t)}>
                    📞 {t}
                  </a>
                ))}
                {c.emails.map((m) => (
                  <a key={m} href={`mailto:${m}`}>
                    ✉️ {m}
                  </a>
                ))}
              </div>
              {obrasDe.length > 0 && (
                <small>
                  Obras:{' '}
                  {obrasDe.map((o, i) => (
                    <span key={o.id}>
                      {i > 0 && ', '}
                      <Link to={`/obras/${o.id}`}>{o.nombre}</Link>
                    </span>
                  ))}
                </small>
              )}
              {c.instaladoraIds.length > 0 && <small>Instaladoras: {c.instaladoraIds.map(nombreInst).join(', ')}</small>}
              <button type="button" className="enlace-boton" onClick={() => setModo({ editar: c })}>
                Editar
              </button>
            </li>
          );
        })}
      </ul>
      {modo.editar ? (
        <FormContacto
          contacto={modo.editar === 'nuevo' ? undefined : modo.editar}
          empresaTipo={empresaTipo}
          empresaId={empresaId}
          onCerrar={() => setModo({})}
        />
      ) : modo.importar ? (
        <ImportarContactos empresaTipo={empresaTipo} empresaId={empresaId} onCerrar={() => setModo({})} />
      ) : (
        <div className="botones-fila">
          <button type="button" className="boton-secundario-claro" onClick={() => setModo({ importar: true })}>
            📱 Importar de mis contactos
          </button>
          <button type="button" className="boton-secundario-claro" onClick={() => setModo({ editar: 'nuevo' })}>
            + Añadir a mano
          </button>
        </div>
      )}
    </section>
  );
}
