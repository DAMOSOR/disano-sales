import { enlaceGoogleMaps, enlaceTelefono } from './busqueda';
import type { EmpresaMapa } from './tipos';

interface Props {
  empresa: EmpresaMapa;
  onCerrar: () => void;
}

/** Ficha sencilla que aparece al pulsar un marcador. Solo muestra los datos disponibles. */
export function FichaEmpresa({ empresa, onCerrar }: Props) {
  return (
    <section className="ficha" aria-label={`Ficha de ${empresa.nombre}`}>
      <div className="ficha-cabecera">
        <h2>{empresa.nombre}</h2>
        <button type="button" className="ficha-cerrar" onClick={onCerrar} aria-label="Cerrar ficha">
          ✕
        </button>
      </div>
      {empresa.prueba && <p className="etiqueta-prueba">Empresa ficticia de prueba</p>}
      <dl className="ficha-datos">
        {empresa.direccion && (
          <>
            <dt>Dirección</dt>
            <dd>{empresa.direccion}</dd>
          </>
        )}
        {empresa.municipio && (
          <>
            <dt>Municipio</dt>
            <dd>{empresa.municipio}</dd>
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
      </dl>
      <a
        className="boton boton-enlace"
        href={enlaceGoogleMaps(empresa.lat, empresa.lng)}
        target="_blank"
        rel="noopener noreferrer"
      >
        Abrir en Google Maps
      </a>
    </section>
  );
}
