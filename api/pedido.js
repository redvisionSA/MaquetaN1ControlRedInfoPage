/**
 * api/pedido.js
 * -----------------------------------------------------------------------
 * Recibe el pedido del carrito (src/paginas/Carrito.jsx) y lo envia a ventas
 * por correo (Resend). Fase 1: no hay cobro en linea; un asesor confirma
 * stock, precio y envio.
 *
 * REGLA: el navegador nunca manda precios. Solo ids y cantidades. Los
 * precios se leen aca, del mismo endpoint del ERP que alimenta la tienda.
 * Si el catalogo no responde, el pedido igual se registra con "precio a
 * confirmar": no se pierde una venta por una caida momentanea.
 *
 * Corre en Cloudflare Pages (functions/api/pedido.js la adapta). Las
 * variables se leen en cada pedido: llegan en `req.env`.
 *
 * Limite entre empresas: lee solo el catalogo y las cuentas de Control Red
 * (`/storefront/controlred/catalog`, `/shop/controlred`), nunca los de REDVISION.
 *
 * Popularidad: despues de enviar el correo a ventas registra el gesto
 * `pedido` (api/_popularidad.js) con los ids que figuran en el catalogo. El
 * navegador ya no puede declararlo.
 *
 * Cliente con sesion en la tienda (Mayorista, Distribuidor): el navegador
 * manda su accessToken en `Authorization` y aca se leen del ERP sus datos
 * (GET me) y los precios de su lista (GET me/prices), con ese token. Asi el
 * pedido lleva el mismo precio que vio la persona sin que el navegador mande
 * precios. Si el ERP no confirma la sesion, se usan los publicos y el correo
 * lo avisa. Con sesion manda siempre la lista del cliente, tambien Gremio: el
 * catalogo publico ya no es siempre Gremio (Hikvision sale a su precio online).
 *
 * Moneda (02/12, decision de la empresa): todo, salvo MercadoLibre, se vende
 * en dolares + IVA al cambio del dia, tambien la web. El pedido se cotiza con
 * `priceUsd` (con IVA) y `netPriceUsd` (sin IVA, «U$D X + IVA») del ERP y el
 * correo dice el cambio de referencia (`usdSell`). Si el ERP no manda ningun
 * precio en dolares (version vieja o sin cotizacion), sigue en pesos con IVA
 * (`price`), como antes. Nunca mezcla monedas: en un pedido en dolares, lo
 * que no tiene precio en dolares queda a confirmar.
 *
 * Variables de entorno:
 *   RESEND_API_KEY           obligatoria (la misma del formulario de contacto)
 *   RESEND_FROM              opcional; con dominio verificado tambien se envia
 *                            copia al cliente
 *   PEDIDOS_EMAIL_DESTINO    opcional; si falta, CONTACTO_EMAIL_DESTINO o ventasgremio@controlred.com.ar
 *   CATALOGO_URL             endpoint del ERP (si falta, VITE_CATALOGO_URL y despues el de produccion)
 *   CUENTAS_URL              base de las cuentas de la tienda en el ERP (si falta, VITE_CUENTAS_URL y
 *                            despues el de produccion)
 *   DB, POPULARIDAD_SAL      opcionales (D1 de popularidad; sin DB no se cuenta nada)
 *   PEDIDOS_PRUEBA_EMAIL_DESTINO  opcional; unica casilla que recibe los pedidos de prueba
 *
 * Pedido de prueba (18/12, contrato de cuentas del ERP): si el cuerpo trae
 * `prueba: true` o la cuenta leida del ERP (GET me) trae `test: true`, el
 * pedido NO llega a Ventas ni al cliente. Si existe
 * PEDIDOS_PRUEBA_EMAIL_DESTINO va solo ahi, con asunto «[PRUEBA] …»; si no,
 * no se manda nada. Responde `{ ok, prueba: true, numero: 'PRUEBA-…', moneda,
 * total }` aunque falte RESEND_API_KEY. No cuenta para la popularidad. El
 * navegador puede pedir `prueba: true` sin sesion: solo le quita destinatarios
 * a su propio pedido, nunca le agrega. Sigue el tope de pedidos por red.
 */

import { registrar } from './_popularidad.js'
import { claveDeCorreo, claveDeRed, consumir, LIMITES } from './_limites.js'

function configuracion(req) {
  const env = req?.env || globalThis.process?.env || {}
  return {
    apiKey: env.RESEND_API_KEY,
    destinatario: env.PEDIDOS_EMAIL_DESTINO || env.CONTACTO_EMAIL_DESTINO || 'ventasgremio@controlred.com.ar',
    remitente: env.RESEND_FROM || 'Control Red Web <onboarding@resend.dev>',
    destinoPrueba: texto(env.PEDIDOS_PRUEBA_EMAIL_DESTINO, 160) || null,
    dominioVerificado: Boolean(env.RESEND_FROM),
    // El mismo endpoint publico que usa la tienda (src/tienda/catalogo.js): sin variable, el de produccion.
    catalogoUrl: env.CATALOGO_URL || env.VITE_CATALOGO_URL || 'https://api-erp.redvision.com.ar/storefront/controlred/catalog',
    // La misma base que usa la tienda (src/cuenta/api.js)
    cuentasUrl: (env.CUENTAS_URL || env.VITE_CUENTAS_URL || 'https://api-erp.redvision.com.ar/shop/controlred').replace(/\/+$/, ''),
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_ITEMS = 60
const MAX_CANTIDAD = 99

const PERFILES = { consumidor: 'Consumidor final', instalador: 'Instalador / integrador', empresa: 'Empresa' }
const PAGOS = { transferencia: 'Transferencia bancaria', efectivo: 'Efectivo en el local', mercadopago: 'Mercado Pago (link de pago)' }

function escaparHtml(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function texto(valor, max = 300) {
  return String(valor ?? '').trim().slice(0, max)
}

/* Precio del ERP (string decimal) a centavos enteros: sin errores de coma flotante */
function aCentavos(precio) {
  if (precio === null || precio === undefined) return null
  const m = String(precio).trim().match(/^(\d+)(?:\.(\d{1,4}))?$/)
  if (!m) return null
  const decimales = (m[2] || '').padEnd(2, '0')
  const centavos = Number(m[1]) * 100 + Number(decimales.slice(0, 2)) + (Number(decimales[2] || 0) >= 5 ? 1 : 0)
  return centavos > 0 ? centavos : null
}

/* «U$D 1.234,56» (dolares) o «$ 1.234,56» (pesos) */
function formatoCentavos(c, moneda = 'ARS') {
  if (moneda === 'USD') return `U$D ${new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(c / 100)}`
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(c / 100)
}

/* 'USD' si el ERP manda precios en dolares (alguno con valor) en el catalogo o en la lista del cliente */
function monedaDe(...fuentes) {
  return fuentes.some((filas) => [...(filas?.values() || [])].some((x) => aCentavos(x?.priceUsd) !== null)) ? 'USD' : 'ARS'
}

/* Unitario en centavos: con IVA (lo que se cobra) y, en dolares, el sin IVA
   (lo que muestra la tienda; null si falta o no cierra). En pesos, como antes. */
function preciosDe(x, moneda) {
  if (!x) return { unitario: null, unitarioSinIva: null }
  if (moneda !== 'USD') return { unitario: aCentavos(x.price), unitarioSinIva: null }
  const unitario = aCentavos(x.priceUsd)
  const neto = aCentavos(x.netPriceUsd)
  return { unitario, unitarioSinIva: unitario !== null && neto !== null && neto <= unitario ? neto : null }
}

function numeroPedido(prueba = false) {
  const ahora = new Date()
  const ar = new Date(ahora.toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires' }))
  const fecha = `${String(ar.getFullYear()).slice(2)}${String(ar.getMonth() + 1).padStart(2, '0')}${String(ar.getDate()).padStart(2, '0')}`
  const azar = (globalThis.crypto?.randomUUID?.() || Math.random().toString(16).slice(2)).replace(/-/g, '').slice(0, 5).toUpperCase()
  return `${prueba ? 'PRUEBA' : 'CR-W'}-${fecha}-${azar}`
}

async function leerCatalogo(url) {
  if (!url) return null
  try {
    const control = new AbortController()
    const corte = setTimeout(() => control.abort(), 6000)
    const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: control.signal })
    clearTimeout(corte)
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const json = await r.json()
    /* Combos de ML aprobados en el ERP (`combos`, 17/11): mismo id en el carrito,
       precio calculado por el ERP con sus componentes. */
    const productos = new Map([...(json.products || []), ...(json.combos || []).map((c) => ({ ...c, esCombo: true }))].map((p) => [String(p.id), p]))
    return { productos, cambio: json.usdSell ?? null }
  } catch (error) {
    console.error('[api/pedido] Catálogo no disponible, el pedido sigue con precio a confirmar:', error.message)
    return null
  }
}

const LISTAS = { GREMIO: 'Gremio', MAYORISTA: 'Mayorista', DISTRIBUIDOR: 'Distribuidor' }

async function leerJson(url, token) {
  const control = new AbortController()
  const corte = setTimeout(() => control.abort(), 6000)
  try {
    const r = await fetch(url, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }, signal: control.signal })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return await r.json()
  } finally {
    clearTimeout(corte)
  }
}

/**
 * Cuenta y lista de precios del cliente con sesion. null sin token;
 * { error } si el ERP no la confirma (token vencido, ERP caido).
 */
async function leerCuenta(cuentasUrl, autorizacion) {
  const token = String(autorizacion || '').match(/^Bearer\s+(\S{10,4096})$/)?.[1]
  if (!token) return null
  try {
    const [cuenta, lista] = await Promise.all([leerJson(`${cuentasUrl}/me`, token), leerJson(`${cuentasUrl}/me/prices`, token)])
    const precios = lista.priceTier ? new Map((lista.prices || []).filter((x) => x && x.id).map((x) => [String(x.id), x])) : null
    return { cuenta, tier: lista.priceTier, link: lista.link, precios }
  } catch (error) {
    console.error('[api/pedido] No se pudo confirmar la cuenta del cliente; se usan los precios públicos:', error.message)
    return { error: true }
  }
}

/**
 * Copia del pedido para el cliente, o null si no corresponde mandarla.
 *
 * El correo lo escribe quien completa el formulario, sin verificar: mandar
 * ahi el pedido completo (nombre, comentarios y direccion son texto libre)
 * convertiria la tienda en un relevo de correos hacia terceros. Por eso:
 *   - con sesion del ERP y el mismo correo de la cuenta: copia completa;
 *   - sin eso: plantilla fija (solo el numero, nada que escriba el
 *     visitante), y solo si hay base para limitar por red y por correo.
 */
async function copiaAlCliente(env, { sesion, cliente, ip, numero, html, textoPlano }) {
  const correoCuenta = sesion && !sesion.error ? String(sesion.cuenta?.email || '').trim().toLowerCase() : ''
  const esSuCuenta = Boolean(correoCuenta) && correoCuenta === cliente.email.trim().toLowerCase()
  const asunto = `Recibimos tu pedido ${numero} — Control Red`

  if (esSuCuenta) {
    return {
      subject: asunto,
      html: `<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:640px;color:#111;"><p>Recibimos tu pedido <b>${numero}</b>. Un asesor te confirma stock, precio final y envío, y te pasa los datos de pago. No se realizó ningún cobro.</p>${html}</div>`,
      text: textoPlano,
    }
  }

  const porRed = await consumir(env, await claveDeRed(env, 'copia', ip), LIMITES.copiasPorRed)
  if (porRed !== true) return null
  const porCorreo = await consumir(env, await claveDeCorreo(env, 'copia', cliente.email), LIMITES.copiasPorCorreo)
  if (porCorreo !== true) return null

  const mensaje = `Recibimos tu pedido ${numero} en controlred.com.ar. Un asesor te confirma stock, precio final y envío, y te pasa los datos de pago. No se realizó ningún cobro. Si no hiciste este pedido, ignorá este correo.`
  return {
    subject: asunto,
    html: `<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:640px;color:#111;"><p>${escaparHtml(mensaje)}</p><p style="color:#666;font-size:13px;">Control Red · Av. Gaona 3565, Flores, CABA</p></div>`,
    text: `${mensaje}\n\nControl Red · Av. Gaona 3565, Flores, CABA`,
  }
}

async function enviarCorreo(apiKey, cuerpo) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  })
  if (!r.ok) {
    const detalle = await r.text().catch(() => '')
    throw new Error(`Resend ${r.status}: ${detalle.slice(0, 300)}`)
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ ok: false, error: 'Método no permitido.' })
  }

  let cuerpo
  try {
    cuerpo = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  } catch {
    return res.status(400).json({ ok: false, error: 'Solicitud inválida.' })
  }

  /* Honeypot: responde ok sin enviar nada */
  if (cuerpo._hp) return res.status(200).json({ ok: true, numero: numeroPedido(), total: null })

  const c = cuerpo.cliente || {}
  const cliente = {
    nombre: texto(c.nombre, 120),
    telefono: texto(c.telefono, 40),
    email: texto(c.email, 160),
    perfil: PERFILES[c.perfil] || PERFILES.consumidor,
    cuit: texto(c.cuit, 20),
    pago: PAGOS[c.pago] || PAGOS.transferencia,
    entrega: c.entrega === 'envio' ? 'envio' : 'retiro',
    direccion: texto(c.direccion, 160),
    localidad: texto(c.localidad, 80),
    provincia: texto(c.provincia, 60),
    cp: texto(c.cp, 12),
    comentarios: texto(c.comentarios, 1500),
  }

  const faltantes = []
  if (!cliente.nombre) faltantes.push('nombre')
  if (!cliente.telefono) faltantes.push('teléfono')
  if (!EMAIL_RE.test(cliente.email)) faltantes.push('correo')
  if (cliente.entrega === 'envio' && (!cliente.direccion || !cliente.localidad || !cliente.provincia || !cliente.cp)) {
    faltantes.push('dirección de envío')
  }
  if (faltantes.length) {
    return res.status(400).json({ ok: false, error: `Datos inválidos o faltantes: ${faltantes.join(', ')}.` })
  }

  const items = Array.isArray(cuerpo.items) ? cuerpo.items : []
  const limpios = items
    .slice(0, MAX_ITEMS)
    .map((i) => ({ id: texto(i?.id, 80), cantidad: Math.floor(Number(i?.cantidad)) }))
    .filter((i) => i.id && Number.isInteger(i.cantidad) && i.cantidad >= 1 && i.cantidad <= MAX_CANTIDAD)
  if (!limpios.length) {
    return res.status(400).json({ ok: false, error: 'El carrito está vacío.' })
  }

  const { apiKey, destinatario, destinoPrueba, remitente, dominioVerificado, catalogoUrl, cuentasUrl } = configuracion(req)
  /* Sin la key no hay a quien mandarle un pedido real; uno de prueba de una
     cuenta con sesion se decide despues de leer la cuenta */
  const tokenEnviado = /^Bearer\s+\S/.test(String(req.headers?.authorization || ''))
  if (!apiKey && cuerpo.prueba !== true && !tokenEnviado) {
    console.error('[api/pedido] Falta la variable RESEND_API_KEY.')
    return res.status(500).json({
      ok: false,
      error: 'El envío de pedidos no está configurado todavía. Envialo por WhatsApp con el botón de abajo.',
    })
  }

  /* Tope de pedidos por red y por dia: el endpoint no pide sesion y cada
     pedido es un correo a ventas. Si la base falla, el pedido sigue (no se
     pierde una venta por la estadistica). */
  const ip = req.headers?.['cf-connecting-ip']
  const permitido = await consumir(req.env, await claveDeRed(req.env, 'pedido', ip), LIMITES.pedidosPorRed).catch((error) => {
    console.error('[api/pedido] Límite no verificado:', error.message)
    return null
  })
  if (permitido === false) {
    return res.status(429).json({
      ok: false,
      error: 'Recibimos muchos pedidos desde tu conexión hoy. Envialo por WhatsApp con el botón de abajo.',
    })
  }

  const [catalogo, sesion] = await Promise.all([leerCatalogo(catalogoUrl), leerCuenta(cuentasUrl, req.headers?.authorization)])
  /* Cuenta de prueba: la marca el ERP (`test`) o la pide el carrito */
  const prueba = cuerpo.prueba === true || (Boolean(sesion) && !sesion.error && sesion.cuenta?.test === true)
  if (!apiKey && !prueba) {
    console.error('[api/pedido] Falta la variable RESEND_API_KEY.')
    return res.status(500).json({
      ok: false,
      error: 'El envío de pedidos no está configurado todavía. Envialo por WhatsApp con el botón de abajo.',
    })
  }
  /* Lista del cliente: su precio o, si no lo tiene en su lista, a confirmar (como lo vio) */
  const precios = sesion?.precios || null
  const moneda = monedaDe(catalogo?.productos, precios)
  const lineas = limpios.map((i) => {
    const p = catalogo?.productos.get(i.id)
    const { unitario, unitarioSinIva } = preciosDe(precios ? precios.get(i.id) : p, moneda)
    return {
      cantidad: i.cantidad,
      nombre: p?.name || `Producto ${i.id}`,
      sku: p?.sku || '',
      /* Lo que trae el combo, para que ventas arme el pedido sin abrir la tienda */
      componentes: p?.esCombo && Array.isArray(p.components)
        ? p.components.map((x) => `${Number(x.qty) || 1} × ${texto(x.sku || x.name, 80)}`).join(' + ')
        : '',
      publicado: catalogo ? Boolean(p) : null,
      unitario,
      unitarioSinIva,
      subtotal: unitario !== null ? unitario * i.cantidad : null,
      subtotalSinIva: unitarioSinIva !== null ? unitarioSinIva * i.cantidad : null,
    }
  })
  const todosConPrecio = lineas.every((l) => l.subtotal !== null)
  const totalCentavos = lineas.reduce((s, l) => s + (l.subtotal || 0), 0)
  /* En dolares: total sin IVA solo si cada linea con precio lo trae (como el carrito) */
  const conPrecio = lineas.filter((l) => l.subtotal !== null)
  const totalSinIvaCentavos =
    moneda === 'USD' && conPrecio.length && conPrecio.every((l) => l.subtotalSinIva !== null)
      ? conPrecio.reduce((s, l) => s + l.subtotalSinIva, 0)
      : null
  const cambioCentavos = moneda === 'USD' ? aCentavos(catalogo?.cambio) : null
  const parcial = todosConPrecio ? '' : ' parcial'
  /* Lineas de total, iguales en el HTML y en el texto plano. El correo sigue
     con IVA (lo que se paga); en dolares suma el sin IVA y el cambio del dia.
     En pesos, el mismo texto de siempre. */
  const totales = [
    `Total${parcial} con IVA: ${formatoCentavos(totalCentavos, moneda)}`,
    totalSinIvaCentavos !== null ? `Total${parcial} sin IVA: ${formatoCentavos(totalSinIvaCentavos, 'USD')} + IVA` : null,
    cambioCentavos !== null ? `Al cambio del día: U$D 1 = ${formatoCentavos(cambioCentavos)}` : null,
  ].filter(Boolean)

  const numero = numeroPedido(prueba)
  const asunto = `${prueba ? '[PRUEBA] ' : ''}Pedido web ${numero} — ${cliente.nombre}`
  const entregaTexto =
    cliente.entrega === 'envio'
      ? `Envío a ${cliente.direccion}, ${cliente.localidad}, ${cliente.provincia} (CP ${cliente.cp})`
      : 'Retiro en el local'

  const filasProductos = lineas
    .map(
      (l) => `<tr>
        <td style="padding:8px;border-bottom:1px solid #eee;font-size:14px;">${l.cantidad}</td>
        <td style="padding:8px;border-bottom:1px solid #eee;font-size:14px;">${escaparHtml(l.nombre)}${l.sku ? `<br><span style="color:#888;font-size:12px;">${escaparHtml(l.sku)}</span>` : ''}${l.componentes ? `<br><span style="color:#888;font-size:12px;">Combo: ${escaparHtml(l.componentes)}</span>` : ''}${l.publicado === false ? '<br><b style="color:#E2231A;font-size:12px;">No figura en el catálogo actual</b>' : ''}</td>
        <td style="padding:8px;border-bottom:1px solid #eee;font-size:14px;text-align:right;white-space:nowrap;">${l.unitario !== null ? formatoCentavos(l.unitario, moneda) : 'A confirmar'}</td>
        <td style="padding:8px;border-bottom:1px solid #eee;font-size:14px;text-align:right;white-space:nowrap;">${l.subtotal !== null ? formatoCentavos(l.subtotal, moneda) : 'A confirmar'}</td>
      </tr>`
    )
    .join('')

  const cuentaTienda = sesion?.error
    ? 'Tenía sesión, pero el ERP no la confirmó: precios públicos de la web. Verificar la lista del cliente.'
    : sesion
      ? [
          sesion.cuenta.name,
          sesion.cuenta.loginName ? `usuario de la tienda ${sesion.cuenta.loginName}` : null,
          sesion.cuenta.username ? `documento ${sesion.cuenta.username}` : 'sin cliente vinculado',
          sesion.cuenta.test === true ? 'CUENTA DE PRUEBA' : null,
          sesion.cuenta.email,
          `lista ${LISTAS[sesion.tier] || sesion.tier}`,
          sesion.link === 'PENDING' ? 'vinculación pendiente de aprobar' : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : null

  const datos = [
    ...(cuentaTienda ? [['Cuenta de la tienda', cuentaTienda]] : []),
    ['Nombre', cliente.nombre],
    ['Teléfono / WhatsApp', cliente.telefono],
    ['Correo', cliente.email],
    ['Compra como', cliente.perfil],
    ['CUIT', cliente.cuit || '—'],
    ['Medio de pago preferido', cliente.pago],
    ['Entrega', entregaTexto],
    ['Comentarios', cliente.comentarios || '—'],
  ]

  const html = `
  <div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:640px;color:#111;">
    <h2 style="margin:0 0 4px;">${escaparHtml(asunto)}</h2>
    ${prueba ? '<p style="margin:0 0 12px;padding:8px 10px;background:#FFF4D6;border:1px solid #B26B00;color:#5C3700;font-size:14px;"><b>PEDIDO DE PRUEBA</b>: no es un pedido real; no llegó a Ventas ni al cliente.</p>' : ''}
    <p style="margin:0 0 16px;color:#666;font-size:13px;">Pedido sin cobro: confirmar stock, precio y envío con el cliente.${moneda === 'USD' ? ' <b>Precios en dólares con IVA, al cambio del día.</b>' : ''}${precios ? ` <b>Precios de la lista ${escaparHtml(LISTAS[sesion.tier] || sesion.tier)} del cliente.</b>` : ''}${catalogo ? '' : ' <b style="color:#E2231A;">El catálogo no respondió: todos los precios quedan a confirmar.</b>'}</p>
    <table style="width:100%;border-collapse:collapse;margin-bottom:12px;">
      <thead><tr style="text-align:left;color:#666;font-size:12px;text-transform:uppercase;">
        <th style="padding:8px;">Cant.</th><th style="padding:8px;">Producto</th><th style="padding:8px;text-align:right;">Unitario</th><th style="padding:8px;text-align:right;">Subtotal</th>
      </tr></thead>
      <tbody>${filasProductos}</tbody>
    </table>
    <div style="text-align:right;margin:0 0 20px;">${totales
      .map((t, k) => (k === 0 ? `<p style="font-size:16px;margin:0 0 4px;"><b>${escaparHtml(t)}</b></p>` : `<p style="font-size:13px;color:#555;margin:0 0 2px;">${escaparHtml(t)}</p>`))
      .join('')}</div>
    <table style="width:100%;border-collapse:collapse;">
      ${datos
        .map(
          ([k, v]) => `<tr><td style="padding:6px 8px;border-bottom:1px solid #eee;color:#666;font-size:12px;text-transform:uppercase;white-space:nowrap;vertical-align:top;">${escaparHtml(k)}</td><td style="padding:6px 8px;border-bottom:1px solid #eee;font-size:14px;white-space:pre-wrap;">${escaparHtml(v)}</td></tr>`
        )
        .join('')}
    </table>
    <p style="margin-top:20px;font-size:12px;color:#999;">Enviado desde la tienda de controlred.com.ar</p>
  </div>`.trim()

  const textoPlano = [
    asunto,
    '',
    ...lineas.map(
      (l) => `${l.cantidad} x ${l.nombre}${l.sku ? ` [${l.sku}]` : ''}${l.componentes ? ` (combo: ${l.componentes})` : ''} — ${l.subtotal !== null ? formatoCentavos(l.subtotal, moneda) : 'a confirmar'}`
    ),
    ...totales,
    '',
    ...datos.map(([k, v]) => `${k}: ${v}`),
  ].join('\n')

  /* `total`: con IVA (lo que se paga) en `moneda`; `totalSinIva`: solo en dolares */
  const respuesta = {
    ok: true,
    numero,
    moneda,
    total: todosConPrecio ? totalCentavos / 100 : null,
    totalSinIva: todosConPrecio && totalSinIvaCentavos !== null ? totalSinIvaCentavos / 100 : null,
  }

  /* Prueba: nunca a Ventas ni al cliente; solo a la casilla de pruebas si existe.
     Si ese correo falla, el pedido de prueba igual responde ok (no hay venta que perder). */
  if (prueba) {
    if (apiKey && destinoPrueba) {
      await enviarCorreo(apiKey, { from: remitente, to: [destinoPrueba], subject: asunto, html, text: textoPlano }).catch((error) =>
        console.error('[api/pedido] Pedido de prueba no enviado a la casilla de pruebas:', error.message)
      )
    }
    return res.status(200).json({ ...respuesta, prueba: true })
  }

  try {
    await enviarCorreo(apiKey, {
      from: remitente,
      to: [destinatario],
      reply_to: cliente.email,
      subject: asunto,
      html,
      text: textoPlano,
    })
  } catch (error) {
    console.error('[api/pedido] No se pudo enviar el pedido a ventas:', error.message)
    return res.status(502).json({ ok: false, error: 'No se pudo registrar el pedido. Envialo por WhatsApp con el botón de abajo.' })
  }

  /* Copia al cliente: solo con dominio propio verificado en Resend. Si falla,
     el pedido ya llego a ventas: no se informa error al cliente. Se espera
     la respuesta porque la funcion se congela al responder. */
  if (dominioVerificado) {
    const copia = await copiaAlCliente(req.env, { sesion, cliente, ip, numero, html, textoPlano }).catch((error) => {
      console.error('[api/pedido] Límite de la copia no verificado:', error.message)
      return null
    })
    if (copia) {
      await enviarCorreo(apiKey, { from: remitente, to: [cliente.email], ...copia }).catch((error) =>
        console.error('[api/pedido] Copia al cliente no enviada:', error.message)
      )
    }
  }

  /* Popularidad: solo productos que el catalogo confirmo (nunca ids inventados).
     Un fallo de la estadistica no afecta al pedido, que ya llego a ventas. */
  const confirmados = limpios.filter((i, k) => lineas[k].publicado === true).map((i) => i.id)
  if (confirmados.length) {
    await registrar(req.env, { tipo: 'pedido', ids: confirmados, ip }).catch((error) =>
      console.error('[api/pedido] Popularidad no registrada:', error.message)
    )
  }

  return res.status(200).json(respuesta)
}
