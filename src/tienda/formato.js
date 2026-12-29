const ARS_ENTERO = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

const ARS_CENTAVOS = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/* Dolares como en la planilla de precios: «U$D 1.234,56» */
const USD = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * Precio para mostrar. El calculo real lo hace siempre el servidor.
 * `moneda`: la del catalogo (`datos.moneda`, `producto.moneda`): 'USD' desde
 * el 02/12 («U$D 1.234,56») o 'ARS' con un ERP viejo («$ 1.234»).
 */
export function formatoPrecio(valor, moneda = 'ARS') {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return null
  if (moneda === 'USD') return `U$D ${USD.format(valor)}`
  return Number.isInteger(valor) ? ARS_ENTERO.format(valor) : ARS_CENTAVOS.format(valor)
}

/**
 * Precio que la tienda muestra, filtra y ordena: el sin IVA que calcula el ERP
 * (`netPrice` -> `precioSinIva`), con «+ IVA» al lado. Si el ERP no lo manda
 * (version vieja o cache), el final con IVA, con «IVA incluido». El navegador
 * nunca divide por 1,21 ni aplica alicuotas (varian: 10,5 % y 21 %).
 */
export function precioVisible(p) {
  if (!p || p.precio === null || p.precio === undefined) return null
  return p.precioSinIva ?? p.precio
}

/** Texto plano para buscar: sin mayusculas ni tildes. */
export function normalizarTexto(texto = '') {
  return String(texto)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

export function slugify(texto = '') {
  return normalizarTexto(texto)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const MARCAS_CON_CODIGO = /^(dahua|hikvision)$/i

/** Nombre de la ficha con el codigo de modelo del fabricante al final (titulos para buscadores). */
export function nombreConCodigo(nombre, sku, marca) {
  if (!sku || !MARCAS_CON_CODIGO.test(marca || '') || slugify(nombre).includes(slugify(sku))) return nombre
  return `${nombre} ${sku}`
}
