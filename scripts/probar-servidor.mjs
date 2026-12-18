// npm run probar — prueba de api/pedido.js, api/_popularidad.js y functions/api/evento.js con fetch y D1 simulados.
import assert from 'node:assert/strict'
const RAIZ = new URL('../', import.meta.url).href
const { redDeIp, idsValidos, registrar, TOPE_DIARIO } = await import(RAIZ + 'api/_popularidad.js')
const { default: pedido } = await import(RAIZ + 'api/pedido.js')
const { onRequestPost: evento } = await import(RAIZ + 'functions/api/evento.js')

// --- redDeIp: IPv6 recortada a /64, IPv4 entera
assert.equal(redDeIp('2800:810:4a5:1234:aaaa:bbbb:cccc:dddd'), '2800:810:4a5:1234::/64')
assert.equal(redDeIp('2800:810:4a5:1234::1'), '2800:810:4a5:1234::/64')
assert.equal(redDeIp('2800:810::1'), '2800:810:0:0::/64')
assert.equal(redDeIp('190.2.3.4'), '190.2.3.4')
assert.deepEqual(idsValidos(['a-1', 'a-1', '../x', 'b2']), ['a-1', 'b2'])

// --- D1 simulada
function d1() {
  const filas = []
  const limites = new Map()
  return {
    filas,
    limites,
    prepare(sql) {
      return {
        bind(...v) {
          return {
            sql, v,
            async first() {
              if (sql.includes('INTO limites')) {
                const k = v[0] + '|' + v[1]
                limites.set(k, (limites.get(k) || 0) + 1)
                return { n: limites.get(k) }
              }
              return { n: filas.filter((f) => f.dia === v[0] && f.origen === v[1]).length }
            },
          }
        },
      }
    },
    async batch(sentencias) {
      for (const s of sentencias) {
        const [dia, producto, tipo, origen] = s.v
        if (!filas.some((f) => f.dia === dia && f.producto === producto && f.tipo === tipo && f.origen === origen)) filas.push({ dia, producto, tipo, origen })
      }
    },
  }
}

// --- fetch simulado: catalogo de CR y Resend
// ERP del 02/12: precios en dolares (priceUsd con IVA, netPriceUsd sin IVA) y el dolar del dia.
// `erpViejo` = true simula el ERP anterior (solo pesos): el pedido tiene que seguir en pesos.
let erpViejo = false
const LISTA_GREMIO = { priceTier: 'GREMIO', prices: [{ id: 'p1', price: '100000.00', netPrice: '82644.63', priceUsd: '70.00', netPriceUsd: '57.85' }] }
let listaSesion = LISTA_GREMIO
const sinDolares = ({ priceUsd, netPriceUsd, ...x }) => x
const CUENTA_ANA = { name: 'Ana SRL', email: 'ANA@ejemplo.com', username: '30111', loginName: 'ana-srl', test: false }
let cuentaMe = CUENTA_ANA
const correos = []
const pedidosUrl = []
globalThis.fetch = async (url, op = {}) => {
  pedidosUrl.push(String(url))
  if (String(url).includes('/storefront/controlred/catalog')) {
    const products = [
      { id: 'p1', name: 'Cámara ColorVu', sku: 'DS-1', price: '100000.00', netPrice: '82644.63', priceUsd: '70.00', netPriceUsd: '57.85' },
      { id: 'p2', name: 'NVR 8', sku: 'DS-2', price: '250000.50', netPrice: '206611.98', priceUsd: '175.00', netPriceUsd: '144.63' },
      // Sin cotizacion para este producto: en un catalogo en dolares queda a confirmar (nunca en pesos)
      { id: 'p3', name: 'Fuente 12 V', sku: 'FU-1', price: '15000.00', priceUsd: null, netPriceUsd: null },
    ]
    const combos = [
      { id: 'c1', name: 'Kit 4 cámaras + NVR', price: '640000.00', priceUsd: '455.00', netPriceUsd: '376.03', components: [{ id: 'p1', sku: 'DS-1', name: 'Cámara ColorVu', qty: 4 }, { id: 'p2', sku: 'DS-2', name: 'NVR 8', qty: 1 }] },
    ]
    return new Response(
      JSON.stringify(erpViejo ? { products: products.map(sinDolares), combos: combos.map(sinDolares) } : { usdSell: '1428.57', products, combos }),
      { status: 200 }
    )
  }
  if (String(url).endsWith('/shop/controlred/me')) return new Response(JSON.stringify(cuentaMe), { status: 200 })
  if (String(url).endsWith('/shop/controlred/me/prices')) {
    return new Response(JSON.stringify(erpViejo ? { ...listaSesion, prices: listaSesion.prices.map(sinDolares) } : listaSesion), { status: 200 })
  }
  if (String(url).includes('api.resend.com')) { correos.push(JSON.parse(op.body)); return new Response('{}', { status: 200 }) }
  throw new Error('URL inesperada ' + url)
}
function res() {
  const r = { code: 200, body: null, headers: {} }
  return { r, setHeader(k, v) { r.headers[k] = v; return this }, status(c) { r.code = c; return this }, json(b) { r.body = b; return this } }
}
const cliente = { nombre: 'Ana', telefono: '1122334455', email: 'ana@ejemplo.com' }

// 1) Sin RESEND_API_KEY: error controlado con WhatsApp, sin correo
{
  const x = res()
  await pedido({ method: 'POST', headers: {}, env: {}, body: JSON.stringify({ cliente, items: [{ id: 'p1', cantidad: 1 }] }) }, x)
  assert.equal(x.r.code, 500)
  assert.match(x.r.body.error, /Envialo por WhatsApp/)
  assert.equal(correos.length, 0)
}

// 2) Pedido valido: precio del ERP (el que manda el navegador se ignora), numero CR-W-, popularidad en servidor
{
  const DB = d1()
  const x = res()
  await pedido({
    method: 'POST',
    headers: { 'cf-connecting-ip': '2800:810:4a5:1234::9' },
    env: { RESEND_API_KEY: 'test', DB },
    body: JSON.stringify({ cliente, items: [{ id: 'p1', cantidad: 2, precio: 1 }, { id: 'inventado', cantidad: 1 }] }),
  }, x)
  assert.equal(x.r.code, 200, JSON.stringify(x.r.body))
  assert.match(x.r.body.numero, /^CR-W-\d{6}-[0-9A-F]{5}$/)
  assert.equal(x.r.body.total, null) // hay una linea sin precio (no figura en el catalogo)
  assert.equal(x.r.body.moneda, 'USD')
  const correo = correos.at(-1)
  assert.equal(correo.to[0], 'ventasgremio@controlred.com.ar')
  // En dolares con IVA (2 x 70), el sin IVA (2 x 57,85) y el cambio de referencia
  assert.match(correo.html, /U\$D 140,00/)
  assert.match(correo.text, /2 x Cámara ColorVu \[DS-1\] — U\$D 140,00\n/)
  assert.match(correo.text, /Total parcial con IVA: U\$D 140,00/)
  assert.match(correo.text, /Total parcial sin IVA: U\$D 115,70 \+ IVA/)
  assert.match(correo.text, /Al cambio del día: U\$D 1 = \$\s?1\.428,57/)
  assert.doesNotMatch(correo.text, /200\.000/, 'nunca mezcla pesos en un pedido en dolares')
  assert.match(correo.html, /No figura en el catálogo actual/)
  assert.ok(pedidosUrl.some((u) => u.includes('/storefront/controlred/catalog')))
  assert.ok(!pedidosUrl.some((u) => /\/storefront\/catalog|\/shop\/redvision/.test(u)), 'nunca lee datos de RV')
  assert.deepEqual(DB.filas.map((f) => [f.producto, f.tipo]), [['p1', 'pedido']])
}

// 2b) Combo de ML: precio del ERP (nunca el del navegador), con lo que trae a la vista de ventas
{
  const x = res()
  await pedido({ method: 'POST', headers: {}, env: { RESEND_API_KEY: 'test' }, body: JSON.stringify({ cliente, items: [{ id: 'c1', cantidad: 2, precio: 1 }] }) }, x)
  assert.equal(x.r.code, 200, JSON.stringify(x.r.body))
  assert.equal(x.r.body.moneda, 'USD')
  assert.equal(x.r.body.total, 910) // 2 x 455,00 con IVA
  assert.equal(x.r.body.totalSinIva, 752.06) // 2 x 376,03
  const correo = correos.at(-1)
  assert.match(correo.html, /Kit 4 cámaras \+ NVR/)
  assert.match(correo.html, /Combo: 4 × DS-1 \+ 1 × DS-2/)
  assert.match(correo.text, /\(combo: 4 × DS-1 \+ 1 × DS-2\)/)
}

// 2c) Pedido en dolares, centavos exactos; un producto sin precio en dolares queda a confirmar
{
  const x = res()
  await pedido({ method: 'POST', headers: {}, env: { RESEND_API_KEY: 'test' }, body: JSON.stringify({ cliente, items: [{ id: 'p1', cantidad: 3 }, { id: 'p2', cantidad: 1 }] }) }, x)
  assert.equal(x.r.body.moneda, 'USD')
  assert.equal(x.r.body.total, 385) // 3 x 70 + 175
  assert.equal(x.r.body.totalSinIva, 318.18) // 3 x 57,85 + 144,63
  assert.match(correos.at(-1).text, /Total sin IVA: U\$D 318,18 \+ IVA/)
  assert.match(correos.at(-1).text, /Total con IVA: U\$D 385,00/)
  const y = res()
  await pedido({ method: 'POST', headers: {}, env: { RESEND_API_KEY: 'test' }, body: JSON.stringify({ cliente, items: [{ id: 'p3', cantidad: 1 }] }) }, y)
  assert.equal(y.r.body.total, null)
  assert.match(correos.at(-1).text, /1 x Fuente 12 V \[FU-1\] — a confirmar/)
  assert.doesNotMatch(correos.at(-1).text, /15\.000/)
}

// 2d) ERP viejo (sin precios en dolares): sigue en pesos con IVA, el mismo correo de antes
{
  erpViejo = true
  const x = res()
  await pedido({ method: 'POST', headers: {}, env: { RESEND_API_KEY: 'test' }, body: JSON.stringify({ cliente, items: [{ id: 'p1', cantidad: 2 }] }) }, x)
  erpViejo = false
  assert.equal(x.r.code, 200, JSON.stringify(x.r.body))
  assert.equal(x.r.body.moneda, 'ARS')
  assert.equal(x.r.body.total, 200000)
  assert.equal(x.r.body.totalSinIva, null)
  assert.match(correos.at(-1).html, /\$\s?200\.000,00/)
  assert.match(correos.at(-1).text, /2 x Cámara ColorVu \[DS-1\] — \$\s?200\.000,00\n/)
  assert.match(correos.at(-1).text, /Total con IVA: \$\s?200\.000,00/)
  assert.doesNotMatch(correos.at(-1).text, /U\$D/)
}

// 2e) Con sesion, la lista del cliente en dolares (Mayorista); lo que no esta en su lista, a confirmar
{
  listaSesion = { priceTier: 'MAYORISTA', prices: [{ id: 'p1', price: '90000.00', priceUsd: '60.50', netPriceUsd: '50.00' }] }
  const x = res()
  await pedido({
    method: 'POST',
    headers: { authorization: 'Bearer token-de-prueba-123' },
    env: { RESEND_API_KEY: 'test' },
    body: JSON.stringify({ cliente, items: [{ id: 'p1', cantidad: 2 }, { id: 'p2', cantidad: 1 }] }),
  }, x)
  listaSesion = LISTA_GREMIO
  assert.equal(x.r.code, 200, JSON.stringify(x.r.body))
  assert.equal(x.r.body.moneda, 'USD')
  assert.equal(x.r.body.total, null) // p2 no esta en su lista
  assert.match(correos.at(-1).text, /2 x Cámara ColorVu \[DS-1\] — U\$D 121,00\n/)
  assert.match(correos.at(-1).text, /1 x NVR 8 \[DS-2\] — a confirmar/)
  assert.match(correos.at(-1).html, /lista Mayorista del cliente/)
}

// 2f) Con sesion Gremio tambien manda su lista (el publico de Hikvision es el precio online)
{
  listaSesion = { priceTier: 'GREMIO', prices: [{ id: 'p2', price: '200000.00', priceUsd: '145.20', netPriceUsd: '120.00' }] }
  const x = res()
  await pedido({ method: 'POST', headers: { authorization: 'Bearer token-de-prueba-123' }, env: { RESEND_API_KEY: 'test' }, body: JSON.stringify({ cliente, items: [{ id: 'p2', cantidad: 1 }] }) }, x)
  listaSesion = LISTA_GREMIO
  assert.equal(x.r.body.total, 145.2)
  assert.equal(x.r.body.totalSinIva, 120)
  assert.match(correos.at(-1).html, /lista Gremio del cliente/)
}

// 3) evento: el navegador no puede declarar "pedido"; ids fuera del catalogo no cuentan
{
  const DB = d1()
  const req = (cuerpo, ip = '190.2.3.4') => new Request('https://x/api/evento', { method: 'POST', body: JSON.stringify(cuerpo), headers: { 'CF-Connecting-IP': ip } })
  assert.equal((await evento({ request: req({ tipo: 'pedido', ids: ['p1'] }), env: { DB } })).status, 400)
  assert.equal((await evento({ request: req({ tipo: 'carrito', ids: ['p1', 'falso'] }), env: { DB } })).status, 204)
  assert.deepEqual(DB.filas.map((f) => [f.producto, f.tipo]), [['p1', 'carrito']])
  // misma red /64 con otra direccion = mismo visitante (no duplica)
  await evento({ request: req({ tipo: 'carrito', ids: ['p1'] }, '2800:810:4a5:1234::1'), env: { DB } })
  await evento({ request: req({ tipo: 'carrito', ids: ['p1'] }, '2800:810:4a5:1234:ffff::2'), env: { DB } })
  assert.equal(DB.filas.filter((f) => f.origen !== DB.filas[0].origen).length, 1)
}

// 4) tope diario por visitante
{
  const DB = d1()
  const env = { DB }
  for (let i = 0; i < 6; i++) await registrar(env, { tipo: 'busqueda', ids: Array.from({ length: 10 }, (_, k) => `x${i}-${k}`), ip: '1.1.1.1' })
  assert.equal(DB.filas.length, TOPE_DIARIO)
}
// 5) Tope de pedidos por red: el 21 del dia responde 429
{
  const DB = d1()
  const env = { RESEND_API_KEY: 'test', DB }
  let ultimo
  for (let i = 0; i < 21; i++) {
    ultimo = res()
    await pedido({ method: 'POST', headers: { 'cf-connecting-ip': '9.9.9.9' }, env, body: JSON.stringify({ cliente, items: [{ id: 'p1', cantidad: 1 }] }) }, ultimo)
  }
  assert.equal(ultimo.r.code, 429)
  assert.match(ultimo.r.body.error, /WhatsApp/)
}

// 6) Copia al cliente sin sesion: plantilla fija (nada del texto libre), con tope por correo
{
  const DB = d1()
  const env = { RESEND_API_KEY: 'test', RESEND_FROM: 'Tienda <t@controlred.com.ar>', DB }
  const malicioso = { ...cliente, email: 'victima@ejemplo.com', nombre: '<a href="https://phish">Ganaste</a>', comentarios: 'Hacé clic en https://phish' }
  const copias = () => correos.filter((c) => c.to[0] === 'victima@ejemplo.com')
  const antes = copias().length
  for (let i = 0; i < 5; i++) {
    await pedido({ method: 'POST', headers: { 'cf-connecting-ip': '200.0.0.' + i }, env, body: JSON.stringify({ cliente: malicioso, items: [{ id: 'p1', cantidad: 1 }] }) }, res())
  }
  const nuevas = copias().slice(antes)
  assert.equal(nuevas.length, 3, 'a lo sumo 3 copias por correo y por dia')
  for (const c of nuevas) {
    assert.doesNotMatch(c.html + c.text, /phish|Ganaste|Cámara/)
    assert.match(c.text, /^Recibimos tu pedido CR-W-/)
  }
}

// 7) Sin base no hay como limitar: la copia a un correo no verificado no sale
{
  const env = { RESEND_API_KEY: 'test', RESEND_FROM: 'Tienda <t@controlred.com.ar>' }
  const antes = correos.length
  const x = res()
  await pedido({ method: 'POST', headers: {}, env, body: JSON.stringify({ cliente, items: [{ id: 'p1', cantidad: 1 }] }) }, x)
  assert.equal(x.r.code, 200)
  assert.equal(correos.length - antes, 1, 'solo el correo a ventas')
}

// 8) Con sesion y el mismo correo de la cuenta: copia completa (aun sin base)
{
  const env = { RESEND_API_KEY: 'test', RESEND_FROM: 'Tienda <t@controlred.com.ar>' }
  const antes = correos.length
  await pedido({ method: 'POST', headers: { authorization: 'Bearer token-de-prueba-123' }, env, body: JSON.stringify({ cliente, items: [{ id: 'p1', cantidad: 1 }] }) }, res())
  const nuevos = correos.slice(antes)
  assert.equal(nuevos.length, 2)
  assert.equal(nuevos[1].to[0], 'ana@ejemplo.com')
  assert.match(nuevos[1].html, /Cámara ColorVu/)
}

// 9) Pedido de prueba pedido por el carrito (`prueba: true`): ni Ventas ni el cliente; sin casilla de pruebas, ningun correo
{
  const DB = d1()
  const env = { RESEND_API_KEY: 'test', RESEND_FROM: 'Tienda <t@controlred.com.ar>', DB }
  const antes = correos.length
  const x = res()
  await pedido({ method: 'POST', headers: { 'cf-connecting-ip': '7.7.7.7' }, env, body: JSON.stringify({ cliente, prueba: true, items: [{ id: 'p1', cantidad: 2 }] }) }, x)
  assert.equal(x.r.code, 200, JSON.stringify(x.r.body))
  assert.equal(x.r.body.prueba, true)
  assert.match(x.r.body.numero, /^PRUEBA-\d{6}-[0-9A-F]{5}$/)
  assert.equal(x.r.body.moneda, 'USD')
  assert.equal(x.r.body.total, 140)
  assert.equal(correos.length - antes, 0, 'sin PEDIDOS_PRUEBA_EMAIL_DESTINO no sale ningun correo')
  assert.equal(DB.filas.length, 0, 'un pedido de prueba no suma popularidad')
}

// 10) Con casilla de pruebas: un solo correo, a esa casilla, con [PRUEBA] en el asunto
{
  const env = { RESEND_API_KEY: 'test', RESEND_FROM: 'Tienda <t@controlred.com.ar>', PEDIDOS_PRUEBA_EMAIL_DESTINO: 'pruebas@controlred.com.ar' }
  const antes = correos.length
  const x = res()
  await pedido({ method: 'POST', headers: { authorization: 'Bearer token-de-prueba-123' }, env, body: JSON.stringify({ cliente, prueba: true, items: [{ id: 'p1', cantidad: 1 }] }) }, x)
  assert.equal(x.r.code, 200)
  const nuevos = correos.slice(antes)
  assert.equal(nuevos.length, 1)
  assert.deepEqual(nuevos[0].to, ['pruebas@controlred.com.ar'])
  assert.match(nuevos[0].subject, /^\[PRUEBA\] Pedido web PRUEBA-/)
  assert.match(nuevos[0].html, /PEDIDO DE PRUEBA/)
}

// 11) La cuenta del ERP es de prueba (`test: true`) aunque el navegador no lo diga: nada a Ventas
{
  cuentaMe = { ...CUENTA_ANA, test: true }
  const env = { RESEND_API_KEY: 'test', RESEND_FROM: 'Tienda <t@controlred.com.ar>' }
  const antes = correos.length
  const x = res()
  await pedido({ method: 'POST', headers: { authorization: 'Bearer token-de-prueba-123' }, env, body: JSON.stringify({ cliente, items: [{ id: 'p1', cantidad: 1 }] }) }, x)
  assert.equal(x.r.code, 200)
  assert.equal(x.r.body.prueba, true)
  assert.match(x.r.body.numero, /^PRUEBA-/)
  assert.equal(correos.length - antes, 0)
  // Sin RESEND_API_KEY el pedido de prueba igual responde ok
  const y = res()
  await pedido({ method: 'POST', headers: { authorization: 'Bearer token-de-prueba-123' }, env: {}, body: JSON.stringify({ cliente, items: [{ id: 'p1', cantidad: 1 }] }) }, y)
  assert.equal(y.r.code, 200, JSON.stringify(y.r.body))
  assert.equal(y.r.body.prueba, true)
  cuentaMe = CUENTA_ANA
  const z = res()
  await pedido({ method: 'POST', headers: {}, env: {}, body: JSON.stringify({ cliente, prueba: true, items: [{ id: 'p2', cantidad: 1 }] }) }, z)
  assert.equal(z.r.code, 200)
  assert.equal(z.r.body.total, 175)
}

// 12) Cuenta real con sesion: el correo a Ventas dice el usuario de la tienda y no es prueba
{
  const antes = correos.length
  const x = res()
  await pedido({ method: 'POST', headers: { authorization: 'Bearer token-de-prueba-123' }, env: { RESEND_API_KEY: 'test' }, body: JSON.stringify({ cliente, prueba: false, items: [{ id: 'p1', cantidad: 1 }] }) }, x)
  assert.equal(x.r.body.prueba, undefined)
  assert.match(x.r.body.numero, /^CR-W-/)
  const nuevos = correos.slice(antes)
  assert.equal(nuevos[0].to[0], 'ventasgremio@controlred.com.ar')
  assert.match(nuevos[0].html, /usuario de la tienda ana-srl/)
  assert.doesNotMatch(nuevos[0].subject, /PRUEBA/)
}
console.log('OK: pedido (también de prueba), evento, popularidad y límites')
