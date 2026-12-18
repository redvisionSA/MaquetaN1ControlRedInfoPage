import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { LISTAS, useCuenta } from '../cuenta/CuentaContext.jsx'
import { pedir } from '../cuenta/api.js'
import { AvisoError, Campo, Migas, Placa } from '../tienda/piezas.jsx'
import { IconoCheck, IconoFlecha, IconoOjo, IconoUsuario, IconoWhatsapp } from '../tienda/Iconos.jsx'
import { enlaceConsulta } from '../tienda/whatsapp.js'
import Pagina, { usePagina } from './Pagina.jsx'

/**
 * Cuenta de cliente de la tienda (Gremio, Mayorista, Distribuidor).
 *
 * Tres formas de tener cuenta:
 *   - invitacion del vendedor al correo (enlace de un solo uso a /cuenta/activar);
 *   - contraseña que genera el vendedor desde el ERP, o codigo en mano (/cuenta/activar-codigo);
 *   - registro propio con correo y CUIT/DNI (/cuenta/registrarse, 14/11). Si el documento es de
 *     un cliente pero el correo no es el de su ficha, la cuenta queda «pendiente» (link PENDING)
 *     hasta que el vendedor la aprueba, y mientras tanto ve la lista Gremio.
 *
 * Flujo (18/12): cada pantalla dice a quien saluda y con que usuario va a entrar (el enlace del
 * correo se consulta sin gastarse: `auth/link-info`), una sola contraseña con ojo y la regla a la
 * vista (sin «repetir»), y al activar queda adentro con una bienvenida que lleva a sus precios.
 * Los mensajes de error son los que manda el ERP, ya en castellano.
 */

const AVISO_PENDIENTE =
  'Estamos verificando que la cuenta corresponda a ese cliente. Mientras tanto ves los precios de lista Gremio.'

const MIN = 8
const MAX = 128
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/* Solo rutas internas del sitio: nunca otro dominio (?volver=//otro.com) */
function destinoSeguro(valor) {
  return typeof valor === 'string' && valor.startsWith('/') && !valor.startsWith('//') ? valor : '/cuenta'
}

const saludo = (nombre) => (nombre || '').trim()

/* ------------------------------------------------------------ Piezas */

const BENEFICIOS = [
  'Los precios de tu lista (Gremio, Mayorista o Distribuidor), con IVA a la vista.',
  'El stock disponible al momento, antes de pedir.',
  'Tu pedido en minutos: lo confirma tu vendedor.',
]

/** Pantalla de cuenta: a la izquierda lo que se gana con la cuenta (escritorio), a la derecha el formulario. */
function Marco({ migas, titulo, bajada, children, lado = true }) {
  return (
    <Pagina>
      <Migas items={[{ label: 'Inicio', to: '/' }, ...migas]} />
      <div className={`cr-solido mx-auto grid overflow-hidden ${lado ? 'max-w-5xl lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]' : 'max-w-xl'}`}>
        {lado && (
          <aside className="hidden flex-col justify-between bg-cr-blue p-10 text-white lg:flex" aria-label="Qué incluye la cuenta">
            <div>
              <p className="font-display text-[11px] font-bold uppercase tracking-[0.2em] text-white/85">Cuenta de cliente</p>
              <p className="mt-3 font-display text-3xl font-bold leading-tight">Tus precios, tu stock y tu pedido en un solo lugar.</p>
              <ul className="mt-8 space-y-4">
                {BENEFICIOS.map((b) => (
                  <li key={b} className="flex gap-3 text-[15px] leading-snug">
                    {/* text-cr-blue-press: en oscuro .text-cr-blue pasa al acento claro y se perdería sobre blanco */}
                    <span className="mt-0.5 inline-flex h-5 w-5 flex-none items-center justify-center rounded-[4px] bg-white text-cr-blue-press" aria-hidden="true">
                      <IconoCheck className="h-3.5 w-3.5" />
                    </span>
                    {b}
                  </li>
                ))}
              </ul>
            </div>
            <a
              href={enlaceConsulta('asesor')}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-10 inline-flex items-center gap-2 self-start rounded-[4px] border border-white/80 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white hover:text-cr-blue-press focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <IconoWhatsapp className="h-4 w-4" />
              ¿Dudas? Hablá con ventas
            </a>
          </aside>
        )}
        <section className="p-6 sm:p-10">
          <span className="cr-senal mb-4">
            <span className="cr-senal__sim">
              <IconoUsuario className="h-3.5 w-3.5" />
            </span>
            <span className="cr-senal__txt">Cuenta de cliente</span>
          </span>
          <h1 className="text-onglass font-display text-2xl font-bold sm:text-3xl">{titulo}</h1>
          {bajada && <p className="cr-muted mt-2 text-[15px] leading-relaxed">{bajada}</p>}
          <div className="mt-6">{children}</div>
        </section>
      </div>
    </Pagina>
  )
}

function CampoContrasena({ id, label, error, ayuda, autoComplete, value, onChange, autoFocus }) {
  const [visible, setVisible] = useState(false)
  return (
    <Campo id={id} label={label} error={error} ayuda={ayuda}>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          maxLength={MAX}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="cr-field pr-14 text-base"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 inline-flex w-12 cursor-pointer items-center justify-center rounded-r-2xl text-black/70 hover:text-cr-blue dark:text-white/75"
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={visible}
        >
          <IconoOjo tachado={visible} className="h-5 w-5" />
        </button>
      </div>
    </Campo>
  )
}

function Enviar({ enviando, children, textoEnviando }) {
  return (
    <button type="submit" disabled={enviando} aria-busy={enviando || undefined} className="cr-btn-primary mt-1 w-full">
      {enviando ? (
        <>
          <span className="cr-led" aria-hidden="true" />
          {textoEnviando}
        </>
      ) : (
        children
      )}
    </button>
  )
}

function Aviso({ children, info = false }) {
  return (
    <Placa tono={info ? 'info' : 'listo'} cabecera="cuenta" className="mb-5">
      <p>{children}</p>
    </Placa>
  )
}

/** El usuario con el que entra, grande y con «Copiar». */
function TarjetaUsuario({ usuario, nota }) {
  const [copiado, setCopiado] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  async function copiar() {
    try {
      await navigator.clipboard.writeText(usuario)
      setCopiado(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopiado(false), 2000)
    } catch {
      /* sin portapapeles (http o permisos): el usuario queda a la vista para anotarlo */
    }
  }
  return (
    <div className="cr-sutil mb-6 rounded-[4px] p-4">
      <p className="cr-muted text-xs font-semibold uppercase tracking-wide">Tu usuario</p>
      <div className="mt-1 flex items-center justify-between gap-3">
        <p className="num break-all font-mono text-xl font-bold text-black dark:text-white">{usuario}</p>
        <button type="button" onClick={copiar} className="cr-btn-glass min-h-[40px] flex-none px-3 py-1.5 text-sm" aria-live="polite">
          {copiado ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      {nota && <p className="cr-muted mt-2 text-sm">{nota}</p>}
    </div>
  )
}

/** Estado comun de un formulario que llama a la API. */
function useEnvio() {
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  async function enviar(fn) {
    setError('')
    setEnviando(true)
    try {
      return await fn()
    } catch (e) {
      setError(e.message || 'No se pudo completar la operación.')
      return undefined
    } finally {
      setEnviando(false)
    }
  }
  return { enviando, error, enviar, limpiar: () => setError('') }
}

/* Una sola contraseña nueva con ojo y la regla a la vista (activar, restablecer, cambiar, registrarse). */
function useContrasenaNueva({ autoFocus = false } = {}) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const largo = password.length >= MIN
  return {
    password,
    validar() {
      const e =
        password.length < MIN
          ? `La contraseña debe tener al menos ${MIN} caracteres.`
          : password.length > MAX
            ? `La contraseña puede tener hasta ${MAX} caracteres.`
            : ''
      setError(e)
      return !e
    },
    campos: (
      <div>
        <CampoContrasena
          id="password"
          label="Contraseña nueva"
          autoComplete="new-password"
          autoFocus={autoFocus}
          value={password}
          onChange={(v) => {
            setPassword(v)
            if (error && v.length >= MIN) setError('')
          }}
          error={error}
        />
        {!error && (
          <p className={`mt-1.5 flex items-center gap-1.5 text-xs ${largo ? 'font-semibold text-cr-blue' : 'cr-muted'}`}>
            <IconoCheck className={`h-3.5 w-3.5 ${largo ? '' : 'opacity-40'}`} aria-hidden="true" />
            Al menos {MIN} caracteres{largo ? '' : ` (${password.length}/${MIN})`}
          </p>
        )}
      </div>
    ),
  }
}

/** Consulta de quien es un enlace del correo, sin gastarlo. */
function useEnlace(token, purpose) {
  const [estado, setEstado] = useState(token ? { cargando: true } : { invalido: true })
  useEffect(() => {
    if (!token) return undefined
    const control = new AbortController()
    pedir('auth/link-info', { cuerpo: { token, purpose }, signal: control.signal })
      .then((info) => setEstado({ info }))
      .catch((e) => {
        if (e?.name === 'AbortError') return
        /* 422 = vencido, usado o de otra tienda; 400 = token mal formado (enlace cortado o
           incompleto, p. ej. menos de 16 caracteres); lo demas (red, 429) se puede reintentar */
        setEstado(e?.status === 422 || e?.status === 400 ? { invalido: true } : { error: e.message })
      })
    return () => control.abort()
  }, [token, purpose])
  return estado
}

function Cargando() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <div className="h-24 animate-pulse rounded-[4px] bg-black/[0.06] motion-reduce:animate-none dark:bg-white/[0.08]" />
      <div className="h-12 animate-pulse rounded-2xl bg-black/[0.06] motion-reduce:animate-none dark:bg-white/[0.08]" />
      <div className="h-12 animate-pulse rounded-[4px] bg-black/[0.06] motion-reduce:animate-none dark:bg-white/[0.08]" />
    </div>
  )
}

function EnlaceInvalido({ titulo, texto, accion }) {
  return (
    <Marco migas={[{ label: titulo }]} titulo={titulo} bajada={texto}>
      <div className="flex flex-col gap-3 sm:flex-row">
        {accion ?? (
          <Link to="/cuenta/ingresar" className="cr-btn-primary">
            Ingresar
          </Link>
        )}
        <a href={enlaceConsulta('asesor')} target="_blank" rel="noopener noreferrer" className="cr-btn-glass">
          <IconoWhatsapp className="h-4 w-4" />
          Hablar con ventas
        </a>
      </div>
    </Marco>
  )
}

/* ------------------------------------------------------------ /cuenta/ingresar */

export function Ingresar() {
  usePagina({ titulo: 'Ingresar a tu cuenta', indexar: false })
  const { cuenta, ingresar } = useCuenta()
  const navigate = useNavigate()
  const { state } = useLocation()
  const [params] = useSearchParams()
  const destino = destinoSeguro(params.get('volver'))
  const [login, setLogin] = useState(state?.login || '')
  const [password, setPassword] = useState('')
  const [errores, setErrores] = useState({})
  const { enviando, error, enviar } = useEnvio()

  if (cuenta && !enviando) return <Navigate to={destino} replace />

  async function onSubmit(event) {
    event.preventDefault()
    const e = {}
    if (!login.trim()) e.login = 'Indicá tu usuario, CUIT/DNI o correo.'
    if (!password) e.password = 'Indicá tu contraseña.'
    setErrores(e)
    if (Object.keys(e).length) return
    const ok = await enviar(() => ingresar(login.trim(), password))
    if (ok) navigate(destino, { replace: true })
  }

  return (
    <Marco migas={[{ label: 'Ingresar' }]} titulo="Ingresar" bajada="Con tu cuenta ves los precios de tu lista y el stock al momento.">
      {state?.aviso && <Aviso>{state.aviso}</Aviso>}
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {/* El usuario de la tienda (ferreteria-lopez), el documento o el correo:
            el ERP normaliza mayúsculas y guiones, acá se manda tal cual */}
        <Campo id="login" label="Usuario, CUIT/DNI o correo" error={errores.login}>
          <input
            id="login"
            name="login"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus={!state?.login}
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            className="cr-field text-base"
            aria-invalid={!!errores.login}
            aria-describedby={errores.login ? 'login-error' : undefined}
          />
        </Campo>
        <CampoContrasena
          id="password"
          label="Contraseña"
          autoComplete="current-password"
          autoFocus={!!state?.login}
          value={password}
          onChange={setPassword}
          error={errores.password}
        />
        <div className="-mt-2 text-right">
          <Link to="/cuenta/olvide" className="cr-link text-sm font-semibold">
            ¿Olvidaste tu contraseña?
          </Link>
        </div>
        <AvisoError>{error}</AvisoError>
        <Enviar enviando={enviando} textoEnviando="Ingresando…">
          Ingresar
        </Enviar>
      </form>
      <div className="mt-8 border-t cr-hairline pt-6">
        <p className="text-sm font-semibold text-black dark:text-white">¿Todavía no tenés acceso?</p>
        <p className="cr-muted mt-1 text-sm">Si ya sos cliente, tu vendedor te da el usuario y la contraseña. Si no, creá tu cuenta con tu correo y tu CUIT o DNI.</p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Link to="/cuenta/registrarse" className="cr-btn-glass flex-1">
            Crear cuenta
          </Link>
          <Link to="/cuenta/activar-codigo" className="cr-btn-glass flex-1">
            Tengo un código
          </Link>
        </div>
      </div>
    </Marco>
  )
}

/* ------------------------------------------------------------ Bienvenida (al activar) */

function Bienvenida({ cuenta }) {
  /* Se llega desde un formulario scrolleado (celular): la bienvenida arranca arriba */
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  const lista = cuenta?.priceTier ? LISTAS[cuenta.priceTier] || cuenta.priceTier : null
  return (
    <Marco migas={[{ label: 'Cuenta activa' }]} titulo={`Listo, ${saludo(cuenta?.name) || 'ya tenés tu cuenta'}`} bajada="Tu cuenta quedó activa y ya estás adentro de la tienda.">
      {cuenta?.loginName && <TarjetaUsuario usuario={cuenta.loginName} nota="Guardalo: con este usuario (o tu CUIT/DNI, o tu correo) entrás la próxima vez." />}
      {lista && (
        <p className="mb-6 text-[15px] text-black dark:text-white">
          Ves los precios de la lista <strong>{lista}</strong>.
        </p>
      )}
      <div className="flex flex-col gap-3">
        <Link to="/productos" className="cr-btn-primary w-full">
          Ver productos con mis precios
          <IconoFlecha className="h-4 w-4" />
        </Link>
        <Link to="/cuenta" className="cr-btn-glass w-full">
          Mi cuenta
        </Link>
      </div>
    </Marco>
  )
}

/* ------------------------------------------------------------ /cuenta/activar?token= */

export function Activar() {
  usePagina({ titulo: 'Activar tu cuenta', indexar: false })
  const { activar } = useCuenta()
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const enlace = useEnlace(token, 'INVITE')
  const nueva = useContrasenaNueva({ autoFocus: true })
  const { enviando, error, enviar } = useEnvio()
  const [activa, setActiva] = useState(null)

  if (activa) return <Bienvenida cuenta={activa} />
  if (enlace.invalido) {
    return (
      <EnlaceInvalido
        titulo="El enlace ya no sirve"
        texto="Venció (dura 72 horas), ya se usó o está incompleto. Si ya elegiste tu contraseña, ingresá con tu usuario. Si no, pedile a tu vendedor una invitación nueva."
      />
    )
  }

  async function onSubmit(event) {
    event.preventDefault()
    if (!nueva.validar()) return
    const cuenta = await enviar(() => activar(token, nueva.password))
    if (cuenta) setActiva(cuenta)
  }

  const info = enlace.info
  return (
    <Marco
      migas={[{ label: 'Activar cuenta' }]}
      titulo={info ? `Hola, ${saludo(info.name)}` : 'Activar tu cuenta'}
      bajada="Elegí tu contraseña y quedás adentro de la tienda."
    >
      {enlace.cargando ? (
        <Cargando />
      ) : (
        <>
          {enlace.error && <AvisoError className="mb-5">{enlace.error}</AvisoError>}
          {info && (info.loginName || info.username) && (
            <TarjetaUsuario
              usuario={info.loginName || info.username}
              nota={info.loginName && info.username ? `También podés entrar con tu CUIT/DNI (${info.username}) o tu correo.` : 'También podés entrar con tu correo.'}
            />
          )}
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
            {/* El usuario va en un campo oculto para que el navegador guarde el par usuario/contraseña */}
            <input type="text" name="username" autoComplete="username" value={info?.loginName || info?.username || ''} readOnly hidden />
            {nueva.campos}
            <AvisoError>{error}</AvisoError>
            <Enviar enviando={enviando} textoEnviando="Activando…">
              Activar y entrar
            </Enviar>
          </form>
        </>
      )}
    </Marco>
  )
}

/* ------------------------------------------------------------ /cuenta/activar-codigo */

/* XXXX-XXXX en mayusculas mientras se escribe */
function formatoCodigo(valor) {
  const limpio = valor.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
  return limpio.length > 4 ? `${limpio.slice(0, 4)}-${limpio.slice(4)}` : limpio
}

export function ActivarCodigo() {
  usePagina({ titulo: 'Activar con código', indexar: false })
  const { activarConCodigo } = useCuenta()
  const [login, setLogin] = useState('')
  const [code, setCode] = useState('')
  const [email, setEmail] = useState('')
  const [errores, setErrores] = useState({})
  const [activa, setActiva] = useState(null)
  const nueva = useContrasenaNueva()
  const { enviando, error, enviar } = useEnvio()

  if (activa) return <Bienvenida cuenta={activa} />

  async function onSubmit(event) {
    event.preventDefault()
    const e = {}
    if (!/^\d{7,11}$/.test(login.replace(/\D/g, '')) || /[^\d\s.-]/.test(login)) e.login = 'Indicá tu CUIT o DNI.'
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) e.code = 'El código tiene el formato XXXX-XXXX.'
    if (!EMAIL_RE.test(email.trim())) e.email = 'Revisá el correo (ejemplo: nombre@dominio.com).'
    setErrores(e)
    const okNueva = nueva.validar()
    if (Object.keys(e).length || !okNueva) return
    const cuenta = await enviar(() => activarConCodigo({ login: login.trim(), code, email: email.trim(), password: nueva.password }))
    if (cuenta) setActiva(cuenta)
  }

  return (
    <Marco migas={[{ label: 'Ingresar', to: '/cuenta/ingresar' }, { label: 'Activar con código' }]} titulo="Activar con código" bajada="Con el código que te dio tu vendedor (vale 48 horas y una sola vez).">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <Campo id="login" label="CUIT o DNI" error={errores.login} ayuda="Con o sin guiones.">
          <input id="login" name="login" autoComplete="username" inputMode="numeric" value={login} onChange={(e) => setLogin(e.target.value)} className="cr-field text-base" aria-invalid={!!errores.login} />
        </Campo>
        <Campo id="code" label="Código de activación" error={errores.code}>
          <input
            id="code"
            name="code"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="XXXX-XXXX"
            value={code}
            onChange={(e) => setCode(formatoCodigo(e.target.value))}
            className="cr-field num text-base tracking-[0.2em]"
            aria-invalid={!!errores.code}
          />
        </Campo>
        <Campo id="email" label="Correo electrónico" error={errores.email} ayuda="Queda como el de tu cuenta, para recuperar la contraseña.">
          <input id="email" name="email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className="cr-field text-base" aria-invalid={!!errores.email} />
        </Campo>
        {nueva.campos}
        <AvisoError>{error}</AvisoError>
        <Enviar enviando={enviando} textoEnviando="Activando…">
          Activar y entrar
        </Enviar>
      </form>
      <p className="mt-6 text-sm">
        <Link to="/cuenta/ingresar" className="cr-link font-semibold">
          ¿Ya activaste tu cuenta? Ingresar
        </Link>
      </p>
    </Marco>
  )
}

/* ------------------------------------------------------------ /cuenta/registrarse */

function Pasos({ actual }) {
  const pasos = ['Tu correo', 'Tus datos']
  return (
    <ol className="mb-6 flex items-center gap-3 text-sm" aria-label="Pasos">
      {pasos.map((p, i) => {
        const n = i + 1
        const hecho = n < actual
        const activo = n === actual
        return (
          <li key={p} className="flex items-center gap-2" aria-current={activo ? 'step' : undefined}>
            <span
              className={`inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-xs font-bold ${
                hecho || activo ? 'bg-cr-blue text-white' : 'border border-black/40 text-black/70 dark:border-white/40 dark:text-white/75'
              }`}
            >
              {hecho ? <IconoCheck className="h-3.5 w-3.5" /> : n}
            </span>
            <span className={activo ? 'font-semibold text-black dark:text-white' : 'cr-muted'}>{p}</span>
            {n < pasos.length && <span className="h-px w-8 bg-black/25 dark:bg-white/25" aria-hidden="true" />}
          </li>
        )
      })}
    </ol>
  )
}

const RESPUESTA_REGISTRO =
  'Si podés crear una cuenta con ese correo, te enviamos un código de 6 números (vale 15 minutos). Si ya tenés una cuenta, te enviamos tu usuario.'

export function Registrarse() {
  usePagina({ titulo: 'Crear cuenta', indexar: false })
  const { cuenta, registrar } = useCuenta()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [code, setCode] = useState('')
  const [taxId, setTaxId] = useState('')
  const [name, setName] = useState('')
  const [errores, setErrores] = useState({})
  const [reenviado, setReenviado] = useState(false)
  const nueva = useContrasenaNueva()
  const paso1 = useEnvio()
  const paso2 = useEnvio()

  if (cuenta && !paso2.enviando) return <Navigate to="/cuenta" replace />

  /* Paso 1: 202 siempre, exista o no una cuenta con ese correo */
  async function pedirCodigo(event) {
    event?.preventDefault()
    const limpio = email.trim()
    if (!EMAIL_RE.test(limpio)) {
      setErrores({ email: 'Revisá el correo (ejemplo: nombre@dominio.com).' })
      return
    }
    setErrores({})
    const ok = await paso1.enviar(async () => {
      await pedir('auth/register/start', { cuerpo: { email: limpio } })
      return true
    })
    if (ok) {
      paso2.limpiar()
      setReenviado(enviado)
      setEnviado(true)
    }
  }

  async function crear(event) {
    event.preventDefault()
    const e = {}
    if (!/^\d{6}$/.test(code)) e.code = 'El código son 6 números.'
    const digitos = taxId.replace(/\D/g, '')
    if (/[^\d\s.-]/.test(taxId) || !(digitos.length === 11 || (digitos.length >= 7 && digitos.length <= 8))) {
      e.taxId = 'Indicá tu CUIT (11 números) o tu DNI (7 u 8 números).'
    }
    if (name.trim().length < 2) e.name = 'Indicá tu nombre o razón social.'
    setErrores(e)
    const okNueva = nueva.validar()
    if (Object.keys(e).length || !okNueva) return
    const creada = await paso2.enviar(() => registrar({ email: email.trim(), code, taxId: digitos, name: name.trim(), password: nueva.password }))
    if (creada) {
      const aviso =
        creada.link === 'LINKED' && creada.priceTier !== 'GREMIO'
          ? `Tu cuenta quedó creada. Ya ves los precios de tu lista ${LISTAS[creada.priceTier] || creada.priceTier}.`
          : 'Tu cuenta quedó creada.'
      navigate('/cuenta', { replace: true, state: { aviso } })
    }
  }

  return (
    <Marco
      migas={[{ label: 'Ingresar', to: '/cuenta/ingresar' }, { label: 'Crear cuenta' }]}
      titulo="Crear cuenta"
      bajada="Si ya sos cliente de Control Red, la cuenta se vincula a tu ficha y ves los precios de tu lista."
    >
      <Pasos actual={enviado ? 2 : 1} />
      <form onSubmit={pedirCodigo} noValidate className="flex flex-col gap-5">
        <Campo id="email" label="Correo electrónico" error={errores.email}>
          <div className="flex gap-2">
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              value={email}
              readOnly={enviado}
              onChange={(e) => setEmail(e.target.value)}
              className={`cr-field text-base ${enviado ? 'opacity-75' : ''}`}
              aria-invalid={!!errores.email}
            />
            {enviado && (
              <button
                type="button"
                onClick={() => {
                  setEnviado(false)
                  setCode('')
                  setReenviado(false)
                }}
                className="cr-btn-glass flex-none px-4 text-sm"
              >
                Cambiar
              </button>
            )}
          </div>
        </Campo>
        {!enviado && (
          <>
            <AvisoError>{paso1.error}</AvisoError>
            <Enviar enviando={paso1.enviando} textoEnviando="Enviando…">
              Enviarme el código
            </Enviar>
          </>
        )}
      </form>

      {enviado && (
        <>
          <div className="mt-5">
            <Aviso>{RESPUESTA_REGISTRO}</Aviso>
          </div>
          <form onSubmit={crear} noValidate className="flex flex-col gap-5">
            <Campo id="code" label="Código del correo" error={errores.code}>
              <input
                id="code"
                name="code"
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="cr-field num text-base tracking-[0.3em]"
                aria-invalid={!!errores.code}
              />
            </Campo>
            <Campo id="taxId" label="CUIT o DNI" error={errores.taxId} ayuda="Con o sin guiones.">
              <input id="taxId" name="taxId" inputMode="numeric" value={taxId} onChange={(e) => setTaxId(e.target.value)} className="cr-field text-base" aria-invalid={!!errores.taxId} />
            </Campo>
            <Campo id="name" label="Nombre y apellido o razón social" error={errores.name}>
              <input id="name" name="name" autoComplete="organization" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className="cr-field text-base" aria-invalid={!!errores.name} />
            </Campo>
            {nueva.campos}
            <AvisoError>{paso2.error || paso1.error}</AvisoError>
            <Enviar enviando={paso2.enviando} textoEnviando="Creando cuenta…">
              Crear cuenta
            </Enviar>
          </form>
          <button type="button" onClick={() => pedirCodigo()} disabled={paso1.enviando} className="cr-link mt-4 cursor-pointer text-sm font-semibold disabled:opacity-60">
            {paso1.enviando ? 'Enviando…' : reenviado ? 'Código reenviado. Reenviar otra vez' : '¿No llegó? Reenviar el código'}
          </button>
        </>
      )}

      <p className="mt-6 border-t cr-hairline pt-5 text-sm">
        <Link to="/cuenta/ingresar" className="cr-link font-semibold">
          ¿Ya tenés cuenta? Ingresar
        </Link>
      </p>
    </Marco>
  )
}

/* ------------------------------------------------------------ /cuenta/olvide */

export function Olvide() {
  usePagina({ titulo: 'Recuperar el acceso', indexar: false })
  const [modo, setModo] = useState('contrasena')
  const [valor, setValor] = useState('')
  const [errorCampo, setErrorCampo] = useState('')
  const [listo, setListo] = useState(false)
  const { enviando, error, enviar } = useEnvio()
  const contrasena = modo === 'contrasena'

  function cambiarModo() {
    setModo(contrasena ? 'usuario' : 'contrasena')
    setValor('')
    setErrorCampo('')
  }

  async function onSubmit(event) {
    event.preventDefault()
    const v = valor.trim()
    const e = contrasena ? (v ? '' : 'Indicá tu usuario, CUIT/DNI o correo.') : EMAIL_RE.test(v) ? '' : 'Revisá el correo (ejemplo: nombre@dominio.com).'
    setErrorCampo(e)
    if (e) return
    /* 202 siempre: se muestra lo mismo exista o no la cuenta */
    const ok = await enviar(async () => {
      await pedir(contrasena ? 'auth/forgot-password' : 'auth/forgot-username', { cuerpo: contrasena ? { login: v } : { email: v } })
      return true
    })
    if (ok) setListo(true)
  }

  if (listo) {
    return (
      <Marco
        migas={[{ label: 'Ingresar', to: '/cuenta/ingresar' }, { label: 'Revisá tu correo' }]}
        titulo="Revisá tu correo"
        bajada={contrasena ? 'Si los datos corresponden a una cuenta con correo, te enviamos un enlace para elegir una contraseña nueva. Vence a los 30 minutos.' : 'Si ese correo es el de una cuenta, te enviamos tu usuario.'}
      >
        <p className="cr-muted mb-6 text-sm">¿No llega? Revisá la carpeta de correo no deseado. Si tu cuenta no tiene correo, tu vendedor te genera una contraseña nueva.</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link to="/cuenta/ingresar" className="cr-btn-primary flex-1">
            Volver a ingresar
          </Link>
          <a href={enlaceConsulta('asesor')} target="_blank" rel="noopener noreferrer" className="cr-btn-glass flex-1">
            <IconoWhatsapp className="h-4 w-4" />
            Hablar con ventas
          </a>
        </div>
      </Marco>
    )
  }

  return (
    <Marco
      migas={[{ label: 'Ingresar', to: '/cuenta/ingresar' }, { label: 'Recuperar el acceso' }]}
      titulo={contrasena ? '¿Olvidaste tu contraseña?' : '¿Olvidaste tu usuario?'}
      bajada={contrasena ? 'Te enviamos un enlace al correo de tu cuenta para elegir una nueva.' : 'Te enviamos tu usuario al correo de tu cuenta.'}
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <Campo id="olvide" label={contrasena ? 'Usuario, CUIT/DNI o correo' : 'Correo electrónico'} error={errorCampo}>
          <input
            key={modo}
            id="olvide"
            name="olvide"
            type={contrasena ? 'text' : 'email'}
            autoComplete={contrasena ? 'username' : 'email'}
            inputMode={contrasena ? undefined : 'email'}
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            className="cr-field text-base"
            aria-invalid={!!errorCampo}
          />
        </Campo>
        <AvisoError>{error}</AvisoError>
        <Enviar enviando={enviando} textoEnviando="Enviando…">
          {contrasena ? 'Enviarme el enlace' : 'Enviarme mi usuario'}
        </Enviar>
      </form>
      <div className="mt-6 flex flex-col gap-2 border-t cr-hairline pt-5 text-sm">
        <button type="button" onClick={cambiarModo} className="cr-link cursor-pointer self-start font-semibold">
          {contrasena ? '¿No te acordás tu usuario?' : '¿Te acordás tu usuario? Restablecé la contraseña'}
        </button>
        <Link to="/cuenta/ingresar" className="cr-link self-start">
          Volver a ingresar
        </Link>
      </div>
    </Marco>
  )
}

/* ------------------------------------------------------------ /cuenta/restablecer?token= */

export function Restablecer() {
  usePagina({ titulo: 'Contraseña nueva', indexar: false })
  const { restablecer } = useCuenta()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const enlace = useEnlace(token, 'PASSWORD_RESET')
  const nueva = useContrasenaNueva({ autoFocus: true })
  const { enviando, error, enviar } = useEnvio()

  if (enlace.invalido) {
    return (
      <EnlaceInvalido
        titulo="El enlace ya no sirve"
        texto="Venció (dura 30 minutos), ya se usó o está incompleto. Pedí uno nuevo."
        accion={
          <Link to="/cuenta/olvide" className="cr-btn-primary">
            Pedir otro enlace
          </Link>
        }
      />
    )
  }

  const info = enlace.info
  const usuario = info?.loginName || info?.username || ''

  async function onSubmit(event) {
    event.preventDefault()
    if (!nueva.validar()) return
    const ok = await enviar(async () => {
      await restablecer(token, nueva.password)
      return true
    })
    if (ok) navigate('/cuenta/ingresar', { replace: true, state: { aviso: 'Tu contraseña se actualizó. Ingresá con la nueva.', login: usuario } })
  }

  return (
    <Marco
      migas={[{ label: 'Contraseña nueva' }]}
      titulo={info ? `Hola, ${saludo(info.name)}` : 'Contraseña nueva'}
      bajada="Elegí una contraseña nueva. Al guardarla se cierran las sesiones abiertas en otros dispositivos."
    >
      {enlace.cargando ? (
        <Cargando />
      ) : (
        <>
          {enlace.error && <AvisoError className="mb-5">{enlace.error}</AvisoError>}
          {usuario && <TarjetaUsuario usuario={usuario} />}
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
            <input type="text" name="username" autoComplete="username" value={usuario} readOnly hidden />
            {nueva.campos}
            <AvisoError>{error}</AvisoError>
            <Enviar enviando={enviando} textoEnviando="Guardando…">
              Guardar contraseña
            </Enviar>
          </form>
        </>
      )}
    </Marco>
  )
}

/* ------------------------------------------------------------ /cuenta */

function CambiarContrasena({ onListo }) {
  const { cambiarContrasena } = useCuenta()
  const [actual, setActual] = useState('')
  const [errorActual, setErrorActual] = useState('')
  const nueva = useContrasenaNueva()
  const { enviando, error, enviar } = useEnvio()

  async function onSubmit(event) {
    event.preventDefault()
    setErrorActual(actual ? '' : 'Indicá tu contraseña actual.')
    const okNueva = nueva.validar()
    if (!actual || !okNueva) return
    const ok = await enviar(async () => {
      await cambiarContrasena(actual, nueva.password)
      return true
    })
    if (ok) onListo()
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-5 flex flex-col gap-5">
      <CampoContrasena id="actual" label="Contraseña actual" autoComplete="current-password" autoFocus value={actual} onChange={setActual} error={errorActual} />
      {nueva.campos}
      <AvisoError>{error}</AvisoError>
      <Enviar enviando={enviando} textoEnviando="Guardando…">
        Guardar contraseña
      </Enviar>
    </form>
  )
}

function Dato({ titulo, children }) {
  return (
    <div className="flex flex-col gap-0.5 border-b cr-hairline py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <dt className="cr-muted text-sm">{titulo}</dt>
      <dd className="break-all text-[15px] font-semibold text-black dark:text-white">{children}</dd>
    </div>
  )
}

export function MiCuenta() {
  usePagina({ titulo: 'Mi cuenta', indexar: false })
  const { cuenta, salir } = useCuenta()
  const { state } = useLocation()
  const navigate = useNavigate()
  const [cambiando, setCambiando] = useState(false)
  const [cambiada, setCambiada] = useState(false)

  if (!cuenta) return <Navigate to="/cuenta/ingresar?volver=/cuenta" replace />

  /* Primero se sale de la pagina: si no, al quedar sin cuenta redirigiria a «Ingresar» */
  function onSalir() {
    navigate('/', { replace: true })
    salir()
  }

  const lista = cuenta.priceTier ? LISTAS[cuenta.priceTier] || cuenta.priceTier : null

  return (
    <Pagina>
      <Migas items={[{ label: 'Inicio', to: '/' }, { label: 'Mi cuenta' }]} />
      <div className="mx-auto max-w-3xl space-y-5">
        {state?.aviso && <Aviso>{state.aviso}</Aviso>}
        {cuenta.link === 'PENDING' && <Aviso info>{AVISO_PENDIENTE}</Aviso>}
        {cuenta.test === true && (
          <Placa tono="atencion" cabecera="cuenta de prueba" titulo="Los pedidos de esta cuenta no llegan a Ventas.">
            <p>Sirve para probar la tienda: el pedido se arma y se confirma, pero nadie lo procesa.</p>
          </Placa>
        )}

        <section className="cr-solido p-6 sm:p-8">
          <p className="cr-eyebrow mb-2">Mi cuenta</p>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <h1 className="text-onglass font-display text-2xl font-bold sm:text-3xl">{cuenta.name}</h1>
            {lista && <span className="inline-flex flex-none items-center rounded-[4px] bg-cr-blue px-3 py-1.5 text-sm font-bold text-white">Lista {lista}</span>}
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link to="/productos" className="cr-btn-primary flex-1">
              Ver productos con mis precios
              <IconoFlecha className="h-4 w-4" />
            </Link>
            <Link to="/carrito" className="cr-btn-glass flex-1">
              Ir al carrito
            </Link>
          </div>
        </section>

        <section className="cr-solido p-6 sm:p-8" aria-labelledby="datos-titulo">
          <h2 id="datos-titulo" className="text-onglass font-display text-lg font-bold">
            Cómo ingresás
          </h2>
          <dl className="mt-2">
            {/* `loginName` (usuario de la tienda) puede faltar con un ERP viejo */}
            {cuenta.loginName && (
              <Dato titulo="Usuario">
                <span className="font-mono">{cuenta.loginName}</span>
              </Dato>
            )}
            <Dato titulo="CUIT / DNI">{cuenta.username || 'Sin documento vinculado'}</Dato>
            <Dato titulo="Correo">{cuenta.email || 'Sin correo registrado'}</Dato>
          </dl>
          <p className="cr-muted mt-3 text-sm">Entrás con cualquiera de los tres. Para cambiar el correo o los datos de facturación, hablá con tu vendedor.</p>
        </section>

        <section className="cr-solido p-6 sm:p-8" aria-labelledby="seguridad-titulo">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="seguridad-titulo" className="text-onglass font-display text-lg font-bold">
                Contraseña
              </h2>
              <p className="cr-muted text-sm">Si tu vendedor te dio una contraseña, cambiala por una tuya.</p>
            </div>
            {!cambiando && (
              <button
                type="button"
                onClick={() => {
                  setCambiando(true)
                  setCambiada(false)
                }}
                className="cr-btn-glass flex-none"
                aria-expanded={cambiando}
                aria-controls="cambiar-contrasena"
              >
                Cambiar contraseña
              </button>
            )}
          </div>
          {cambiada && (
            <div className="mt-4">
              <Aviso>Tu contraseña se actualizó. Se cerraron las sesiones de los otros dispositivos.</Aviso>
            </div>
          )}
          {cambiando && (
            <div id="cambiar-contrasena">
              <CambiarContrasena
                onListo={() => {
                  setCambiando(false)
                  setCambiada(true)
                }}
              />
              <button type="button" onClick={() => setCambiando(false)} className="cr-link mt-3 cursor-pointer text-sm">
                Cancelar
              </button>
            </div>
          )}
        </section>

        <div className="text-right">
          <button type="button" onClick={onSalir} className="cr-link cursor-pointer text-sm font-semibold">
            Cerrar sesión
          </button>
        </div>
      </div>
    </Pagina>
  )
}
