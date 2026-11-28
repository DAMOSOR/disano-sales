import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useComercial } from '../ComercialContext';
import { eliminarContacto, guardarContacto } from '../repositorio';
import type { Contacto } from '../tipos';

interface Props {
  contacto?: Contacto;
  empresaTipo: 'constructora' | 'instaladora';
  empresaId: string;
  onCerrar: () => void;
  /** Se llama con el id del jefe de obra guardado (p. ej. para asignarlo a la obra que se está editando). */
  onGuardado?: (id: string) => void;
}

/**
 * Jefe de obra: solo nombre, móvil y correo.
 * No es un <form> para poder usarse dentro del formulario de la obra.
 * Si el contacto ya tenía más teléfonos o correos, se conservan (solo cambia el primero).
 */
export function FormContacto({ contacto, empresaTipo, empresaId, onCerrar, onGuardado }: Props) {
  const { usuario } = useAuth();
  const { obras } = useComercial();
  const [nombre, setNombre] = useState(contacto?.nombre ?? '');
  const [movil, setMovil] = useState(contacto?.telefonos[0] ?? '');
  const [correo, setCorreo] = useState(contacto?.emails[0] ?? '');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const obrasDelContacto = contacto ? obras.filter((o) => o.jefeObraIds.includes(contacto.id)).map((o) => o.id) : [];
  const sufijo = contacto ? `-${contacto.id}` : '-nuevo';

  const guardar = async () => {
    if (!nombre.trim()) {
      setError('Escribe el nombre.');
      return;
    }
    const mail = correo.trim().toLowerCase();
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setError('El correo no es válido.');
      return;
    }
    setError('');
    setGuardando(true);
    try {
      const otrosTel = (contacto?.telefonos ?? []).slice(1);
      const otrosMail = (contacto?.emails ?? []).slice(1);
      const id = await guardarContacto(
        contacto?.id ?? null,
        {
          nombre,
          telefonos: [movil.trim(), ...otrosTel].filter(Boolean),
          emails: [mail, ...otrosMail].filter(Boolean),
          ...(contacto ? {} : { rol: 'JEFE DE OBRA' as const, empresaTipo, empresaId, instaladoraIds: [], fuente: 'Manual' }),
        },
        usuario?.email ?? undefined,
      );
      onGuardado?.(id);
      onCerrar();
    } catch {
      setError('No se ha podido guardar el jefe de obra.');
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!contacto) return;
    setGuardando(true);
    try {
      await eliminarContacto(contacto.id, obrasDelContacto);
      onCerrar();
    } catch {
      setError('No se ha podido eliminar.');
      setGuardando(false);
    }
  };

  return (
    <div
      className="formulario-bloque"
      role="form"
      aria-label={contacto ? 'Editar jefe de obra' : 'Nuevo jefe de obra'}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
          e.preventDefault();
          void guardar();
        }
      }}
    >
      <h3>{contacto ? 'Editar jefe de obra' : 'Nuevo jefe de obra'}</h3>
      <div className="campo">
        <label htmlFor={`jefe-nombre${sufijo}`}>
          Nombre <span className="obligatorio">*</span>
        </label>
        <input id={`jefe-nombre${sufijo}`} value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" />
      </div>
      <div className="campo">
        <label htmlFor={`jefe-movil${sufijo}`}>Móvil</label>
        <input id={`jefe-movil${sufijo}`} type="tel" inputMode="tel" value={movil} onChange={(e) => setMovil(e.target.value)} />
      </div>
      <div className="campo">
        <label htmlFor={`jefe-correo${sufijo}`}>Correo electrónico</label>
        <input id={`jefe-correo${sufijo}`} type="email" inputMode="email" value={correo} onChange={(e) => setCorreo(e.target.value)} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="botones-fila">
        <button type="button" className="boton" disabled={guardando} onClick={() => void guardar()}>
          {guardando ? 'Guardando…' : 'Guardar jefe de obra'}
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
              Eliminar jefe de obra
            </button>
          ))}
      </div>
    </div>
  );
}
