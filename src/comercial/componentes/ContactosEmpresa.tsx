import { useState } from 'react';
import { Link } from 'react-router-dom';
import { enlaceTelefono } from '../../mapa/busqueda';
import { useComercial } from '../ComercialContext';
import type { Contacto } from '../tipos';
import { FormContacto } from './FormContacto';
import { ImportarContactos } from './ImportarContactos';
import { Icono } from '../../components/Icono';

interface Props {
  empresaTipo: 'constructora' | 'instaladora';
  empresaId: string;
  titulo: string;
}

/**
 * Jefes de obra de una empresa agrupados por la obra que llevan (un jefe con dos obras sale en las dos),
 * más los que aún no tienen obra. Alta de varios a la vez desde la agenda, o a mano.
 */
export function ContactosEmpresa({ empresaTipo, empresaId, titulo }: Props) {
  const { contactos, obras } = useComercial();
  const [modo, setModo] = useState<{ editar?: Contacto | 'nuevo'; importar?: boolean }>({});
  const propios = contactos.filter((c) => c.empresaTipo === empresaTipo && c.empresaId === empresaId);
  const campo = empresaTipo === 'constructora' ? 'constructoraIds' : 'instaladoraIds';
  const grupos = obras
    .filter((o) => o[campo].includes(empresaId))
    .map((o) => ({ obra: o, jefes: propios.filter((c) => o.jefeObraIds.includes(c.id)) }))
    .filter((g) => g.jefes.length > 0);
  const sinObra = propios.filter((c) => !obras.some((o) => o.jefeObraIds.includes(c.id)));

  const fila = (c: Contacto) => (
    <li key={c.id}>
      <span className="jefe-nombre">{c.nombre}</span>
      {c.telefonos[0] && (
        <a className="enlace-llamar" href={enlaceTelefono(c.telefonos[0])}>
          <Icono nombre="telefono" /> {c.telefonos[0]}
        </a>
      )}
      {c.emails[0] && (
        <a href={`mailto:${c.emails[0]}`} aria-label={`Correo a ${c.nombre}`}>
          <Icono nombre="correo" />
        </a>
      )}
      <button type="button" className="enlace-boton" onClick={() => setModo({ editar: c })}>
        Editar
      </button>
    </li>
  );

  return (
    <section className="bloque" id={`contactos-${empresaTipo}`} aria-label={titulo}>
      <h2>
        {titulo} ({propios.length})
      </h2>
      {propios.length === 0 && <p className="nota">Ninguno registrado.</p>}
      {grupos.map(({ obra, jefes }) => (
        <div key={obra.id} className="grupo-jefes-obra" role="group" aria-label={`Jefes de la obra ${obra.nombre}`}>
          <Link className="grupo-jefes-titulo" to={`/obras/${obra.id}`}>
            <Icono nombre="obra" /> Obra {obra.nombre} ›
          </Link>
          <ul className="jefes-lista">{jefes.map(fila)}</ul>
        </div>
      ))}
      {sinObra.length > 0 && (
        <div className="grupo-jefes-obra grupo-sin-obra" role="group" aria-label="Sin obra asignada">
          <span className="grupo-jefes-titulo">Sin obra asignada</span>
          <ul className="jefes-lista">{sinObra.map(fila)}</ul>
        </div>
      )}
      {modo.editar ? (
        <FormContacto contacto={modo.editar === 'nuevo' ? undefined : modo.editar} empresaTipo={empresaTipo} empresaId={empresaId} onCerrar={() => setModo({})} />
      ) : modo.importar ? (
        <ImportarContactos empresaTipo={empresaTipo} empresaId={empresaId} onCerrar={() => setModo({})} />
      ) : (
        <div className="botones-fila">
          <button type="button" className="boton-secundario-claro" onClick={() => setModo({ importar: true })}>
            <Icono nombre="movil" /> Varios de mis contactos
          </button>
          <button type="button" className="boton-secundario-claro" onClick={() => setModo({ editar: 'nuevo' })}>
            + A mano
          </button>
        </div>
      )}
      <p className="ayuda">Para asignar un jefe a una obra, abre la obra.</p>
    </section>
  );
}
