import { Link } from 'react-router-dom'
import { usePagina } from './Pagina.jsx'
import { ALCANCE_IARED, AvisoRespaldo, BloqueIaredEnVivo, BotonIared, MarcaIared, PolvoIared, ServiciosIared, useFuenteIared } from '../componentes/Iared.jsx'
import { useIaredEnVivo } from '../datos/iaredEnVivo.js'
import IARED from '../datos/iared.js'

/**
 * /iared: la pagina que deriva los proyectos a IARED. Control Red no ofrece
 * proyectos ni puesta en marcha; aca solo se explica que resuelve IARED y se
 * deriva al interesado. Sin cifras, clientes ni plazos (no hay datos todavia).
 * /proyectos y /macroproyectos redirigen aca (App.jsx).
 *
 * Toda la pagina es `.iared-zona`: negro y oro, tipografias y logo del manual
 * de IARED, sin el azul de Control Red. La barra y el pie siguen siendo de la tienda.
 */

/* Por que confiar: solo lo que es cierto por como se organizan las marcas */
const CONFIANZA = [
  {
    titulo: 'Se dedica a proyectos',
    texto: 'Es su trabajo, no un agregado a una venta: el relevamiento, la ingeniería y la puesta en marcha son lo que hace.',
  },
  {
    titulo: 'Un solo interlocutor',
    texto: 'IARED te acompaña desde la primera visita hasta que el sistema queda funcionando.',
  },
  {
    titulo: 'Te la recomendamos nosotros',
    texto: 'Es a quien Control Red deriva los proyectos que nos piden.',
  },
]

const PASOS = [
  { n: '01', titulo: 'Contás qué necesitás', texto: 'Un lugar, qué querés cubrir y cualquier dato que ya tengas.' },
  { n: '02', titulo: 'IARED te contacta', texto: 'Para entender el caso y coordinar el relevamiento.' },
  { n: '03', titulo: 'Lo acuerdan entre ustedes', texto: 'Relevamiento, propuesta y condiciones los acordás directamente con IARED.' },
]

export default function Iared() {
  useFuenteIared()
  // 18/12: con la API de IARED en línea, «Qué resuelve» es el bloque que publica IARED.
  const enVivo = useIaredEnVivo()
  usePagina({
    titulo: 'Proyectos de seguridad electrónica con IARED',
    descripcion: `IARED, ${IARED.eslogan}: relevamiento, ingeniería, integración y puesta en marcha de proyectos de seguridad electrónica. Control Red te deriva.`,
  })

  return (
    <div className="iared-zona iared-negro">
      <section aria-labelledby="titulo-pagina-iared" className="iared-fondo iared-linea cr-iared-franja">
        <div className="container">
          <nav aria-label="Ruta" className="iared-miga">
            <Link to="/">Inicio</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Proyectos</span>
          </nav>
          <div className="iared-portada">
            <div>
              <MarcaIared grande />
              <h1 id="titulo-pagina-iared" className="iared-h1">
                Proyectos de seguridad electrónica, <span className="iared-oro">con IARED.</span>
              </h1>
              <p className="iared-bajada">
                En Control Red vendemos equipamiento. Si lo que necesitás es un proyecto completo, desde el relevamiento hasta la puesta en marcha,
                te derivamos a <strong className="iared-fuerte">IARED</strong>, que se dedica a proyectos e integración con inteligencia aplicada
                a la red.
              </p>
              <div className="iared-acciones">
                <BotonIared />
                <Link to="/productos" className="iared-cta-sec">
                  Solo necesito equipos
                </Link>
              </div>
              <AvisoRespaldo />
            </div>
            <PolvoIared />
          </div>
        </div>
      </section>

      {enVivo ? (
        <div className="cr-iared-franja">
          <div className="container">
            <BloqueIaredEnVivo />
          </div>
        </div>
      ) : (
        <section aria-labelledby="titulo-alcance" className="iared-negro cr-iared-franja">
          <div className="container">
            <div className="iared-encabezado">
              <p className="iared-etiqueta">Qué resuelve</p>
              <h2 id="titulo-alcance" className="iared-h2">
                Todo lo que va más allá de comprar el equipo
              </h2>
            </div>
            <ServiciosIared alcance={ALCANCE_IARED} />
          </div>
        </section>
      )}

      <section aria-labelledby="titulo-confianza" className="iared-marfil cr-iared-franja">
        <div className="container">
          <div className="iared-dos">
            <div>
              <p className="iared-etiqueta">Por qué IARED</p>
              <h2 id="titulo-confianza" className="iared-h2">
                Un proyecto necesita a alguien que se ocupe solo de eso
              </h2>
              <p className="iared-bajada">
                Separar la venta de equipos de los proyectos deja a cada uno en lo suyo.
              </p>
            </div>
            <ul className="iared-motivos">
              {CONFIANZA.map((c) => (
                <li key={c.titulo}>
                  <span className="iared-tilde" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                  </span>
                  <div>
                    <h3 className="iared-h3">{c.titulo}</h3>
                    <p className="iared-suave">{c.texto}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="titulo-pasos" className="iared-negro iared-cinta cr-iared-franja">
        <div className="container">
          <div className="iared-encabezado">
            <p className="iared-etiqueta">Cómo sigue</p>
            <h2 id="titulo-pasos" className="iared-h2">
              Cómo es el contacto
            </h2>
          </div>
          <ol className="iared-grilla iared-grilla--3 iared-pasos">
            {PASOS.map((p) => (
              <li key={p.n}>
                <span className="iared-paso" aria-hidden="true">
                  {p.n}
                </span>
                <h3 className="iared-h3">{p.titulo}</h3>
                <p className="iared-suave">{p.texto}</p>
              </li>
            ))}
          </ol>
          <div className="iared-cierre">
            <p>¿Listo para contar tu proyecto?</p>
            <BotonIared />
          </div>
        </div>
      </section>
    </div>
  )
}
