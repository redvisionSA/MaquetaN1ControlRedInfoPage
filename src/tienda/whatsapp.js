import EMPRESA from '../datos/empresa.js'
import { formatoPrecio } from './formato.js'

const NUMERO = EMPRESA.telefono.tel.replace(/\D/g, '')

export function enlaceWhatsapp(texto) {
  return `https://wa.me/${NUMERO}?text=${encodeURIComponent(texto)}`
}

export function mensajeProducto(producto) {
  const url = typeof window !== 'undefined' ? `${window.location.origin}/producto/${producto.slug}` : ''
  return `Hola Control Red, quería consultar por: ${producto.nombre}${producto.sku ? ` (código ${producto.sku})` : ''}. ${url}`.trim()
}

/* Con el SKU Ventas identifica el producto: va primero y rotulado. Un combo no
   tiene SKU propio: van los de lo que trae. */
function codigoDe(producto) {
  if (producto.sku) return `SKU ${producto.sku}`
  const partes = (producto.combo?.componentes || []).map((c) => `${c.cantidad} x SKU ${c.sku || c.nombre}`)
  return partes.length ? `COMBO (${partes.join(' + ')})` : 'SIN SKU'
}

/** Pedido como texto: es lo que llega a Ventas por WhatsApp. */
export function mensajePedido({ numero, lineas, cliente, lista }) {
  const conProducto = lineas.filter((l) => l.producto)
  const filas = conProducto.map((l) => {
    const p = l.producto
    /* Como en la tienda: sin IVA «+ IVA»; si el ERP no mandó el sin IVA, el final con IVA */
    const sinIva = l.subtotalSinIva != null
    const iva = sinIva ? '+ IVA' : 'IVA incluido'
    const precio =
      l.subtotal === null
        ? 'Precio a confirmar'
        : `Unitario ${formatoPrecio(sinIva ? p.precioSinIva : p.precio, p.moneda)} ${iva} · Subtotal ${formatoPrecio(sinIva ? l.subtotalSinIva : l.subtotal, p.moneda)} ${iva}`
    return `• ${l.cantidad} x ${codigoDe(p)} — ${p.nombre}\n   ${precio}`
  })
  /* Total con IVA (lo que se paga), solo si todas las líneas tienen precio */
  const total =
    conProducto.length && conProducto.every((l) => l.subtotal !== null)
      ? conProducto.reduce((s, l) => s + Math.round(l.subtotal * 100), 0) / 100
      : null
  return [
    `Hola Control Red, quiero confirmar el pedido${numero ? ` ${numero}` : ''} hecho en ${EMPRESA.dominio}:`,
    ...filas,
    total !== null ? `Total con IVA: ${formatoPrecio(total, conProducto[0].producto.moneda)}` : null,
    lista ? `Precios de mi lista ${lista} (cuenta de la tienda).` : null,
    cliente?.nombre ? `Nombre: ${cliente.nombre}` : null,
    cliente?.entrega ? `Entrega: ${cliente.entrega}` : null,
  ]
    .filter(Boolean)
    .join('\n')
}

/* Mensajes armados para cada consulta: reemplazan al formulario de contacto */
export const CONSULTAS = {
  asesor: 'Hola Control Red, quería hacer una consulta.',
  mayorista: 'Hola Control Red, soy instalador / empresa y quiero abrir una cuenta mayorista.',
  capacitacion: 'Hola Control Red, quiero que me avisen de la próxima capacitación técnica.',
}

export const enlaceConsulta = (tipo) => enlaceWhatsapp(CONSULTAS[tipo] || CONSULTAS.asesor)
