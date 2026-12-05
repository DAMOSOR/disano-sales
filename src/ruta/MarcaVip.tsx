import { Icono } from '../components/Icono';

/** Etiqueta dorada «VIP» con corona, para distinguir clientes VIP en los listados de la ruta. */
export function MarcaVip() {
  return (
    <span className="marca-vip" title="Cliente VIP">
      <Icono nombre="vip" tamano={14} /> VIP
    </span>
  );
}

/** Corona encima del número de la parada, como en el mapa. */
export function CoronaNumero() {
  return (
    <span className="corona-numero" aria-hidden="true">
      <Icono nombre="vip" tamano={16} />
    </span>
  );
}
