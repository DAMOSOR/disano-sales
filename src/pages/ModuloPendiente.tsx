/** Pantalla provisional para los módulos que se desarrollarán en fases posteriores. */
export function ModuloPendiente({ titulo }: { titulo: string }) {
  return (
    <section className="pagina">
      <h1>{titulo}</h1>
      <p className="nota">Módulo pendiente de desarrollo.</p>
    </section>
  );
}
