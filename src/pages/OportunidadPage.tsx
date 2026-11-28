import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useEmpresas } from '../empresas/EmpresasContext';
import { useComercial } from '../comercial/ComercialContext';
import { guardarOportunidad } from '../comercial/repositorio';
import { ESTADOS_OPORTUNIDAD, POTENCIALES, type Oportunidad } from '../comercial/tipos';
import { validarOportunidad, type Errores } from '../comercial/validacion';
import { CamposFormulario, aValores, numeroOpcional } from '../comercial/componentes/Formulario';
import { SelectorEmpresa } from '../comercial/componentes/SelectorEmpresa';
import { Notas } from '../comercial/componentes/Notas';

/** Alta y edición de una oportunidad de iluminación (una sola pantalla). */
export default function OportunidadPage() {
  const { id = 'nueva' } = useParams();
  const [params] = useSearchParams();
  const esNueva = id === 'nueva';
  const navegar = useNavigate();
  const { usuario } = useAuth();
  const { empresas } = useEmpresas();
  const { oportunidades, obras, constructoras, cargando } = useComercial();
  const actual = esNueva ? undefined : oportunidades.find((o) => o.id === id);

  const [valores, setValores] = useState<Record<string, string>>({});
  const [cargado, setCargado] = useState(false);
  const [errores, setErrores] = useState<Errores>({});
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');

  // Rellena el formulario una vez (al crear, con la obra/constructora de la URL si viene).
  useEffect(() => {
    if (cargado) return;
    if (esNueva) {
      const obra = obras.find((o) => o.id === params.get('obra'));
      setValores({
        potencial: 'SIN VALORAR',
        estado: 'NUEVA',
        ...(obra ? { obraId: obra.id, ...(obra.constructoraIds.length === 1 ? { constructoraId: obra.constructoraIds[0] } : {}) } : {}),
        ...(params.get('constructora') ? { constructoraId: params.get('constructora')! } : {}),
      });
      setCargado(true);
    } else if (actual) {
      setValores({ potencial: 'SIN VALORAR', estado: 'NUEVA', ...aValores(actual) });
      setCargado(true);
    }
  }, [cargado, esNueva, actual, obras, params]);

  const cambiar = (k: string, v: string) => setValores((x) => ({ ...x, [k]: v }));

  const guardar = async () => {
    const datos: Omit<Oportunidad, 'id'> = {
      obraId: valores.obraId || undefined,
      constructoraId: valores.constructoraId || undefined,
      instaladoraId: valores.instaladoraId || undefined,
      contacto: valores.contacto || undefined,
      potencial: (valores.potencial as Oportunidad['potencial']) ?? 'SIN VALORAR',
      importeEstimado: numeroOpcional(valores.importeEstimado),
      estado: (valores.estado as Oportunidad['estado']) ?? 'NUEVA',
      proximaAccion: valores.proximaAccion || undefined,
      fechaProximaAccion: valores.fechaProximaAccion || undefined,
      observaciones: valores.observaciones || undefined,
    };
    const e = validarOportunidad(datos);
    setErrores(e);
    if (Object.keys(e).length) return;
    setGuardando(true);
    setMensaje('');
    try {
      const nuevoId = await guardarOportunidad(esNueva ? null : id, datos, usuario?.email ?? undefined);
      setMensaje('Guardada.');
      if (esNueva) navegar(`/oportunidades/${nuevoId}`, { replace: true });
    } catch {
      setMensaje('No se ha podido guardar. Comprueba la conexión.');
    } finally {
      setGuardando(false);
    }
  };

  if (!esNueva && !actual) {
    return (
      <section className="pagina">
        <Link to="/seguimiento">← Seguimiento</Link>
        <p className="nota">{cargando ? 'Cargando…' : 'No se encuentra esta oportunidad.'}</p>
      </section>
    );
  }

  return (
    <section className="pagina">
      <Link to="/seguimiento">← Seguimiento</Link>
      <h1>{esNueva ? 'Nueva oportunidad' : 'Oportunidad'}</h1>
      <form
        className="formulario-bloque"
        aria-label="Datos de la oportunidad"
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        <div className="campo">
          <label htmlFor="campo-obraId">Obra relacionada</label>
          <select id="campo-obraId" value={valores.obraId ?? ''} onChange={(e) => cambiar('obraId', e.target.value)}>
            <option value="">— Ninguna —</option>
            {obras.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </select>
          {errores.obraId && <small className="error">{errores.obraId}</small>}
        </div>
        <SelectorEmpresa etiqueta="Constructora" opciones={constructoras} seleccionados={valores.constructoraId ? [valores.constructoraId] : []} onCambio={(ids) => cambiar('constructoraId', ids[0] ?? '')} />
        <SelectorEmpresa etiqueta="Instaladora eléctrica" opciones={empresas} seleccionados={valores.instaladoraId ? [valores.instaladoraId] : []} onCambio={(ids) => cambiar('instaladoraId', ids[0] ?? '')} />
        <CamposFormulario
          valores={valores}
          errores={errores}
          onCambio={cambiar}
          campos={[
            { nombre: 'contacto', etiqueta: 'Contacto comercial' },
            { nombre: 'potencial', etiqueta: 'Potencial de iluminación', tipo: 'select', opciones: POTENCIALES },
            { nombre: 'importeEstimado', etiqueta: 'Importe estimado (€)', tipo: 'numero', ayuda: 'Solo si se conoce.' },
            { nombre: 'estado', etiqueta: 'Estado de seguimiento', tipo: 'select', opciones: ESTADOS_OPORTUNIDAD },
            { nombre: 'proximaAccion', etiqueta: 'Próxima acción' },
            { nombre: 'fechaProximaAccion', etiqueta: 'Fecha de próxima acción', tipo: 'fecha' },
            { nombre: 'observaciones', etiqueta: 'Observaciones', tipo: 'textarea' },
          ]}
        />
        {mensaje && <p className="nota" role="status">{mensaje}</p>}
        <button type="submit" className="boton" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      </form>
      {!esNueva && <Notas entidadTipo="oportunidad" entidadId={id} />}
    </section>
  );
}
