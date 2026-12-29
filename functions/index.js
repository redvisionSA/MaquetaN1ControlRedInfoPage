/** GET / — el inicio con su texto y sus preguntas en el HTML (ver functions/_seo.js). */
import { PREGUNTAS } from '../src/datos/preguntas.js'
import { paginaFija, servirFija } from './_seo.js'

const PAGINA = {
  ruta: '/',
  titulo: 'Cámaras de Seguridad y CCTV Hikvision | Control Red CABA',
  descripcion:
    'Tienda de seguridad electrónica en CABA: cámaras IP, DVR/NVR Hikvision, control de acceso, alarmas y automatización. Envíos a todo el país y retiro en Flores.',
  h1: 'Control Red: cámaras de seguridad y CCTV Hikvision en CABA',
  parrafos: [
    'Tecnología importada, soluciones a medida. Distribuidor argentino de seguridad electrónica: cámaras IP, DVR y NVR, control de acceso, alarmas y automatización.',
    'Venta mayorista y minorista, tienda en línea, envíos a todo el país y local en Av. Gaona 3565, Flores.',
  ],
  preguntas: PREGUNTAS,
  enlaces: [['/productos', 'Ver todos los productos']],
}

export const onRequestGet = (context) => servirFija(context, paginaFija(PAGINA))
