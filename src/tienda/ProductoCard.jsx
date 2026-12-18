import { memo } from 'react'
import { Link } from 'react-router-dom'
import { useTienda } from './TiendaContext.jsx'
import { BotonFavorito, Disponibilidad, ImagenProducto, InvitacionStock, LogoMarca, Precio, sePuedeComprar } from './piezas.jsx'
import { IconoBasura, IconoCarrito, IconoMas, IconoMenos, IconoWhatsapp } from './Iconos.jsx'
import { enlaceWhatsapp, mensajeProducto } from './whatsapp.js'
import { etiquetasClave } from './specs.js'

/**
 * Tarjeta de producto, superficie solida (la tienda no usa vidrio en las
 * tarjetas: se comparan precios y especificaciones, no se contempla).
 *
 * Jerarquia (escaneo en F): imagen, marca, nombre, especificaciones clave,
 * disponibilidad, precio y una sola accion. `vista="lista"` la acuesta para
 * comparar en fila, como en las tiendas de tecnologia.
 */
/**
 * Cantidad en la tarjeta: una vez en el carrito, «Agregar» pasa a − n + sin
 * salir de la grilla (en 1, el − quita). Mismo alto que la tecla: la tarjeta no
 * salta. 44 px por boton, input a 16 px.
 */
function CantidadTarjeta({ producto, cantidad }) {
  const { cambiarCantidad } = useTienda()
  return (
    <div className="cr-aparecer grid min-h-[44px] w-full grid-cols-[44px_minmax(0,1fr)_44px] items-stretch overflow-hidden rounded-[4px] border-[1.5px] border-[var(--accent)] bg-[var(--surface-strong)]">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          cambiarCantidad(producto.id, cantidad - 1)
        }}
        aria-label={cantidad <= 1 ? `Quitar ${producto.nombre} del carrito` : `Restar uno de ${producto.nombre}`}
        className="inline-flex cursor-pointer items-center justify-center text-[var(--accent)] transition-colors duration-150 hover:bg-[var(--surface)]"
      >
        {cantidad <= 1 ? <IconoBasura className="h-4 w-4" /> : <IconoMenos className="h-4 w-4" />}
      </button>
      <label className="flex min-w-0 items-center justify-center gap-1">
        <span className="sr-only">Cantidad de {producto.nombre} en el carrito</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={99}
          value={cantidad}
          onChange={(e) => cambiarCantidad(producto.id, e.target.value)}
          className="num w-full min-w-0 bg-transparent text-center font-display text-base font-bold text-[var(--text)] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
      </label>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          cambiarCantidad(producto.id, cantidad + 1)
        }}
        disabled={cantidad >= 99}
        aria-label={`Sumar uno de ${producto.nombre}`}
        className="inline-flex cursor-pointer items-center justify-center text-[var(--accent)] transition-colors duration-150 hover:bg-[var(--surface)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <IconoMas className="h-4 w-4" />
      </button>
    </div>
  )
}

function ProductoCard({ producto, className = '', vista = 'grilla' }) {
  const { agregar, carrito } = useTienda()
  const comprable = sePuedeComprar(producto)
  const enCarrito = carrito.find((i) => i.id === producto.id)
  const claves = etiquetasClave(producto.specs || { tecnologias: [] })
  const lista = vista === 'lista'

  /* Agregar desde la tarjeta: el primer producto abre el cajon (se ve el
     carrito y el total); los siguientes confirman con el ticket. */
  function onAgregar(e) {
    e.preventDefault()
    agregar(producto.id, 1, { abrir: carrito.length === 0 })
  }

  const boton = comprable ? (
    enCarrito ? (
      <CantidadTarjeta producto={producto} cantidad={enCarrito.cantidad} />
    ) : (
      <button type="button" onClick={onAgregar} className="cr-btn-primary min-h-[44px] w-full px-3 text-sm" aria-label={`Agregar ${producto.nombre} al carrito`}>
        <IconoCarrito className="h-4 w-4" />
        Agregar
      </button>
    )
  ) : (
    <a
      href={enlaceWhatsapp(mensajeProducto(producto))}
      target="_blank"
      rel="noopener noreferrer"
      className="cr-btn-glass min-h-[44px] w-full px-3 text-sm"
    >
      <IconoWhatsapp className="h-4 w-4" />
      Consultar ingreso
    </a>
  )

  return (
    <article
      className={`cr-solido cr-solido-hover group relative flex h-full overflow-hidden ${lista ? 'flex-row' : 'flex-col'} ${className}`}
    >
      {producto.marca?.identidad?.color && (
        <span className="absolute inset-x-0 top-0 z-10 h-[3px]" style={{ background: producto.marca.identidad.color }} aria-hidden="true" />
      )}
      <Link
        to={`/producto/${producto.slug}`}
        className={`relative block shrink-0 ${lista ? 'w-32 sm:w-44' : 'w-full'}`}
        tabIndex={-1}
        aria-hidden="true"
      >
        <ImagenProducto producto={producto} className={`${lista ? 'h-full min-h-[128px]' : 'aspect-square'} w-full`} />
      </Link>
      {!lista && <BotonFavorito id={producto.id} className="absolute right-2.5 top-2.5" />}

      <div className={`flex min-w-0 flex-1 ${lista ? 'flex-col gap-3 p-4 sm:flex-row sm:items-center' : 'flex-col'}`}>
        <Link to={`/producto/${producto.slug}`} className={`flex min-w-0 flex-1 flex-col gap-1.5 ${lista ? '' : 'px-3.5 pt-3 sm:px-4'}`}>
          <div className="flex h-7 items-center">
            {producto.combo ? (
              <span className="cr-senal">
                <span className="cr-senal__sim font-mono text-[11px] font-bold">{producto.combo.componentes.length}</span>
                <span className="cr-senal__txt">Combo de {producto.combo.componentes.length} productos</span>
              </span>
            ) : (
              <LogoMarca marca={producto.marca} uniforme />
            )}
          </div>
          <h3 className="line-clamp-2 min-h-[2.5em] font-display text-sm font-semibold leading-tight text-black group-hover:text-cr-blue dark:text-white">
            {producto.nombre}
          </h3>
          {claves.length > 0 && (
            <ul className="flex flex-wrap gap-1" aria-label="Especificaciones clave">
              {claves.map((c) => (
                <li key={c} className="cr-sutil rounded-md px-1.5 py-0.5 text-[11px] font-medium text-black/75 dark:text-white/75">
                  {c}
                </li>
              ))}
            </ul>
          )}
          <Disponibilidad producto={producto} className="mt-1" />
          {producto.sku && lista && <p className="text-xs text-black/70 dark:text-white/70">Código {producto.sku}</p>}
        </Link>

        <div className={lista ? 'flex shrink-0 flex-col gap-2 sm:w-48 sm:items-end' : 'mt-auto px-3.5 pb-3.5 pt-2 sm:px-4 sm:pb-4'}>
          {/* Alto reservado: el precio de la lista del cliente (llega despues) no mueve la tarjeta */}
          <div className={lista ? 'sm:text-right' : 'mb-2.5 min-h-[46px]'}>
            <InvitacionStock producto={producto} className="mb-1 sm:ml-auto" />
            <Precio producto={producto} />
          </div>
          <div className={lista ? 'flex w-full items-center gap-2' : ''}>
            {boton}
            {lista && <BotonFavorito id={producto.id} className="shrink-0 border border-black/10 dark:border-white/15" />}
          </div>
        </div>
      </div>
    </article>
  )
}

/** Esqueleto con la misma estructura y medidas que la tarjeta (sin saltos al cargar). */
export function ProductoCardEsqueleto() {
  return (
    <div className="cr-solido flex h-full flex-col overflow-hidden" aria-hidden="true">
      <div className="cr-esq aspect-square w-full !rounded-none" />
      <div className="flex flex-1 flex-col gap-1.5 px-3.5 pt-3 sm:px-4">
        <div className="cr-esq h-7 w-20" />
        <div className="cr-esq h-4 w-full" />
        <div className="cr-esq h-4 w-3/4" />
        <div className="cr-esq mt-1 h-6 w-28" />
      </div>
      <div className="px-3.5 pb-3.5 pt-2 sm:px-4 sm:pb-4">
        <div className="mb-2.5 flex min-h-[46px] items-end">
          <div className="cr-esq h-6 w-24" />
        </div>
        <div className="cr-esq h-[46px] w-full" />
      </div>
    </div>
  )
}

export default memo(ProductoCard)
