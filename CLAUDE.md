# Control Red Web — memoria del proyecto

Tienda en línea de **Control Red S.R.L.** (seguridad electrónica, Hikvision como marca de
referencia, local en Av. Gaona 3565, Flores, CABA). Rama `claude/tienda-cr` (16/11/2026): el sitio
pasó de un `index.html` vanilla a una tienda 100 % enfocada en vender, construida sobre los motores
de la tienda de REDVISION (repo `RedvisionWeb`, rama `claude/stock-sesion`). Se conservan el
**hero** (emblema 3D) y la sección **Demos en vivo** (`#demos`; `#tecnologias` sigue como alias para links viejos; showroom Hikvision) de la web v1.

- Repo: `github.com/redvisionSA/MaquetaN1ControlRedInfoPage`. `main` local = v1 + v2 (`cb6f761`,
  lo publicado) ; `claude/tienda-cr` = `main` + `origin/main` (`355b83b`, teléfono 11 2480-2161) + la tienda.
- Producción: **Cloudflare Pages, proyecto `controlred-web`** (`controlred.com.ar` y `www`). Subida
  directa: **un push no publica**. No tocar `controlred-playground`, `controlred-info` ni `controlred-redirects`.
- Stack: Vite 5 + React 18 + Tailwind 3 + `react-router-dom` 6 (igual que RV, así los motores se
  comparten sin traducción). `three` **0.128** (la misma r128 de la v1: el emblema se ve idéntico) y
  `gsap` 3.12.5 desde npm, **solo en el chunk de la vitrina del inicio** (WebGL solo en `/`).
- Comandos: `npm run dev` (5190), `npm run build`, `npm run probar` (pedido + popularidad con fetch y
  D1 simulados). Las funciones no corren en `npm run dev`: `npx wrangler pages dev dist`.

## Reglas que no se negocian
- **No inventar cifras**: precios, stock, reseñas, plazos, garantías. Los textos de respaldo dicen
  solo lo que la v1 ya afirmaba (envíos a todo el país, retiro en Flores, MercadoLíder Platinum,
  asesoramiento por WhatsApp). La v1 no tenía reseñas: no hay sección de reseñas.
- **El navegador nunca manda un precio**: `api/pedido.js` vuelve a leer el ERP.
- **Precio a la vista sin IVA, «+ IVA» al lado; se cobra con IVA** (17/11, pedido del usuario: que el
  número visible sea el más bajo). El ERP manda `netPrice` (sin IVA) junto a `price` (final con IVA) en
  `products[]`, `combos[]` y `me/prices`; `catalogo.js` los lee como `precioSinIva` y `precio`. **El front
  nunca calcula IVA** (ni divide por 1,21: las alícuotas varían, 10,5 % y 21 %). Un solo componente de
  precio: `Precio`/`Importe`/`EtiquetaIva` en `piezas.jsx` (etiqueta `.cr-iva`, mini placa mono pegada al
  número); filtro y orden usan `precioVisible` (`formato.js`), el mismo número que se ve. Carrito y cajón:
  `ResumenIva` = subtotal sin IVA, IVA (= total con IVA − subtotal sin IVA, restando valores del ERP en
  centavos) y **total con IVA** (`.cr-total`). Sin `netPrice` (ERP viejo o caché): el con IVA con «IVA
  incluido» y el resumen solo con el total. Quedan **con IVA** a propósito: JSON-LD `offers.price` y la meta
  description de la ficha (el precio real a pagar), `api/pedido.js` y su correo, el total de la confirmación
  y la línea «Total con IVA» del WhatsApp; las líneas del WhatsApp dicen «$ X + IVA».
- **En dólares + IVA al cambio del día** (02/12/2026, decisión de la empresa: todo, salvo
  MercadoLibre, se vende en USD + IVA, también la web). El ERP manda `priceUsd`/`netPriceUsd` en
  `products[]`, `combos[]` y `me/prices`, y `usdSell` en la raíz; `catalogo.js` elige la moneda **por
  catálogo** (`datos.moneda`, `producto.moneda`) y llena `precio`/`precioSinIva` con los de dólares, así
  que todas las reglas de arriba siguen igual: se ve «U$D 56,98 + IVA» y se cobra el con IVA.
  `formatoPrecio(valor, moneda)`; el dólar del día de referencia («hoy U$D 1 = $ X») en la ficha y el
  carrito. **Sin ningún `priceUsd`** (ERP viejo o sin cotización) todo sigue en pesos como antes;
  **nunca se mezclan monedas** (en dólares, lo que no tiene dólares = «Consultar precio»). Con sesión,
  `me/prices` se superpone **para todas las listas, también Gremio** (el público ya no es siempre
  Gremio: Hikvision sale a su precio online). `api/pedido.js` cotiza igual y responde `moneda`, `total`
  (con IVA) y `totalSinIva`; el correo suma el sin IVA y el cambio del día.
- **Límite entre empresas**: la tienda lee solo `/storefront/controlred/catalog` y `/shop/controlred`.
  Nunca datos, precios, stock ni marca de REDVISION.
- **WebGL solo en el inicio** (`src/vitrina/montar.js` se importa dinámicamente desde `Inicio.jsx`).
- Tono: **voseo** (como la v1: «podés», «Contanos»). RV trata de usted: al traer código de RV, pasar
  los textos a vos.
- Táctil ≥ 44 px, inputs a 16 px, `prefers-reduced-motion`/`-transparency`. Probado en 320 y 1366,
  claro y oscuro.
- Filtro de riesgo en cada cambio (seguridad, estabilidad, escala) y costo dentro de USD 350–450/mes
  (Pages, D1 y Resend gratis en este volumen).
- Commit, push y publicación solo con el OK del usuario. La base `rvcr_dev` del ERP no se toca.

## Lenguaje visual de avisos: «tablero de instalador» (Aspecto 6, 17/11)
Lo que la tienda dice se lee como la señalética y las teclas que el instalador ve en obra. **Es propio de
Control Red: la tienda de REDVISION habla otro idioma («OSD / visor») y el ERP otro («planilla de
trabajo»). Los dos lenguajes de las tiendas ya no se comparten: al portar código de RV, además de pasar
los textos a vos, traducir la pieza** (Disponibilidad → `cr-senal`, Aviso → `Placa`, botón → tecla).
- **Señal de dos paneles** (`cr-senal`, `Disponibilidad`, `SimboloIso` en `piezas.jsx`): panel de símbolo
  ISO 3864 + texto. Cuadrado = disponible, triángulo = últimas unidades, cuadrado con reloj = consultar,
  círculo tachado = sin stock (rojo lleno). También el rótulo de los combos.
- **Teclas** (`.cr-btn-primary`, `.cr-btn-glass`, `.cr-btn-freno`): rectángulo de 4 px con borde de apoyo
  abajo, bajan 2 px al apretar; deshabilitada = cinta rayada; mandando = LED (`.cr-led`). Nunca píldora,
  resplandor ni `scale`. Rojo (`freno`) solo para lo que frena.
- **Placa** (`Placa tono=info|listo|atencion|freno`, `AvisoError`): borde 1,5 px, esquina troquelada,
  encabezado mono con la palabra de señal; FRENO = `role="alert"`.
- **Ticket** (`tienda/Ticket.jsx`): confirmación de agregado, papel dentado, abajo a la izquierda, 4 s.
- **Superficies planas** (`.cr-solido`: radio 4 px, borde 1 px, sin sombra difusa ni elevación).
- Tokens en `estilos/v1.css`: `--cr-freno`, `--cr-freno-text`, `--cr-placa`, `--cr-btn`, `--cr-ticket`… con
  su par oscuro. La zona IARED (`.iared-zona`) **no** usa estas piezas: es marca invitada con su manual.

## Mapa del código
| Qué | Dónde |
|---|---|
| Entrada, rutas | `index.html` (meta, OG y JSON-LD de la v1, FAQ alineada con la del inicio), `src/main.jsx`, `src/App.jsx` |
| Estilos | `src/index.css` (Tailwind + piezas `cr-*` de la tienda) y **después** `src/estilos/v1.css` (CSS de la v1: tokens `--bg/--accent/--glass-*`, barra, hero, showroom, ubicación, FAQ, pie). Tema oscuro = `data-theme="dark"` en `<html>` (Tailwind `darkMode: ['selector', ...]`). |
| Tema | `src/componentes/Tema.jsx`: arranca siempre claro; avisa `themechange` (lo escuchan hero y partículas). |
| Barra y pie | `src/componentes/Encabezado.jsx` (barra de confianza Hikvision + barra v1 + buscador, cuenta, favoritos, carrito; fila de categorías del ERP desde 921 px con el menú «Categorías» (todas, con sus hijas); publica `--chrome-h` para el hero), `Pie.jsx` |
| Vitrina v1 | `src/vitrina/hero.html`, `tecnologias.html` (HTML de la v1, imágenes extraídas a `public/img/`) y `montar.js` (scripts de la v1 con limpieza de listeners/observers/RAF/GPU al salir del inicio; generado una vez con `scripts/generar-montar.mjs`, ahora se edita a mano). Video del showroom en `public/video/`. |
| Inicio | `src/paginas/Inicio.jsx`: hero → categorías (las primeras del ERP) → carrusel → demos en vivo (`#demos`, alias `#tecnologias`) → marcas → respaldo → banda mayorista → **bloque IARED** → ubicación y canales → preguntas → banda CTA. |
| IARED | `src/datos/iared.js` (único lugar con sus datos), `src/componentes/Iared.jsx` (marca, botón, bloque del inicio), `src/paginas/Iared.jsx` (`/iared`). Ver «IARED» abajo. |
| Tienda (motores de RV) | `src/tienda/*` (catálogo, búsqueda y facetas, buscador, líneas, marcas, similares/compatibles, disponibilidad, carrito, barra del carrito en teléfono, WhatsApp, popularidad), `src/cuenta/*` (con `AvisoPrueba.jsx`), `src/paginas/{Catalogo,Producto,Carrito,Favoritos,Cuenta}.jsx` |
| Datos de contacto | `src/datos/empresa.js` (fuente única; el JSON-LD de `index.html` es manual) |
| Servidor | `api/pedido.js` (Resend, número `CR-W-AAMMDD-XXXXX`), `api/_popularidad.js`, `api/_limites.js`, `functions/` (adaptador `_vercel.js`, `api/pedido`, `api/evento`, `api/populares`) |

### Diferencias con la tienda de RV
- **Categorías del ERP** (17/11): la tienda se navega por el árbol `categories` del catálogo
  (`src/tienda/categorias.js`): `/productos/<slug>` incluye a sus descendientes; menú y fila del encabezado,
  panel y chips del catálogo, migas, inicio y pie. **Orden y alias en un solo archivo:
  `src/datos/categorias.js`** (`PRIORIDAD`, el resto alfabético, `AL_FINAL` y «…-outlet» al final; sin
  productos no se muestra; `NOMBRE_VISIBLE` para nombres internos; `LINEAS_VIEJAS` redirige los links
  viejos `/productos/<linea>`, `?linea=`, `?categoria=` y `?cat=`). La faceta plana «Categoría» se quitó.
- **Líneas** (`lineas.jsx`): ya no se muestran; quedan como criterio interno (similares, compatibles,
  venta cruzada, icono de respaldo): `cctv`, `accesos`, `alarmas`, `conectividad`, `energia`, `accesorios`.
- **Sello HIK Tech Ambassador** (28/11, `src/componentes/SelloAmbassador.jsx`, estilos `.hik-embajador` en
  `v1.css`): Control Red es una de las 4 empresas de Argentina con esta distinción de Hikvision. «HIK» con
  las letras del wordmark oficial (`hikvision.svg` recortado) en negro sobre pastilla dorada + «TECH»
  plateado, y abajo «Ambassador» dorado con la segunda «a» hecha objetivo (anillo, punto y su palo
  recto a la derecha), como la placa del programa (Montserrat, subconjunto); sobre placa negra propia:
  idéntico en claro y oscuro. Va en la barra azul superior (reemplaza al texto «Hik Tech Ambassador oficial»), en la ficha de
  productos Hikvision, en la cinta de marcas y en el banner de marca del catálogo. Mismo componente que
  redvision.com.ar; si Hikvision entrega el logo vectorial oficial del programa, se reemplaza ahí.
  **Logo vectorial** (28/11): el sello es `public/marcas/hik-tech-ambassador-{oro,negro}.svg`, todo en trazos (sin texto, así el navegador no desalinea letras y formas); lo genera `scripts/logo_ambassador.py` con fontTools desde Montserrat 600/700 (OFL, `fonts.gstatic.com`) y `public/marcas/hikvision.svg`. **Dos versiones de la placa** (28/11): tema claro = placa dorada con letras negras y pastilla HIK
  plateada; tema oscuro = placa negra, «Ambassador» dorado, «TECH» plateado (`tono="oro"|"negro"` las
  fuerza). La segunda «a» es un objetivo con su palo recto a la derecha, del alto exacto del anillo.
  Alto mínimo 40 px (`compacto`; «TECH» ≥ 13 px): nunca achicarlo por debajo.
- **Marcas**: Hikvision `oficial: true` (sello dorado en su ficha);
  Dahua es una marca más. Tecnologías nuevas en `specs.js`: TandemVu, DarkFighter, **Turbo HD**
  (los compatibles comparan IP contra analógico HD, Turbo HD o HDCVI).
- **Logos (17/11):** marcas en `public/marcas/` como SVG oficiales sanitizados (sin scripts, metadatos,
  ids ni fondo; viewBox al dibujo con 3 % de aire parejo): Hikvision (`hikvision.svg` y
  `hikvision-blanco.svg`, esta siempre sobre la barra azul y en oscuro), Dahua, Imou (vector negro con el
  naranja #F08C00 del logo oficial), TP-Link y Tenda. **EZVIZ sin logo** (`logo: null`, va el nombre): el
  vigente es otro (abanico monocromo + EZVIZ en mayúsculas) y solo tenemos el viejo. `LogoMarca` mide con
  `medidaLogo` (`marcas.js`, peso visual parejo por `proporcion`), alt = nombre oficial; sin pastilla, en
  oscuro va sobre placa blanca (`.cr-logo-marca`). Logo propio = «LOGO CONTROL RED NUEVO» (engranaje de
  línea): `img/controlred-logo.png` y `-oscuro.png` (993x162, fila del logotipo sin la bajada, fondo
  blanco separado por tinta, oscuro con los azul y gris de la versión anterior). El emblema 3D del hero
  sigue con el engranaje macizo anterior. Favicon y `apple-touch-icon.png` = la O de engranaje recortada
  del logo nuevo sobre placa blanca. `og-image.jpg` (1200x630) en la raíz de `public/`: la URL vieja
  `/assets/og-image.jpg` nunca existió (devolvía la página).
- **Rojo** `cr-red` (#E2231A) solo para lo que frena o apura (sin stock, últimas unidades, errores);
  el azul `cr-blue` (#344AB2) es el de los botones.
- **Stock, reglas del usuario (23/12):**
  - **Sin sesión no se dice nada del stock**: solo «Ingresá para ver stock» (`InvitacionStock`). Se decide en
    un solo lugar, `ocultarStock` (`catalogo.js`, lo llama `TiendaContext`): `disponibilidad` pasa a «oculta» y con
    eso no hay rótulo, cinta, avisos, filtro «Solo con stock» ni orden por entrega (un link que los trae se
    ignora). El tramo del ERP queda en `tramo` solo para no sugerir lo discontinuado (`sePuedeSugerir`).
  - **Con sesión**: cantidad del ERP («3 en stock», «+10 en stock»); sin unidades y **no** discontinuado
    (`a_pedido`) = «Consultar», se puede agregar; discontinuado sin unidades (`sin_stock`) = «Sin stock», foto
    oscurecida con **cinta roja diagonal** (`CapaSinStock`; en miniaturas de 48 px, solo oscurecida), no se agrega.
  - El HTML para buscadores (`functions/_seo.js`) no escribe el stock; el JSON-LD sí lleva `availability`, porque
    Google lo pide junto al precio.
- **Destacados del inicio**: el ERP manda `featured: false`; sin ranking de popularidad, el carrusel
  usa `seleccionDestacada` (entrega inmediata + precio + foto, Hikvision y CCTV primero, ≤ 2 por
  categoría) y se titula «Productos destacados», nunca «lo más buscado».
- **Popularidad endurecida** (hallazgo de RV del 14/11, resuelto acá de entrada): el navegador solo
  manda `busqueda`/`carrito`; `pedido` lo registra `api/pedido.js` tras enviar el correo y solo con ids
  que el catálogo confirmó; `evento.js` valida ids contra el catálogo; el visitante es el /64 de su
  IPv6 (o su IPv4) y tiene un tope de 40 gestos por día.
- **Pedidos sin relevo de correo** (`api/_limites.js`, tabla `limites` de D1): tope de 20 pedidos por
  red y por día (429 → WhatsApp). La copia al cliente (solo con `RESEND_FROM`) es completa únicamente
  si hay sesión del ERP con el mismo correo de la cuenta; si no, plantilla fija con solo el número
  (nada del texto libre), a lo sumo 5 por red y 3 por correo por día, y sin D1 no sale. Turnstile
  queda como mejora si aparece abuso.

## Experiencia de compra (18/12, rama `claude/compra-cr`)
- **Agregar sin entrar a la ficha**: la tarjeta (`ProductoCard.jsx`) agrega; ya en el carrito, la tecla pasa a
  `− n +` (en 1, el − quita) con el mismo alto. El primer agregado abre el cajón; los siguientes, el ticket.
- **Sin saltos (CLS)**: `ProductoCardEsqueleto` con la estructura de la tarjeta, precio con alto reservado
  (`min-h-[46px]`), esqueletos `.cr-esq` también en el carrito. Medido: CLS 0,002 al cargar una categoría.
- **Estados**: catálogo caído = Placa FRENO con «Reintentar» (`reintentar` de TiendaContext) y WhatsApp;
  vacío = quitar filtros o pedir cotización.
- **Filtros en la URL con historial**: cada filtro es un paso (`setParams` sin `replace`): «atrás» lo deshace y
  el link se comparte. Grupo «Disponibilidad» (solo con stock; solo con sesión), precio, marca y facetas, combinables con la
  categoría (la marca se conserva al cambiar de categoría).
- **Teléfono**: hoja inferior de filtros (Escape, foco, fondo bloqueado) y **barra fija del carrito**
  (`tienda/BarraCarrito.jsx`, < 1024 px: unidades, subtotal «+ IVA», «Ver» abre el cajón, «Pedir» va al cierre).
  Publica su alto en `--cr-abajo` (WhatsApp, ticket, franja de demo y el final de `main` suben). No aparece en
  `/carrito`, en la ficha (tiene su barra) ni con el cajón abierto.
- **Cierre en una pantalla** (`/carrito`): con sesión, nombre, correo y CUIT/DNI precargados (`key` por cuenta).
- **Movimiento**: 150–250 ms, solo transform/opacity (`.cr-hoja`, `.cr-velo`, `.cr-aparecer`, cajón 250 ms);
  `prefers-reduced-motion` lo apaga (la regla global de v1.css más una propia para `::after`).
- **Contraste medido** (script canvas → luminancia sobre cada texto visible, claro y oscuro): mínimo 6,35:1.
  Para eso (18/12): texto alfa ≥ 70 % (nada de `text-black/45…60`), `--accent` oscuro `#8AA0FF`,
  `--cr-btn` oscuro `#3F55C4` (hover más profundo), `--cr-freno-text` `#B3150D`, pie `#A3A9D6`, insignia del
  carrito `#B3150D`; en oscuro `text-cr-blue` toma el acento y los rellenos con texto blanco usan `--cr-btn`.

## Cuentas: usuario de la tienda y cuenta de prueba (18/12, contrato del ERP)
- `POST auth/login` acepta `{ login, password }` con el **usuario de la tienda** (`ferreteria-lopez`), el
  CUIT/DNI o el correo (el ERP normaliza mayúsculas). Campo «Usuario», ayuda «Tu usuario, CUIT/DNI o correo».
- La cuenta (`account` y `GET me`) suma `loginName` (se ve en «Mi cuenta») y `test`. ERP viejo sin ellos: cuenta
  común. La identidad de la sesión es `loginName || username || email` (`sesion.js`).
- El vendedor puede entregar una contraseña generada: «Mi cuenta» tiene «Cambiar contraseña» a mano (atajo arriba).
- **Cuenta de prueba** (`test === true`, `esPrueba` en CuentaContext): franja fija en el encabezado
  (`cuenta/AvisoPrueba.jsx`, `.cr-aviso-prueba`), en el cajón y en el resumen; el carrito manda `prueba: true`;
  la confirmación dice «Pedido de prueba» sin WhatsApp a Ventas.
- `api/pedido.js`: con `prueba: true` en el cuerpo **o** `test: true` en `GET me`, nada a Ventas ni al cliente;
  solo a `PEDIDOS_PRUEBA_EMAIL_DESTINO` (asunto «[PRUEBA] …») si existe. Responde `{ ok, prueba: true,
  numero: 'PRUEBA-AAMMDD-XXXXX', moneda, total }`, también sin `RESEND_API_KEY`; sin popularidad; el tope por
  red sigue. Casos 9–12 de `npm run probar`.
- **Probar contra un ERP local** (puerto 3000 del ERP): `.env.development.local` con
  `VITE_CATALOGO_URL=/erp/storefront/controlred/catalog` y `VITE_CUENTAS_URL=/erp/shop/controlred`, y
  `ERP_PROXY_TARGET=http://localhost:3000 npm run dev` (5190): el proxy `/erp` de `vite.config.js` va al ERP
  local, sin CORS. Sin `ERP_PROXY_TARGET` el proxy va a **producción** (las cuentas son reales). El pedido (`/api/pedido`) solo corre con
  `npm run build && npx wrangler pages dev dist` y `CATALOGO_URL`/`CUENTAS_URL` del ERP local.

## IARED: los proyectos son de IARED (17/11)
Control Red **no ofrece proyectos** (relevamiento, ingeniería, integración, instalación, puesta en marcha,
capacitación en obra, «llave en mano»). Los hace **IARED** (marca propia, con su manual). La tienda solo le da visibilidad y deriva: bloque en el inicio (`#iared`, con
ancla `#proyectos` para enlaces viejos), página `/iared` (`/proyectos` y `/macroproyectos` redirigen ahí),
«Proyectos · IARED» en la barra y en el pie. Las capacitaciones técnicas **para el gremio** siguen siendo de
Control Red (pregunta frecuente); el hero dejó de prometer macroproyectos.
- **Marca (manual de IARED v1.0, 17/11)**: logo oficial **con eslogan** en `public/iared/` (copiado byte a
  byte del manual tras revisar que no tiene scripts, `on*` ni referencias externas): a color sobre claro,
  negativo sobre Noche; 210–260 px de ancho (mínimo 160), 180 px en teléfonos, con resguardo de 2X debajo y a
  la derecha. Eslogan aprobado: «Inteligencia Aplicada a la Red» (`IARED.eslogan`). Colores del manual en el
  CSS de `.iared-zona` (Esmeralda, Verde IA, Verde Red, Lima, Tinta, Noche, Niebla, Menta; degradado
  esmeralda→lima a 120°, el claro sobre oscuro). Títulos y botones en **Sora** 600/700, que se pide a Google
  Fonts solo cuando aparece IARED (`useFuenteIared`); el cuerpo sigue con la fuente de la tienda.
  **Dentro de `.iared-zona` no va el azul de Control Red** (el manual lo prohíbe como color de apoyo de IARED); texto blanco
  solo sobre Esmeralda, Tinta o Noche.
- **A conversar (arquitectura de marca)**: el manual presenta a IARED como «división de inteligencia artificial
  de Control Red y Red Vision» y propone la firma «Una división de Control Red y Red Vision». La tienda no la
  muestra (nombraría a la otra empresa) y ya no dice «empresa independiente»: no afirma ninguna de las dos.
  Decidirlo con el CEO.
- **Contacto**: el manual no trae datos reales (la tarjeta de ejemplo usa «nombre@iared.com» y «+00 000…»).
  `url`, `whatsapp` y `email` siguen en `null`; mientras tanto, el botón abre el WhatsApp de Control Red con
  «Hola Control Red, quiero que IARED me contacte por un proyecto.» y la página lo avisa (`AvisoRespaldo`). Al
  completar un campo, el botón cambia solo (prioridad: sitio → WhatsApp → correo). **No inventar** dominio,
  cifras, clientes ni plazos de IARED.
- Límite entre empresas: en `iared.js` no va nada de Control Red ni de REDVISION.

## SEO y bots (18/12/2026, `functions/_seo.js`)

- La tienda es SPA: `functions/producto/[slug].js`, `functions/productos/` y `functions/sitemap.xml.js` leen el catálogo público del ERP (memorizado 5 min por instancia) y reescriben el `index.html` con HTMLRewriter: título, descripción, canónica propia, OG con la foto, JSON-LD `Product`/`Offer`/`BreadcrumbList`/`ItemList` y un contenido mínimo en `#root` que React reemplaza. Inexistente: 404 real; línea vieja: 301. Sin catálogo: la SPA tal cual (nunca un 5xx).
- **El JSON-LD de producto lo pone solo el servidor** (`Producto.jsx` ya no agrega el suyo). `index.html` no tiene canónica fija: la ponen las Functions y `usePagina`.
- **404 reales y web vieja** (18/12): `npm run build` genera `dist/404.html` (`scripts/pagina-404.mjs`, noindex), así que toda ruta desconocida da 404 en vez de la home con 200. **Pantalla nueva de la SPA = línea nueva en `public/_redirects`** (`/ruta / 200`; con destino `/index.html` Pages responde 308). URLs de WooCommerce (decisión 18/12: **todo lo viejo redirige**): `/categoria-producto/…` y `/productos/<inexistente>` 301 a la categoría nueva o al catálogo; `/producto/<viejo>/` y `/product/…` 301 a la ficha por el SKU que tenía (`functions/_tabla-vieja.js`), por prefijo único o por parecido claro (umbral 0,85 y ventaja 0,2), y si no a `/productos?q=<palabras>`; nunca se elige entre dos casi iguales. MPN = SKU solo en Dahua y Hikvision. **Precio para Google en pesos** (decisión 18/12): la ficha muestra al lado del de dólares el final con IVA en pesos al cambio del día que calcula el ERP (`price`, `precioPesos`) y el JSON-LD lleva ese mismo con `priceCurrency: ARS` (Merchant Center pide pesos y que coincida con lo visible); nunca el precio de ML. `/registro`, `/mi-cuenta`, `/tienda`… en `_redirects`. `/ruta/` → 301 a `/ruta` en fichas y categorías.
- **Bots (decisión de la empresa):** entran Google, Bing, OAI-SearchBot y PerplexityBot (y las vistas previas de links). Marca: la única frase sobre Hikvision es «Hik Tech Ambassador de Hikvision» (nunca «Distribuidor oficial»); ningún otro. `public/robots.txt` lo declara y `rechazoDeBot` responde 403 en fichas, categorías y sitemap. Solo nombres exactos de crawlers: una palabra suelta («claude», «fetch») bloquea navegadores reales.
- Pruebas: `npm run probar` (incluye `scripts/probar-seo.mjs`); la reescritura se prueba con `npx wrangler pages dev dist`.

## ERP
- Catálogo: `GET https://api-erp.redvision.com.ar/storefront/controlred/catalog`, **en producción**
  desde el 16/11 (1574 productos al probar; precio = Gremio de CR, Hikvision a su precio online;
  disponibilidad de los depósitos MAIN de CR). Contrato: `docs/CATALOGO_API.md`. CORS solo para
  controlred.com.ar/www.
- Cuentas: `/shop/controlred` (encendidas: `me` responde 401 sin token).
- **`netPrice`** (17/11, aditivo): precio sin IVA calculado por el ERP en `products[]`, `combos[]` y `me/prices` (ver la regla de precios arriba).
- **`priceUsd`/`netPriceUsd`/`usdSell`** (02/12, aditivo, commit `de928c2a` del ERP): precios en dólares con y sin IVA y el dólar del día; la tienda vende en dólares (ver arriba). Pueden no estar todavía en producción: sin ellos la tienda sigue en pesos.
- **Combos de MercadoLibre** (17/11, contrato v2, aditivo): el catálogo trae `combos[]` (los aprobó una persona en el ERP, «Ofertas en la web»; precio = suma de sus productos a Gremio con IVA, calculado por el ERP). `catalogo.js` los suma como productos con `combo.componentes` (carrito, favoritos, búsqueda, categoría); la ficha lista lo que trae; `api/pedido.js` los busca en `combos` y el correo detalla el combo. Sin enlace a ML.
- En desarrollo: `.env.development.local` (no versionado, solo lo lee `npm run dev`) con
  `VITE_CATALOGO_URL=/erp/storefront/controlred/catalog` y `VITE_CUENTAS_URL=/erp/shop/controlred`
  usa el proxy `/erp` de `vite.config.js` contra **producción** (ojo con las cuentas: son reales).
  Sin ese archivo, `npm run dev` usa `src/tienda/demo.js` con la franja «Datos de demostración».

## Publicar (solo con OK explícito del usuario)
1. `npx wrangler pages deployment list --project-name controlred-web` y mirar la columna Source
   (hoy en vivo: `cb6f761`, la v1).
2. Desde un worktree limpio de la rama aprobada: `npm ci && npm run build`.
3. Variables del proyecto en Pages: `RESEND_API_KEY` (sin ella los pedidos ofrecen WhatsApp),
   opcionales `RESEND_FROM`, `PEDIDOS_EMAIL_DESTINO`, `PEDIDOS_PRUEBA_EMAIL_DESTINO` (pedidos de prueba); D1 `DB` con `docs/popularidad.sql` (tablas
   `eventos` y `limites`) y `POPULARIDAD_SAL` (sin la base el carrusel cae a destacados, los pedidos
   no tienen tope y no sale la copia a correos sin sesión).
4. `npx wrangler pages deploy dist --project-name controlred-web --branch main --commit-hash <sha>`.
5. Para volver atrás: Cloudflare → `controlred-web` → Deployments → «Rollback» al deploy de `cb6f761`.

## Pendientes y a confirmar
- **Medios de pago** del carrito (transferencia, efectivo, link de Mercado Pago) vienen de RV:
  confirmar que CR los ofrece.
- `og:image` apunta a `/assets/og-image.jpg`, que no existe en la web publicada (ya pasaba en la v1).
- El catálogo del ERP viaja **sin compresión** (~800 KB por visita): pedir gzip/br en el ERP.
- Popularidad: crear la D1 de CR y vincularla; Resend: key y dominio de CR.
- SEO por producto (prerender o SSR y `sitemap.xml`): la tienda es SPA, como la de RV.
- `v2/` (playground 3D y tienda estática con precios inventados) queda como referencia de diseño:
  no se publica ni se mezcla con la tienda.

## Herramientas
- Capturas: Edge headless + `puppeteer-core` (el panel del navegador a veces devuelve en blanco).
- Git en Windows avisa LF→CRLF; es inocuo. `legado/index-v1.html` tiene CRLF.
