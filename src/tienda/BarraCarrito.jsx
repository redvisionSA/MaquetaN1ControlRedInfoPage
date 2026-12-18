import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTienda } from './TiendaContext.jsx'
import { Importe } from './piezas.jsx'
import { IconoCarrito } from './Iconos.jsx'

/**
 * Barra fija del carrito en telefono y tablet (< 1024 px), con lo que va del
 * pedido a la vista: unidades y subtotal (sin IVA, «+ IVA», como toda la
 * tienda). «Ver carrito» abre el cajon (cantidades editables), «Pedir» va
 * directo al cierre. No aparece en el carrito ni en la ficha (que tiene su
 * propia barra de compra), ni con el cajon abierto.
 *
 * Publica su alto en --cr-abajo: WhatsApp, el ticket y el final de la pagina
 * suben para no quedar tapados.
 */
export default function BarraCarrito() {
  const { resumen, carritoAbierto, setCarritoAbierto } = useTienda()
  const { pathname } = useLocation()
  const oculta = resumen.unidades === 0 || carritoAbierto || pathname === '/carrito' || pathname.startsWith('/producto/')

  useEffect(() => {
    const raiz = document.documentElement
    if (oculta) raiz.style.removeProperty('--cr-abajo')
    else raiz.style.setProperty('--cr-abajo', '68px')
    return () => raiz.style.removeProperty('--cr-abajo')
  }, [oculta])

  if (oculta) return null
  const sinIva = resumen.subtotalSinIva !== null
  return (
    <div className="cr-barra-carrito lg:hidden" role="region" aria-label="Resumen del carrito">
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[var(--text-muted)]">
            <span className="num">{resumen.unidades}</span> {resumen.unidades === 1 ? 'unidad' : 'unidades'}
            {resumen.hayAConfirmar ? ' · hay precios a confirmar' : ''}
          </p>
          <Importe valor={sinIva ? resumen.subtotalSinIva : resumen.total} masIva={sinIva} moneda={resumen.moneda} tamano="sm" />
        </div>
        <button type="button" onClick={() => setCarritoAbierto(true)} className="cr-btn-glass min-h-[44px] shrink-0 px-3 text-sm">
          <IconoCarrito className="h-4 w-4" />
          Ver
        </button>
        <Link to="/carrito" className="cr-btn-primary min-h-[44px] shrink-0 px-4 text-sm">
          Pedir
        </Link>
      </div>
    </div>
  )
}
