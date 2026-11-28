import { useMemo, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useEmpresas } from '../../empresas/EmpresasContext';
import { useComercial } from '../ComercialContext';
import { guardarRelacion } from '../repositorio';
import { ESTADOS_RELACION, TIPOS_RELACION, type EstadoRelacion, type Relacion } from '../tipos';
import { validarRelacion, type Errores } from '../validacion';
import { CamposFormulario, aValores } from './Formulario';
import { SelectorEmpresa } from './SelectorEmpresa';

interface Props {
  /** Relación existente, o datos iniciales para una nueva (constructora y/o instaladora fijadas). */
  relacion?: Relacion;
  inicial?: Partial<Relacion>;
  onCerrar: () => void;
}

/** Alta/edición de una relación. Nunca se crea sin fuente (evidencia). */
export function FormRelacion({ relacion, inicial, onCerrar }: Props) {
  const { usuario } = useAuth();
  const { empresas } = useEmpresas();
  const { constructoras, obras } = useComercial();
  const [valores, setValores] = useState<Record<string, string>>({
    estado: 'PENDIENTE DE CONFIRMACIÓN',
    tipo: TIPOS_RELACION[0],
    ...aValores(inicial ?? {}),
    ...aValores(relacion ?? {}),
  });
  const [errores, setErrores] = useState<Errores>({});
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState('');
  const cambiar = (k: string, v: string) => setValores((x) => ({ ...x, [k]: v }));

  const constructoraFija = Boolean(relacion?.constructoraId ?? inicial?.constructoraId);
  const instaladoraFija = Boolean(relacion?.instaladoraId ?? inicial?.instaladoraId);
  const obrasPosibles = useMemo(
    () => obras.filter((o) => !valores.constructoraId || o.constructoraIds.includes(valores.constructoraId) || o.id === valores.obraId),
    [obras, valores.constructoraId, valores.obraId],
  );

  const guardar = async () => {
    const datos: Omit<Relacion, 'id'> = {
      constructoraId: valores.constructoraId ?? '',
      instaladoraId: valores.instaladoraId ?? '',
      obraId: valores.obraId || undefined,
      tipo: valores.tipo ?? '',
      fuente: valores.fuente ?? '',
      fechaComprobacion: valores.fechaComprobacion || undefined,
      observaciones: valores.observaciones || undefined,
      estado: (valores.estado as EstadoRelacion) ?? 'PENDIENTE DE CONFIRMACIÓN',
    };
    const e = validarRelacion(datos);
    setErrores(e);
    if (Object.keys(e).length) return;
    setGuardando(true);
    setFallo('');
    try {
      await guardarRelacion(relacion?.id ?? null, datos, usuario?.email ?? undefined);
      onCerrar();
    } catch {
      setFallo('No se ha podido guardar la relación.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form
      className="formulario-bloque"
      aria-label={relacion ? 'Editar relación' : 'Nueva relación'}
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <h3>{relacion ? 'Editar relación' : 'Nueva relación'}</h3>
      <p className="ayuda">Solo con evidencia: indica siempre la fuente. Si no está confirmada, déjala como «PENDIENTE DE CONFIRMACIÓN».</p>
      {!constructoraFija && (
        <SelectorEmpresa
          etiqueta="Constructora"
          obligatorio
          opciones={constructoras}
          seleccionados={valores.constructoraId ? [valores.constructoraId] : []}
          onCambio={(ids) => cambiar('constructoraId', ids[0] ?? '')}
          error={errores.constructoraId}
        />
      )}
      {!instaladoraFija && (
        <SelectorEmpresa
          etiqueta="Instaladora eléctrica"
          obligatorio
          opciones={empresas}
          seleccionados={valores.instaladoraId ? [valores.instaladoraId] : []}
          onCambio={(ids) => cambiar('instaladoraId', ids[0] ?? '')}
          error={errores.instaladoraId}
        />
      )}
      <div className="campo">
        <label htmlFor="campo-obraId">Obra relacionada</label>
        <select id="campo-obraId" value={valores.obraId ?? ''} onChange={(e) => cambiar('obraId', e.target.value)}>
          <option value="">— Ninguna —</option>
          {obrasPosibles.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre}
            </option>
          ))}
        </select>
      </div>
      <CamposFormulario
        valores={valores}
        errores={errores}
        onCambio={cambiar}
        campos={[
          { nombre: 'tipo', etiqueta: 'Tipo de relación', tipo: 'select', opciones: TIPOS_RELACION, obligatorio: true },
          { nombre: 'fuente', etiqueta: 'Fuente / evidencia', obligatorio: true, ayuda: 'Ej.: acta de adjudicación, conversación con el jefe de obra, web de la empresa…' },
          { nombre: 'fechaComprobacion', etiqueta: 'Fecha de comprobación', tipo: 'fecha' },
          { nombre: 'estado', etiqueta: 'Estado', tipo: 'select', opciones: ESTADOS_RELACION },
          { nombre: 'observaciones', etiqueta: 'Observaciones', tipo: 'textarea' },
        ]}
      />
      {fallo && <p className="error">{fallo}</p>}
      <div className="botones-fila">
        <button type="submit" className="boton" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar relación'}
        </button>
        <button type="button" className="boton-secundario-claro" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
