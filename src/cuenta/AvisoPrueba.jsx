import { useCuenta } from './CuentaContext.jsx'
import { SimboloIso } from '../tienda/piezas.jsx'

/**
 * Franja fija de la cuenta de prueba (`account.test === true`, 18/12). Va dentro
 * de la barra sticky del encabezado: se ve en toda la tienda mientras dure la
 * sesion. Los pedidos de esta cuenta no llegan a Ventas (api/pedido.js).
 */
export default function AvisoPrueba() {
  const { esPrueba } = useCuenta()
  if (!esPrueba) return null
  return (
    <p className="cr-aviso-prueba" role="status">
      <SimboloIso forma="alerta" className="h-3.5 w-3.5 shrink-0" />
      Cuenta de prueba: los pedidos no llegan a Ventas
    </p>
  )
}
