import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useEmpresas } from '../../empresas/EmpresasContext';
import { useComercial } from '../ComercialContext';
import { asignarJefeObra, guardarContacto } from '../repositorio';
import { ROLES_CONTACTO, type Contacto, type RolContacto } from '../tipos';
import type { Errores } from '../validacion';
import { CamposFormulario } from './Formulario';
import { SelectorEmpresa } from './SelectorEmpresa';

interface Props {
  contacto?: Contacto;
  empresaTipo: 'constructora' | 'instaladora';
  empresaId: string;
  rolPorDefecto: RolContacto;
  onCerrar: () => void;
}

const lista = (t: string | undefined) => (t ?? '').split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);

/** Alta/edición de una persona. Los jefes de obra pueden llevar varias obras e instaladoras. */
export function FormContacto({ contacto, empresaTipo, empresaId, rolPorDefecto, onCerrar }: Props) {
  const { usuario } = useAuth();
  const { empresas } = useEmpresas();
  const { obras } = useComercial();
  const [valores, setValores] = useState<Record<string, string>>({
    nombre: contacto?.nombre ?? '',
    rol: contacto?.rol ?? rolPorDefecto,
    cargo: contacto?.cargo ?? '',
    telefonos: (contacto?.telefonos ?? []).join('\n'),
    emails: (contacto?.emails ?? []).join('\n'),
    fuente: contacto?.fuente ?? 'Manual',
    observaciones: contacto?.observaciones ?? '',
  });
  const obrasEmpresa = obras.filter((o) => (empresaTipo === 'constructora' ? o.constructoraIds : o.instaladoraIds).includes(empresaId));
  const obrasIniciales = contacto ? obras.filter((o) => o.jefeObraIds.includes(contacto.id)).map((o) => o.id) : [];
  const [obraIds, setObraIds] = useState<string[]>(obrasIniciales);
  const [instaladoraIds, setInstaladoraIds] = useState<string[]>(contacto?.instaladoraIds ?? []);
  const [errores, setErrores] = useState<Errores>({});
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState('');
  const esJefe = valores.rol === 'JEFE DE OBRA';

  const guardar = async () => {
    const e: Errores = {};
    if (!valores.nombre.trim()) e.nombre = 'El nombre es obligatorio.';
    if (!valores.fuente.trim()) e.fuente = 'Indica de dónde sale el contacto.';
    const emails = lista(valores.emails);
    if (emails.some((m) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m))) e.emails = 'Algún email no es válido.';
    setErrores(e);
    if (Object.keys(e).length) return;
    setGuardando(true);
    setFallo('');
    try {
      const id = await guardarContacto(
        contacto?.id ?? null,
        {
          nombre: valores.nombre,
          rol: valores.rol as RolContacto,
          cargo: valores.cargo || undefined,
          telefonos: lista(valores.telefonos),
          emails,
          empresaTipo,
          empresaId,
          instaladoraIds: esJefe ? instaladoraIds : contacto?.instaladoraIds ?? [],
          fuente: valores.fuente,
          observaciones: valores.observaciones || undefined,
        },
        usuario?.email ?? undefined,
      );
      if (esJefe) {
        await asignarJefeObra(
          id,
          obraIds.filter((o) => !obrasIniciales.includes(o)),
          obrasIniciales.filter((o) => !obraIds.includes(o)),
        );
      }
      onCerrar();
    } catch {
      setFallo('No se ha podido guardar el contacto.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form
      className="formulario-bloque"
      aria-label={contacto ? 'Editar contacto' : 'Nuevo contacto'}
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <h3>{contacto ? 'Editar contacto' : 'Nuevo contacto'}</h3>
      <CamposFormulario
        valores={valores}
        errores={errores}
        onCambio={(k, v) => setValores((x) => ({ ...x, [k]: v }))}
        campos={[
          { nombre: 'nombre', etiqueta: 'Nombre', obligatorio: true },
          { nombre: 'rol', etiqueta: 'Rol', tipo: 'select', opciones: ROLES_CONTACTO },
          { nombre: 'cargo', etiqueta: 'Cargo' },
          { nombre: 'telefonos', etiqueta: 'Teléfonos', tipo: 'textarea', ayuda: 'Uno por línea.' },
          { nombre: 'emails', etiqueta: 'Emails', tipo: 'textarea', ayuda: 'Uno por línea.' },
          { nombre: 'fuente', etiqueta: 'Fuente', obligatorio: true },
          { nombre: 'observaciones', etiqueta: 'Observaciones', tipo: 'textarea' },
        ]}
      />
      {esJefe && (
        <>
          <SelectorEmpresa etiqueta="Obras que lleva" multiple opciones={obrasEmpresa} seleccionados={obraIds} onCambio={setObraIds} />
          {obrasEmpresa.length === 0 && <small className="ayuda">Esta empresa aún no tiene obras registradas.</small>}
          <SelectorEmpresa etiqueta="Instaladoras con las que trabaja" multiple opciones={empresas} seleccionados={instaladoraIds} onCambio={setInstaladoraIds} />
        </>
      )}
      {fallo && <p className="error">{fallo}</p>}
      <div className="botones-fila">
        <button type="submit" className="boton" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar contacto'}
        </button>
        <button type="button" className="boton-secundario-claro" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
