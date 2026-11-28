import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useComercial } from '../ComercialContext';
import { asignarJefeObra, eliminarContacto, guardarContacto } from '../repositorio';
import type { Contacto, RolContacto } from '../tipos';
import { SelectorEmpresa } from './SelectorEmpresa';

interface Props {
  contacto?: Contacto;
  empresaTipo: 'constructora' | 'instaladora';
  empresaId: string;
  rolPorDefecto: RolContacto;
  onCerrar: () => void;
}

const lista = (t: string) => t.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);

/** Persona de la empresa: nombre, teléfonos, emails y, si es jefe de obra, las obras que lleva. */
export function FormContacto({ contacto, empresaTipo, empresaId, rolPorDefecto, onCerrar }: Props) {
  const { usuario } = useAuth();
  const { obras } = useComercial();
  const [nombre, setNombre] = useState(contacto?.nombre ?? '');
  const [telefonos, setTelefonos] = useState((contacto?.telefonos ?? []).join('\n'));
  const [emails, setEmails] = useState((contacto?.emails ?? []).join('\n'));
  const [esJefe, setEsJefe] = useState((contacto?.rol ?? rolPorDefecto) === 'JEFE DE OBRA');
  const obrasEmpresa = obras.filter((o) => (empresaTipo === 'constructora' ? o.constructoraIds : o.instaladoraIds).includes(empresaId));
  const obrasIniciales = contacto ? obras.filter((o) => o.jefeObraIds.includes(contacto.id)).map((o) => o.id) : [];
  const [obraIds, setObraIds] = useState<string[]>(obrasIniciales);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const guardar = async () => {
    if (!nombre.trim()) {
      setError('Escribe el nombre.');
      return;
    }
    const mails = lista(emails);
    if (mails.some((m) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m))) {
      setError('Algún email no es válido.');
      return;
    }
    setError('');
    setGuardando(true);
    try {
      const rol: RolContacto = esJefe ? 'JEFE DE OBRA' : contacto?.rol === 'JEFE DE OBRA' || !contacto ? 'OTRO' : contacto.rol;
      const id = await guardarContacto(
        contacto?.id ?? null,
        {
          nombre,
          rol,
          telefonos: lista(telefonos),
          emails: mails,
          ...(contacto ? {} : { empresaTipo, empresaId, instaladoraIds: [], fuente: 'Manual' }),
        },
        usuario?.email ?? undefined,
      );
      const finales = esJefe ? obraIds : [];
      await asignarJefeObra(
        id,
        finales.filter((o) => !obrasIniciales.includes(o)),
        obrasIniciales.filter((o) => !finales.includes(o)),
      );
      onCerrar();
    } catch {
      setError('No se ha podido guardar el contacto.');
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!contacto) return;
    setGuardando(true);
    try {
      await eliminarContacto(contacto.id, obrasIniciales);
      onCerrar();
    } catch {
      setError('No se ha podido eliminar el contacto.');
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
      <div className="campo">
        <label htmlFor="contacto-nombre">
          Nombre <span className="obligatorio">*</span>
        </label>
        <input id="contacto-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" />
      </div>
      <div className="campo">
        <label htmlFor="contacto-telefonos">Teléfonos</label>
        <textarea id="contacto-telefonos" rows={2} value={telefonos} onChange={(e) => setTelefonos(e.target.value)} inputMode="tel" />
        <small className="ayuda">Uno por línea.</small>
      </div>
      <div className="campo">
        <label htmlFor="contacto-emails">Emails</label>
        <textarea id="contacto-emails" rows={2} value={emails} onChange={(e) => setEmails(e.target.value)} inputMode="email" />
      </div>
      <label className="casilla">
        <input type="checkbox" checked={esJefe} onChange={(e) => setEsJefe(e.target.checked)} /> Es jefe de obra
      </label>
      {esJefe && (
        <>
          <SelectorEmpresa etiqueta="Obras que lleva" multiple opciones={obrasEmpresa} seleccionados={obraIds} onCambio={setObraIds} />
          {obrasEmpresa.length === 0 && <small className="ayuda">Esta empresa aún no tiene obras: créalas con «+ Nueva obra».</small>}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="botones-fila">
        <button type="submit" className="boton" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar contacto'}
        </button>
        <button type="button" className="boton-secundario-claro" onClick={onCerrar}>
          Cancelar
        </button>
        {contacto &&
          (confirmar ? (
            <div className="confirmar" role="alertdialog" aria-label={`¿Eliminar ${contacto.nombre}?`}>
              <p>
                ¿Eliminar a <strong>{contacto.nombre}</strong>? Se quitará de sus obras.
              </p>
              <button type="button" className="boton-peligro" disabled={guardando} onClick={() => void borrar()}>
                Sí, eliminar
              </button>
              <button type="button" className="boton-secundario-claro" onClick={() => setConfirmar(false)}>
                No
              </button>
            </div>
          ) : (
            <button type="button" className="boton-peligro-texto" onClick={() => setConfirmar(true)}>
              Eliminar contacto
            </button>
          ))}
      </div>
    </form>
  );
}
