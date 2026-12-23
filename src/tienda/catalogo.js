import { lineaDe } from './lineas.jsx'
import { normalizarTexto, slugify } from './formato.js'
import { extraerSpecs } from './specs.js'
import { indexar } from './motor.js'
import { esGenerica, identidadDe } from './marcas.js'
import { arbolCategorias, indiceCategorias, rutaDeCategoria } from './categorias.js'

/**
 * catalogo.js
 * -----------------------------------------------------------------------
 * Unica puerta de entrada de datos de producto. La fuente es el ERP de la
 * empresa, en modo solo lectura (contrato en docs/CATALOGO_API.md):
 *
 *   VITE_CATALOGO_URL   endpoint publico del ERP con el catalogo de Control Red
 *
 * Limite entre empresas: la tienda de Control Red lee SOLO el catalogo de CR
 * (`/storefront/controlred/catalog`, la ruta elige la empresa). Nunca el de
 * REDVISION (`/storefront/catalog`), ni sus precios ni su stock.
 *
 * Moneda (02/12, decision de la empresa): todo, salvo MercadoLibre, se vende
 * en dolares + IVA al cambio del dia, tambien la web. Productos, combos y la
 * lista con sesion traen `priceUsd` (con IVA, lo que se cobra) y
 * `netPriceUsd` (sin IVA, lo que se muestra: «U$D 1.234,56 + IVA»); la raiz,
 * `usdSell` (dolar del dia, de referencia). Si el ERP no manda ningun precio
 * en dolares (version vieja o sin cotizacion), la tienda sigue en pesos
 * (`price`/`netPrice`) como antes. Nunca mezcla monedas: en un catalogo en
 * dolares, lo que no tiene precio en dolares queda en «Consultar precio».
 *
 * Sin esa variable:
 *   - en desarrollo se usa un catalogo de demostracion (src/tienda/demo.js),
 *     marcado como tal en pantalla. Nunca entra al build de produccion.
 *   - en produccion la tienda queda vacia y lo dice: no se inventan productos,
 *     precios ni stock.
 */

/* Endpoint publico del ERP (no es un secreto: lo lee cualquier navegador). En
   produccion es el valor por defecto, asi un build sin la variable no deja la
   tienda vacia; en desarrollo, sin variable, se usa la demostracion. */
export const CATALOGO_PRODUCCION = 'https://api-erp.redvision.com.ar/storefront/controlred/catalog'

const URL_CATALOGO = import.meta.env.VITE_CATALOGO_URL || (import.meta.env.PROD ? CATALOGO_PRODUCCION : '')

export const DISPONIBILIDAD = {
  disponible: { etiqueta: 'Disponible', tono: 'ok' },
  ultimas: { etiqueta: 'Últimas unidades', tono: 'alerta' },
  a_pedido: { etiqueta: 'Consultar', tono: 'neutro' },
  sin_stock: { etiqueta: 'Sin stock', tono: 'apagado' },
}

/* Orden de disponibilidad para listar primero lo que se puede llevar hoy */
const PESO_DISPONIBILIDAD = { disponible: 0, ultimas: 1, a_pedido: 2, sin_stock: 3 }

function aNumero(valor) {
  if (valor === null || valor === undefined || valor === '') return null
  const n = Number(valor)
  return Number.isFinite(n) && n > 0 ? n : null
}

/* Precio sin IVA del ERP (`netPrice`). Solo vale junto al precio con IVA y
   nunca por encima de el: si falta o no cierra, null y se muestra el con IVA
   (respaldo honesto). La tienda no calcula IVA. */
function netoDe(neto, precio) {
  if (precio === null) return null
  const n = aNumero(neto)
  return n !== null && n <= precio ? n : null
}

/** 'USD' si alguna fila trae precio en dolares (`priceUsd`); si no, 'ARS'. */
export function monedaDe(...listas) {
  return listas.some((filas) => (filas || []).some((x) => aNumero(x?.priceUsd) !== null)) ? 'USD' : 'ARS'
}

/* `precio` (con IVA, lo que se cobra) y `precioSinIva` (el que se muestra) de
   una fila del ERP, en la moneda del catalogo. En dolares, `precioPesos` es el
   final con IVA en pesos al cambio del dia que calcula el ERP (`price`): se
   muestra en la ficha y es el que ve Google (Merchant Center pide pesos y que
   coincida con lo visible). */
function preciosDe(x, moneda) {
  if (!x) return { precio: null, precioSinIva: null, precioPesos: null }
  const precio = aNumero(moneda === 'USD' ? x.priceUsd : x.price)
  return {
    precio,
    precioSinIva: netoDe(moneda === 'USD' ? x.netPriceUsd : x.netPrice, precio),
    precioPesos: moneda === 'USD' && precio !== null ? aNumero(x.price) : null,
  }
}

export function normalizarCatalogo(crudo, { demo = false } = {}) {
  const moneda = monedaDe(crudo.products, crudo.combos)
  const categorias = new Map((crudo.categories || []).map((c) => [c.slug, c]))
  const marcas = new Map((crudo.brands || []).map((m) => [m.slug, m]))
  const indice = indiceCategorias(crudo.categories)

  /* Nombre completo de la categoria (con su padre) para ubicarla en una linea */
  const rutaCategoria = (slug) => {
    const partes = []
    let actual = categorias.get(slug)
    let guardia = 0
    while (actual && guardia++ < 6) {
      partes.unshift(actual.name)
      actual = actual.parent ? categorias.get(actual.parent) : null
    }
    return partes.join(' ')
  }

  const productos = (crudo.products || [])
    .filter((p) => p && p.id && p.name)
    .map((p) => {
      const categoria = categorias.get(p.category) || null
      const marcaErp = marcas.get(p.brand) || null
      /* Marca generica o alternativa: no se nombra, pero el producto va a la linea
         de su categoria (un cable generico es de Redes, una fuente de Energia) */
      const generico = esGenerica(marcaErp)
      const marca = generico ? null : marcaErp
      const textoCategoria = rutaCategoria(p.category)
      const disponibilidad = DISPONIBILIDAD[p.availability] ? p.availability : 'a_pedido'
      return {
        id: String(p.id),
        slug: p.slug || slugify(`${p.name}-${p.sku || p.id}`),
        sku: p.sku || '',
        nombre: p.name,
        descripcion: p.description || '',
        marca: marca ? { slug: marca.slug, nombre: marca.name, identidad: identidadDe(marca) } : null,
        categoria: categoria ? { slug: categoria.slug, nombre: indice.get(categoria.slug)?.nombre || categoria.name } : null,
        /* Slugs de la raiz a la hoja: navegar una categoria incluye sus descendientes */
        rutaCategoria: rutaDeCategoria(indice, p.category),
        linea: lineaDe(textoCategoria, p.name),
        imagen: p.imageUrl || null,
        /* `precio` = final con IVA (lo que se cobra); `precioSinIva` = el que se
           muestra; en `moneda` (la del catalogo) */
        ...preciosDe(p, moneda),
        moneda,
        disponibilidad,
        destacado: Boolean(p.featured),
        specs: extraerSpecs(p),
        busqueda: normalizarTexto(
          [p.name, p.sku, marca?.name, categoria?.name, textoCategoria, p.description].filter(Boolean).join(' ')
        ),
      }
    })

  /* Combos y kits traidos de MercadoLibre y aprobados en el ERP (`combos`, 17/11):
     se tratan como un producto mas (carrito, favoritos, busqueda, categoria) con
     la lista de lo que traen. Precio y disponibilidad los calcula el ERP con sus
     componentes; el navegador no suma nada. Sin componentes publicados, no entra. */
  const porIdProducto = new Map(productos.map((p) => [p.id, p]))
  const combos = (crudo.combos || [])
    .filter((c) => c && c.id && c.name && Array.isArray(c.components) && c.components.length)
    .map((c) => {
      const categoria = categorias.get(c.category) || null
      const textoCategoria = rutaCategoria(c.category)
      const componentes = c.components.map((x) => ({
        id: String(x.id),
        slug: x.slug,
        sku: x.sku || '',
        nombre: x.name,
        cantidad: Number(x.qty) || 1,
      }))
      const primero = porIdProducto.get(componentes[0]?.id)
      const disponibilidad = DISPONIBILIDAD[c.availability] ? c.availability : 'a_pedido'
      return {
        id: String(c.id),
        slug: c.slug || slugify(`${c.name}-${c.id}`),
        sku: '',
        nombre: c.name,
        descripcion: c.description || '',
        marca: null,
        categoria: categoria ? { slug: categoria.slug, nombre: indice.get(categoria.slug)?.nombre || categoria.name } : null,
        rutaCategoria: rutaDeCategoria(indice, c.category),
        linea: lineaDe(textoCategoria, c.name),
        imagen: c.imageUrl || primero?.imagen || null,
        imagenes: Array.isArray(c.images) ? c.images : [],
        ...preciosDe(c, moneda),
        moneda,
        disponibilidad,
        destacado: false,
        specs: extraerSpecs({ name: c.name, description: c.description || '' }),
        combo: { componentes },
        busqueda: normalizarTexto(
          ['combo kit', c.name, categoria?.name, textoCategoria, c.description, ...componentes.flatMap((x) => [x.nombre, x.sku])]
            .filter(Boolean)
            .join(' ')
        ),
      }
    })
    .filter((c) => !porIdProducto.has(c.id))

  const todos = [...productos, ...combos].sort(
      (a, b) =>
        PESO_DISPONIBILIDAD[a.disponibilidad] - PESO_DISPONIBILIDAD[b.disponibilidad] ||
        Number(b.destacado) - Number(a.destacado) ||
        a.nombre.localeCompare(b.nombre, 'es')
    )

  return {
    productos: todos,
    porId: new Map(todos.map((p) => [p.id, p])),
    porSlug: new Map(todos.map((p) => [p.slug, p])),
    marcas: [...marcas.values()].filter((m) => !esGenerica(m)).map((m) => ({ slug: m.slug, nombre: m.name, identidad: identidadDe(m) })),
    nombresMarca: new Map([...marcas.values()].filter((m) => !esGenerica(m)).map((m) => [m.slug, m.name])),
    nombresCategoria: new Map([...indice.values()].map((c) => [c.slug, c.nombre])),
    categorias: arbolCategorias(indice, todos),
    motor: indexar(todos),
    moneda,
    /* Dolar vendedor del dia, solo de referencia («hoy U$D 1 = $ X») */
    cambio: moneda === 'USD' ? aNumero(crudo.usdSell) : null,
    actualizado: crudo.updatedAt || null,
    demo,
  }
}

/* Catalogo con los productos reemplazados (precios o stock de la sesion):
   mismos mapas e indice de busqueda, apuntando a los productos nuevos. */
function conProductos(datos, productos) {
  const porId = new Map(productos.map((p) => [p.id, p]))
  return {
    ...datos,
    productos,
    porId,
    porSlug: new Map(productos.map((p) => [p.slug, p])),
    motor: { ...datos.motor, indice: datos.motor.indice.map((e) => ({ ...e, p: porId.get(e.p.id) })) },
  }
}

/**
 * Precios de la lista del cliente con sesion (Gremio, Mayorista o
 * Distribuidor), superpuestos por id al catalogo publico y en su moneda.
 * Desde el 02/12 tambien Gremio: el publico ya no es siempre Gremio
 * (Hikvision sale a su precio online). `canal` = { etiqueta, precios:
 * Map(id -> fila del ERP) } o null. Un producto sin precio en su lista queda
 * en «Consultar precio»: nunca se le muestra el precio publico como si fuera
 * el suyo (tampoco el sin IVA del publico).
 */
export function conPreciosDeCanal(datos, canal) {
  if (!canal) return datos
  return conProductos(
    datos,
    datos.productos.map((p) => ({ ...p, ...preciosDe(canal.precios.get(p.id), datos.moneda), canal: canal.etiqueta }))
  )
}

/**
 * Precios del ERP (`[{ id, price, netPrice, priceUsd, netPriceUsd }]`,
 * strings decimales; con y sin IVA, en pesos y en dolares) a Map(id -> fila).
 * La moneda la elige el catalogo al superponerlos (conPreciosDeCanal).
 */
export function mapaDePrecios(lista) {
  return new Map(
    (lista || [])
      .filter((x) => x && x.id && (aNumero(x.price) !== null || aNumero(x.priceUsd) !== null))
      .map((x) => [String(x.id), x])
  )
}

/* Hasta cuantas unidades el tramo es «ultimas» (STOREFRONT_LOW_STOCK del ERP) */
const POCAS_UNIDADES = 3

/**
 * Stock del ERP para un cliente con sesion (`GET me/stock`:
 * `{ cap, stock: [{ id, units, more }] }`, topeado en `cap`) a
 * Map(id -> { unidades, mas }). Lo que no figura no tiene nada disponible.
 */
export function stockDeSesion(respuesta) {
  const filas = Array.isArray(respuesta?.stock) ? respuesta.stock : []
  return new Map(
    filas
      .filter((x) => x && x.id && Number.isInteger(x.units) && x.units > 0)
      .map((x) => [String(x.id), { unidades: x.units, mas: Boolean(x.more) }])
  )
}

/**
 * Cantidades del cliente con sesion superpuestas por id al catalogo publico.
 * El ERP las arma con la misma regla que los tramos pero cada minuto (el
 * catalogo, cada 5), asi que el tramo se recalcula con ellas: un producto que
 * no figura ya no tiene unidades (queda «a pedido», salvo el que el catalogo
 * da sin stock). `stock` = Map(id -> { unidades, mas }) o null (sin sesion).
 */
export function conStockDeSesion(datos, stock) {
  if (!stock) return datos
  return conProductos(
    datos,
    datos.productos.map((p) => {
      const s = stock.get(p.id) || null
      const disponibilidad = s
        ? s.mas || s.unidades > POCAS_UNIDADES
          ? 'disponible'
          : 'ultimas'
        : p.disponibilidad === 'sin_stock'
          ? 'sin_stock'
          : 'a_pedido'
      return { ...p, stock: s, disponibilidad }
    })
  )
}

/**
 * Sin sesion no se muestra nada de stock (23/12): el estado pasa a «oculta» en
 * un solo lugar y con el toda la tienda (rotulo, cinta, avisos, filtro, orden).
 * `tramo` guarda el del ERP solo para elegir que se sugiere; no se dibuja.
 */
export function ocultarStock(datos) {
  return conProductos(
    datos,
    datos.productos.map((p) => ({ ...p, tramo: p.disponibilidad, disponibilidad: 'oculta' }))
  )
}

/** Tramo del ERP, este o no a la vista: para elegir sugerencias, nunca para mostrarlo. */
export const tramoDe = (p) => p.tramo || p.disponibilidad

/** Lo discontinuado sin stock no se sugiere (carruseles, similares, complementos). */
export const sePuedeSugerir = (p) => Boolean(p) && tramoDe(p) !== 'sin_stock'

export async function cargarCatalogo({ signal } = {}) {
  if (URL_CATALOGO) {
    const respuesta = await fetch(URL_CATALOGO, { signal, headers: { Accept: 'application/json' } })
    if (!respuesta.ok) throw new Error(`Catálogo: HTTP ${respuesta.status}`)
    return { estado: 'listo', datos: normalizarCatalogo(await respuesta.json()) }
  }

  if (import.meta.env.DEV) {
    const { default: demo } = await import('./demo.js')
    return { estado: 'listo', datos: normalizarCatalogo(demo, { demo: true }) }
  }

  return { estado: 'sin-fuente', datos: normalizarCatalogo({}) }
}
