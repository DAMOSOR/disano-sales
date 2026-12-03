import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { escuchar } from './repositorio';
import type { Constructora, Contacto, Obra, Oportunidad, Recordatorio, Relacion } from './tipos';

interface EstadoComercial {
  constructoras: Constructora[];
  relaciones: Relacion[];
  obras: Obra[];
  oportunidades: Oportunidad[];
  contactos: Contacto[];
  recordatorios: Recordatorio[];
  cargando: boolean;
  error: string;
}

const Contexto = createContext<EstadoComercial | null>(null);

/** Escucha en tiempo real las colecciones comerciales (pequeñas) mientras hay sesión. */
export function ComercialProvider({ children }: { children: ReactNode }) {
  const [constructoras, setConstructoras] = useState<Constructora[]>([]);
  const [relaciones, setRelaciones] = useState<Relacion[]>([]);
  const [obras, setObras] = useState<Obra[]>([]);
  const [oportunidades, setOportunidades] = useState<Oportunidad[]>([]);
  const [contactos, setContactos] = useState<Contacto[]>([]);
  const [recordatorios, setRecordatorios] = useState<Recordatorio[]>([]);
  const [pendientes, setPendientes] = useState(6);
  const [error, setError] = useState('');

  useEffect(() => {
    const listo = new Set<string>();
    const marcar = (k: string) => {
      if (!listo.has(k)) {
        listo.add(k);
        setPendientes(6 - listo.size);
      }
    };
    const fallo = (e: Error) => {
      setError(/permission|insufficient/i.test(e.message) ? 'Sin permiso para leer los datos comerciales.' : 'No se han podido cargar los datos comerciales.');
      setPendientes(0);
    };
    const porNombre = <T extends { nombre: string }>(xs: T[]) => [...xs].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const bajas = [
      escuchar<Constructora>('constructoras', (x) => { setConstructoras(porNombre(x)); marcar('c'); }, fallo),
      escuchar<Relacion>('relaciones', (x) => { setRelaciones(x); marcar('r'); }, fallo),
      escuchar<Obra>('obras', (x) => { setObras(porNombre(x.map((o) => ({ ...o, constructoraIds: o.constructoraIds ?? [], instaladoraIds: o.instaladoraIds ?? [], jefeObraIds: o.jefeObraIds ?? [] })))); marcar('o'); }, fallo),
      escuchar<Oportunidad>('oportunidades', (x) => { setOportunidades(x); marcar('p'); }, fallo),
      escuchar<Contacto>('contactos', (x) => { setContactos(porNombre(x.map((c) => ({ ...c, telefonos: c.telefonos ?? [], emails: c.emails ?? [], instaladoraIds: c.instaladoraIds ?? [] })))); marcar('k'); }, fallo),
      escuchar<Recordatorio>('recordatorios', (x) => { setRecordatorios([...x].sort((a, b) => a.fecha.localeCompare(b.fecha))); marcar('a'); }, fallo),
    ];
    return () => bajas.forEach((b) => b());
  }, []);

  return (
    <Contexto.Provider value={{ constructoras, relaciones, obras, oportunidades, contactos, recordatorios, cargando: pendientes > 0, error }}>
      {children}
    </Contexto.Provider>
  );
}

export function useComercial(): EstadoComercial {
  const c = useContext(Contexto);
  if (!c) throw new Error('useComercial debe usarse dentro de ComercialProvider');
  return c;
}

/** Versión que no falla fuera del proveedor (p. ej. en fichas reutilizadas en pruebas). */
export function useComercialOpcional(): EstadoComercial | null {
  return useContext(Contexto);
}
