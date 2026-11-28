import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useComercialOpcional } from '../comercial/ComercialContext';
import { ListaRelaciones } from '../comercial/componentes/ListaRelaciones';
import { Notas } from '../comercial/componentes/Notas';
import { ContactosEmpresa } from '../comercial/componentes/ContactosEmpresa';
import {
  enlaceBuscarDireccion,
  enlaceComoLlegar,
  enlaceGoogleMaps,
  enlaceTelefono,
  enlaceWeb,
} from './busqueda';
import { formatearDistancia } from '../empresas/distancia';
import { tieneUbicacion, type Empresa } from '../empresas/tipos';

interface Props {
  empresa: Empresa;
  onCerrar: () => void;
  /** Distancia desde tu posición, si se conoce. */
  km?: number;
  /** Muestra el botón «Ver en el mapa» (desde el listado). */
  enlaceMapa?: boolean;
}

/** Ficha de una empresa. Solo muestra los datos que existen en la fuente. */
export function FichaEmpresa({ empresa, onCerrar, km, enlaceMapa }: Props) {
  const conUbicacion = tieneUbicacion(empresa);
  const lugar = [empresa.cp, empresa.municipio].filter(Boolean).join(' ');
  const comercial = useComercialOpcional();
  const esConstructora = empresa.tipo === 'constructora';
  const [verMas, setVerMas] = useState(false);
  const nRelaciones = comercial?.relaciones.filter((r) => r.instaladoraId === empresa.id && r.estado !== 'DESCARTADA').length ?? 0;
  return (
    <section className="ficha" aria-label={`Ficha de ${empresa.nombre}`}>
      <div className="ficha-cabecera">
        <h2>{empresa.nombre}</h2>
        <button type="button" className="ficha-cerrar" onClick={onCerrar} aria-label="Cerrar ficha">
          ✕
        </button>
      </div>
      <p className={`etiqueta-tipo ${esConstructora ? 'tipo-constructora' : 'tipo-instaladora'}`}>{esConstructora ? 'Constructora' : 'Instaladora eléctrica'}</p>
      {empresa.prueba && <p className="etiqueta-prueba">Empresa ficticia de prueba</p>}
      {empresa.duplicado && (
        <p className="etiqueta-duplicado">
          Posible registro duplicado ({empresa.duplicado.estado === 'PROBABLE' ? 'probable' : 'posible'}), pendiente de revisar
        </p>
      )}
      <dl className="ficha-datos">
        {empresa.direccion && (
          <>
            <dt>Dirección</dt>
            <dd>{empresa.direccion}</dd>
          </>
        )}
        {lugar && (
          <>
            <dt>Municipio</dt>
            <dd>{lugar}</dd>
          </>
        )}
        {empresa.telefono && (
          <>
            <dt>Teléfono</dt>
            <dd>
              <a href={enlaceTelefono(empresa.telefono)}>{empresa.telefono}</a>
            </dd>
          </>
        )}
        {empresa.email && (
          <>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${empresa.email}`}>{empresa.email}</a>
            </dd>
          </>
        )}
        {empresa.web && (
          <>
            <dt>Web</dt>
            <dd>
              <a href={enlaceWeb(empresa.web)} target="_blank" rel="noopener noreferrer">
                {empresa.web.replace(/^https?:\/\//, '').replace(/\/$/, '')}
              </a>
            </dd>
          </>
        )}
        {km !== undefined && (
          <>
            <dt>Distancia</dt>
            <dd>{formatearDistancia(km)} en línea recta</dd>
          </>
        )}
        {empresa.actividad && empresa.actividad !== 'No indicada en la fuente' && (
          <>
            <dt>Actividad</dt>
            <dd className="ficha-actividad">{empresa.actividad}</dd>
          </>
        )}
        {empresa.fuente && (
          <>
            <dt>Fuente</dt>
            <dd>{empresa.fuente}</dd>
          </>
        )}
      </dl>
      {!conUbicacion && <p className="nota ficha-nota">Ubicación sin verificar: no aparece en el mapa.</p>}
      <div className="ficha-botones">
        {esConstructora && (
          <Link className="boton boton-enlace" to={`/constructoras/${encodeURIComponent(empresa.id)}`}>
            Abrir ficha completa
          </Link>
        )}
        {conUbicacion ? (
          <>
            <a className="boton boton-enlace" href={enlaceComoLlegar(empresa.lat, empresa.lng)} target="_blank" rel="noopener noreferrer">
              Cómo llegar (Google Maps)
            </a>
            {enlaceMapa ? (
              <Link className="boton-secundario-claro" to={`/mapa?empresa=${encodeURIComponent(empresa.id)}`}>
                Ver en el mapa
              </Link>
            ) : (
              <a className="boton-secundario-claro" href={enlaceGoogleMaps(empresa.lat, empresa.lng)} target="_blank" rel="noopener noreferrer">
                Abrir en Google Maps
              </a>
            )}
          </>
        ) : (
          empresa.direccion && (
            <a
              className="boton boton-enlace"
              href={enlaceBuscarDireccion([empresa.direccion, empresa.cp, empresa.municipio, empresa.provincia])}
              target="_blank"
              rel="noopener noreferrer"
            >
              Buscar la dirección en Google Maps
            </a>
          )
        )}
      </div>
      {/* Instaladoras: relaciones con constructoras y notas comerciales (solo dentro de la app con sesión). */}
      {comercial && !esConstructora && (
        <>
          <button type="button" className="enlace-boton ver-mas" aria-expanded={verMas} onClick={() => setVerMas((v) => !v)}>
            {verMas ? 'Ocultar relaciones y notas' : `Relaciones y notas${nRelaciones ? ` (${nRelaciones} constructora${nRelaciones > 1 ? 's' : ''})` : ''}`}
          </button>
          {verMas && (
            <>
              <ListaRelaciones lado="instaladora" entidadId={empresa.id} />
              {(() => {
                const jefes = comercial.contactos.filter((k) => k.instaladoraIds.includes(empresa.id));
                return jefes.length > 0 ? (
                  <section className="bloque" aria-label="Jefes de obra que trabajan con ella">
                    <h2>Jefes de obra que trabajan con ella</h2>
                    <ul className="lista-simple">
                      {jefes.map((k) => {
                        const cons = comercial.constructoras.find((c) => c.id === k.empresaId);
                        return (
                          <li key={k.id}>
                            {k.nombre}
                            {cons && <> · <Link to={`/constructoras/${cons.id}`}>{cons.nombre}</Link></>}
                            {k.telefonos[0] && <> · <a href={enlaceTelefono(k.telefonos[0])}>{k.telefonos[0]}</a></>}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ) : null;
              })()}
              <ContactosEmpresa empresaTipo="instaladora" empresaId={empresa.id} titulo="Responsables y contactos" rolPorDefecto="RESPONSABLE DE INSTALADORA" />
              <Notas entidadTipo="instaladora" entidadId={empresa.id} />
            </>
          )}
        </>
      )}
    </section>
  );
}
