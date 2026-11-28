/**
 * Importación de contactos:
 *  - En el móvil (Chrome Android): selector de contactos del sistema. Solo se reciben
 *    los contactos que tú eliges; la app nunca ve la agenda completa.
 *  - En el ordenador: archivo .vcf exportado desde los contactos del teléfono.
 */

export interface ContactoImportado {
  nombre: string;
  telefonos: string[];
  emails: string[];
}

interface SelectorContactos {
  select(propiedades: string[], opciones?: { multiple?: boolean }): Promise<Array<{ name?: string[]; tel?: string[]; email?: string[] }>>;
}

export function soportaSelectorContactos(): boolean {
  return typeof navigator !== 'undefined' && 'contacts' in navigator && typeof window !== 'undefined' && 'ContactsManager' in window;
}

/** Abre el selector de contactos del teléfono. */
export async function elegirContactosTelefono(): Promise<ContactoImportado[]> {
  const c = (navigator as unknown as { contacts: SelectorContactos }).contacts;
  const elegidos = await c.select(['name', 'tel', 'email'], { multiple: true });
  return elegidos
    .map((x) => ({
      nombre: (x.name?.[0] ?? '').trim(),
      telefonos: unicos((x.tel ?? []).map((t) => t.trim()).filter(Boolean)),
      emails: unicos((x.email ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean)),
    }))
    .filter((x) => x.nombre || x.telefonos.length || x.emails.length);
}

/** Teléfono comparable: solo cifras, sin prefijo de España. */
export function normalizarTelefono(t: string): string {
  const d = t.replace(/\D/g, '');
  return d.replace(/^(0034|34)(?=\d{9}$)/, '');
}

const unicos = (xs: string[]) => [...new Set(xs)];

function decodificarQP(texto: string): string {
  const bytes: number[] = [];
  const s = texto.replace(/=\r?\n/g, '');
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '=' && /^[0-9A-F]{2}$/i.test(s.slice(i + 1, i + 3))) {
      bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(...new TextEncoder().encode(s[i]));
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

/** Lee un archivo vCard (.vcf) con uno o varios contactos. */
export function parsearVCard(texto: string): ContactoImportado[] {
  // Desplegar líneas: las que empiezan por espacio continúan la anterior; también las de quoted-printable con "=" final.
  const lineas = texto
    .replace(/\r\n/g, '\n')
    .replace(/=\n/g, '=\u0000')
    .replace(/\n[ \t]/g, '')
    .split('\n')
    .map((l) => l.replace(/=\u0000/g, '=\n'));
  const res: ContactoImportado[] = [];
  let actual: ContactoImportado | null = null;
  let nombreN = '';
  for (const linea of lineas) {
    const sep = linea.indexOf(':');
    if (sep < 0) continue;
    const cabecera = linea.slice(0, sep);
    let valor = linea.slice(sep + 1);
    const [prop, ...params] = cabecera.split(';');
    const clave = prop.replace(/^item\d+\./i, '').toUpperCase();
    if (params.some((p) => /ENCODING=QUOTED-PRINTABLE/i.test(p))) valor = decodificarQP(valor);
    valor = valor.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/gi, ' ').trim();
    if (clave === 'BEGIN' && /VCARD/i.test(valor)) {
      actual = { nombre: '', telefonos: [], emails: [] };
      nombreN = '';
    } else if (clave === 'END' && actual) {
      if (!actual.nombre) actual.nombre = nombreN;
      actual.telefonos = unicos(actual.telefonos);
      actual.emails = unicos(actual.emails);
      if (actual.nombre || actual.telefonos.length || actual.emails.length) res.push(actual);
      actual = null;
    } else if (actual) {
      if (clave === 'FN') actual.nombre = valor;
      else if (clave === 'N') nombreN = valor.split(';').filter(Boolean).reverse().join(' ').trim();
      else if (clave === 'TEL' && valor) actual.telefonos.push(valor.replace(/^tel:/i, ''));
      else if (clave === 'EMAIL' && valor) actual.emails.push(valor.toLowerCase());
    }
  }
  return res;
}
