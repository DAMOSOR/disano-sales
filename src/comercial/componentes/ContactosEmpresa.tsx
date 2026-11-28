import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useEmpresas } from '../../empresas/EmpresasContext';
import { enlaceTelefono } from '../../mapa/busqueda';
import { useComercial } from '../ComercialContext';
import type { Contacto, RolContacto } from '../tipos';
import { FormContacto } from './FormContacto';
import { ImportarContactos } from './ImportarContactos';

interface Props {
  empresaTipo: 'constructora' | 'instaladora';
  empresaId: string;
  titulo: string;
  rolPorDefecto: RolContacto;
}

/** Personas de una empresa (jefes de obra, responsables…) con alta manual e importación del teléfono. */
export function ContactosEmpresa({ empresaTipo, empresaId, titulo, rolPorDefecto }: Props) {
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
              <div className="contacto-cabecera">
                <strong>{c.nombre}</strong>
                <span className="estado">{c.rol === 'JEFE DE OBRA' ? 'Jefe de obra' : c.rol === 'RESPONSABLE DE INSTALADORA' ? 'Responsable' : c.cargo || 'Contacto'}</span>
              </div>
              {c.cargo && c.rol !== 'OTRO' && <small>{c.cargo}</small>}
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
          rolPorDefecto={rolPorDefecto}
          onCerrar={() => setModo({})}
        />
      ) : modo.importar ? (
        <ImportarContactos empresaTipo={empresaTipo} empresaId={empresaId} rol={rolPorDefecto} onCerrar={() => setModo({})} />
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
