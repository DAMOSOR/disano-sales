import { ListaObras } from './SeguimientoPage';

/** Pestaña Obras: todas las obras, con búsqueda por obra, municipio o empresa. */
export default function ObrasPage() {
  return (
    <section className="pagina">
      <h1>Obras</h1>
      <ListaObras />
    </section>
  );
}
