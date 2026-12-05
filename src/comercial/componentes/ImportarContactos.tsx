import { useMemo, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useComercial } from '../ComercialContext';
import { crearContactos } from '../repositorio';
import { elegirContactosTelefono, normalizarTelefono, parsearVCard, soportaSelectorContactos, type ContactoImportado } from '../contactosTelefono';
import type { Contacto } from '../tipos';
import { Icono } from '../../components/Icono';

interface Props {
  empresaTipo: 'constructora' | 'instaladora';
  empresaId: string;
  onCerrar: () => void;
  /** Ids de los jefes de obra creados (p. ej. para asignarlos a la obra que se está editando). */
  onImportados?: (ids: string[]) => void;
}

interface Candidato extends ContactoImportado {
  elegido: boolean;
  /** Nombre del contacto ya guardado con el mismo teléfono o email. */
  yaExiste?: string;
}

/** Importa jefes de obra desde la agenda del teléfono (o un .vcf): nombre, móvil y correo. */
export function ImportarContactos({ empresaTipo, empresaId, onCerrar, onImportados }: Props) {
  const { usuario } = useAuth();
  const { contactos } = useComercial();
  const [candidatos, setCandidatos] = useState<Candidato[] | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [guardando, setGuardando] = useState(false);
  const movil = soportaSelectorContactos();

  // Para no duplicar: teléfonos y emails ya guardados en cualquier contacto.
  const existentes = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of contactos) {
      c.telefonos.forEach((t) => m.set(`t:${normalizarTelefono(t)}`, c.nombre));
      c.emails.forEach((e) => m.set(`e:${e.toLowerCase()}`, c.nombre));
    }
    return m;
  }, [contactos]);

  const preparar = (lista: ContactoImportado[]) => {
    if (lista.length === 0) {
      setMensaje('No se ha recibido ningún contacto.');
      return;
    }
    setCandidatos(
      lista.map((c) => {
        const yaExiste = [...c.telefonos.map((t) => `t:${normalizarTelefono(t)}`), ...c.emails.map((e) => `e:${e}`)]
          .map((k) => existentes.get(k))
          .find(Boolean);
        return { ...c, elegido: !yaExiste, yaExiste };
      }),
    );
  };

  const desdeTelefono = async () => {
    setMensaje('');
    try {
      preparar(await elegirContactosTelefono());
    } catch {
      setMensaje('No se ha podido abrir la agenda del teléfono.');
    }
  };

  const desdeArchivo = async (archivo: File | undefined) => {
    setMensaje('');
    if (!archivo) return;
    try {
      preparar(parsearVCard(await archivo.text()));
    } catch {
      setMensaje('No se ha podido leer el archivo de contactos.');
    }
  };

  const importar = async () => {
    const lista: Array<Omit<Contacto, 'id'>> = (candidatos ?? [])
      .filter((c) => c.elegido)
      .map((c) => ({
        nombre: c.nombre || c.telefonos[0] || c.emails[0],
        rol: 'JEFE DE OBRA' as const,
        // Solo nombre, móvil y correo.
        telefonos: c.telefonos.slice(0, 1),
        emails: c.emails.slice(0, 1),
        empresaTipo,
        empresaId,
        instaladoraIds: [],
        fuente: 'Contactos del teléfono',
      }));
    if (!lista.length) return;
    setGuardando(true);
    try {
      const ids = await crearContactos(lista, usuario?.email ?? undefined);
      const n = ids.length;
      setMensaje(`${n} jefe${n > 1 ? 's' : ''} de obra importado${n > 1 ? 's' : ''}.`);
      setCandidatos(null);
      onImportados?.(ids);
    } catch {
      setMensaje('No se han podido guardar.');
    } finally {
      setGuardando(false);
    }
  };

  const nElegidos = candidatos?.filter((c) => c.elegido).length ?? 0;

  return (
    <div className="formulario-bloque" aria-label="Importar contactos">
      <h3>Importar jefes de obra de mis contactos</h3>
      {!candidatos && (
        <>
          {movil ? (
            <button type="button" className="boton" onClick={() => void desdeTelefono()}>
              <Icono nombre="movil" /> Elegir de la agenda del teléfono
            </button>
          ) : (
            <p className="ayuda">En el ordenador no se puede abrir la agenda del móvil: sube un archivo de contactos (.vcf) exportado del teléfono.</p>
          )}
          <label className="boton-secundario-claro subir-archivo">
            Subir archivo de contactos (.vcf)
            <input type="file" accept=".vcf,text/vcard,text/x-vcard" onChange={(e) => void desdeArchivo(e.target.files?.[0])} />
          </label>
          {movil && <p className="ayuda">Solo se leen los contactos que elijas.</p>}
        </>
      )}
      {candidatos && (
        <>
          <p className="nota">Marca los jefes de obra que quieres guardar:</p>
          <ul className="lista-importar">
            {candidatos.map((c, i) => (
              <li key={i}>
                <label className="casilla">
                  <input
                    type="checkbox"
                    checked={c.elegido}
                    onChange={(e) => setCandidatos((xs) => xs!.map((x, j) => (j === i ? { ...x, elegido: e.target.checked } : x)))}
                  />
                  <span>
                    <strong>{c.nombre || '(sin nombre)'}</strong>
                    <small>{[c.telefonos[0], c.emails[0]].filter(Boolean).join(' · ')}</small>
                    {c.yaExiste && <small className="etiqueta-dup">Ya existe como «{c.yaExiste}»</small>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <button type="button" className="boton" disabled={!nElegidos || guardando} onClick={() => void importar()}>
            {guardando ? 'Guardando…' : `Importar ${nElegidos} jefe${nElegidos === 1 ? '' : 's'} de obra`}
          </button>
        </>
      )}
      {mensaje && <p className="nota" role="status">{mensaje}</p>}
      <button type="button" className="boton-secundario-claro" onClick={onCerrar}>
        Cerrar
      </button>
    </div>
  );
}
