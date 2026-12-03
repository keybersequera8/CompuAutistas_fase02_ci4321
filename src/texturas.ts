// src/texturas.ts: carga texturas WebGL2 y genera respaldos RGBA para el HUD y la escena 3D.
// Usado por el HUD y la escena 3D para disponer de texturas sin depender de archivos externos.

import {
  COLUMNAS_ATLAS_DIGITOS,
  FILAS_ATLAS_DIGITOS,
  RUTAS_TEXTURAS_ESCENA,
  RUTAS_TEXTURAS_HUD,
} from './constants';
import { TEXTURE_UNIT } from './vendor/ff/ff';

// Estructura que almacena dimensiones y píxeles RGBA en memoria para una textura provisional
export interface DatosTexturaRGBA {
  ancho: number;
  alto: number;
  pixeles: Uint8Array;
}

// Modos de filtrado soportados para texturas 2D sin mipmaps
export type FiltroTextura = 'nearest' | 'linear';

// Modos de envoltura soportados en los ejes S y T de la textura
export type EnvolturaTextura = 'clamp' | 'repeat';

// Tupla RGBA de 8 bits por canal en el rango 0 a 255
type ColorRGBA8 = readonly [number, number, number, number];

// Conjunto de texturas WebGL2 listas para dibujar todos los elementos del HUD
export interface TexturasHUD {
  camaraTercera: WebGLTexture;
  camaraCenital: WebGLTexture;
  camaraPrimera: WebGLTexture;
  atlasDigitos: WebGLTexture;
  fuerza1: WebGLTexture;
  fuerza2: WebGLTexture;
  fuerza3: WebGLTexture;
  mira: WebGLTexture;
}

// Conjunto de texturas WebGL2 listas para los objetos 3D de la escena
export interface TexturasEscena {
  terreno: WebGLTexture;
  caja: WebGLTexture;
  pared: WebGLTexture;
  skybox: WebGLTexture;
  arbusto: WebGLTexture;
  tanqueNeutral: WebGLTexture;
}

const ANCHO_GLIFO = 5;
const ALTO_GLIFO = 7;

const COLOR_TRANSPARENTE: ColorRGBA8 = [0, 0, 0, 0];
const COLOR_BLANCO: ColorRGBA8 = [255, 255, 255, 255];

// Fuente bitmap 5x7 con dígitos y letras necesarias para las placas provisionales
const FUENTE_5X7: Record<string, readonly string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
};

// Configura envoltura y filtros de muestreo sin mipmaps en la textura enlazada
function configurarParametrosTextura(
  gl: WebGL2RenderingContext,
  filtro: FiltroTextura,
  envoltura: EnvolturaTextura = 'clamp',
): void {
  const modoFiltro = filtro === 'linear' ? gl.LINEAR : gl.NEAREST;
  const modoEnvoltura = envoltura === 'repeat' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, modoEnvoltura);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, modoEnvoltura);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, modoFiltro);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, modoFiltro);
}

// Crea un búfer RGBA relleno con un color uniforme inicial
function crearBuferRGBA(ancho: number, alto: number, colorFondo: ColorRGBA8): DatosTexturaRGBA {
  const pixeles = new Uint8Array(ancho * alto * 4);
  for (let i = 0; i < pixeles.length; i += 4) {
    pixeles[i] = colorFondo[0];
    pixeles[i + 1] = colorFondo[1];
    pixeles[i + 2] = colorFondo[2];
    pixeles[i + 3] = colorFondo[3];
  }
  return { ancho, alto, pixeles };
}

// Asigna un color RGBA en las coordenadas indicadas si están dentro del búfer
function pintarPixel(
  datos: DatosTexturaRGBA,
  x: number,
  y: number,
  color: ColorRGBA8,
): void {
  if (x < 0 || x >= datos.ancho || y < 0 || y >= datos.alto) {
    return;
  }
  const indice = (y * datos.ancho + x) * 4;
  datos.pixeles[indice] = color[0];
  datos.pixeles[indice + 1] = color[1];
  datos.pixeles[indice + 2] = color[2];
  datos.pixeles[indice + 3] = color[3];
}

// Rellena un rectángulo sólido dentro del búfer de píxeles
function pintarRectangulo(
  datos: DatosTexturaRGBA,
  xInicio: number,
  yInicio: number,
  ancho: number,
  alto: number,
  color: ColorRGBA8,
): void {
  for (let dy = 0; dy < alto; dy++) {
    for (let dx = 0; dx < ancho; dx++) {
      pintarPixel(datos, xInicio + dx, yInicio + dy, color);
    }
  }
}

// Dibuja un borde rectangular del grosor indicado en el perímetro de la textura
function dibujarBorde(datos: DatosTexturaRGBA, grosor: number, color: ColorRGBA8): void {
  pintarRectangulo(datos, 0, 0, datos.ancho, grosor, color);
  pintarRectangulo(datos, 0, datos.alto - grosor, datos.ancho, grosor, color);
  pintarRectangulo(datos, 0, 0, grosor, datos.alto, color);
  pintarRectangulo(datos, datos.ancho - grosor, 0, grosor, datos.alto, color);
}

// Dibuja un glifo 5x7 escalado en la posición indicada del búfer
function dibujarCaracter(
  datos: DatosTexturaRGBA,
  caracter: string,
  xInicio: number,
  yInicio: number,
  escala: number,
  color: ColorRGBA8,
): void {
  const glifo = FUENTE_5X7[caracter];
  if (!glifo) {
    return;
  }
  for (let fila = 0; fila < ALTO_GLIFO; fila++) {
    const patron = glifo[fila];
    for (let col = 0; col < ANCHO_GLIFO; col++) {
      if (patron[col] === '1') {
        pintarRectangulo(
          datos,
          xInicio + col * escala,
          yInicio + fila * escala,
          escala,
          escala,
          color,
        );
      }
    }
  }
}

// Dibuja una cadena centrada dentro del rectángulo indicado en el búfer
function dibujarTextoCentrado(
  datos: DatosTexturaRGBA,
  texto: string,
  rectX: number,
  rectY: number,
  rectAncho: number,
  rectAlto: number,
  escala: number,
  color: ColorRGBA8,
): void {
  if (texto.length === 0) {
    return;
  }
  const separacion = escala;
  const anchoTexto = texto.length * ANCHO_GLIFO * escala + (texto.length - 1) * separacion;
  const altoTexto = ALTO_GLIFO * escala;
  const inicioX = rectX + Math.floor((rectAncho - anchoTexto) / 2);
  const inicioY = rectY + Math.floor((rectAlto - altoTexto) / 2);

  for (let i = 0; i < texto.length; i++) {
    const xCaracter = inicioX + i * (ANCHO_GLIFO * escala + separacion);
    dibujarCaracter(datos, texto[i], xCaracter, inicioY, escala, color);
  }
}

// Crea de forma síncrona una textura WebGL2 con respaldo en memoria y carga opcional por URL
export function cargarTexturaDesdeURL(
  gl: WebGL2RenderingContext,
  url: string | null,
  texturaFallback: DatosTexturaRGBA,
  filtro: FiltroTextura = 'nearest',
  envoltura: EnvolturaTextura = 'clamp',
): WebGLTexture {
  const textura = gl.createTexture();
  if (!textura) {
    throw new Error('No se pudo crear la textura WebGL2.');
  }

  // Sube primero la textura provisional para usarla de inmediato sin esperar red
  gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, textura);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  configurarParametrosTextura(gl, filtro, envoltura);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    texturaFallback.ancho,
    texturaFallback.alto,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    texturaFallback.pixeles,
  );

  if (url === null || url.trim() === '') {
    return textura;
  }

  // Carga la imagen asíncronamente y reemplaza los píxeles si responde con éxito
  const imagen = new Image();
  imagen.onload = () => {
    if (imagen.naturalWidth === 0 || imagen.naturalHeight === 0) {
      return;
    }
    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    configurarParametrosTextura(gl, filtro, envoltura);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imagen);
  };
  imagen.onerror = () => {
    // Conserva el respaldo provisional en memoria si falla la descarga de la imagen
  };
  imagen.src = url;

  return textura;
}

// Genera el atlas RGBA con los dígitos del 0 al 9 sobre fondo transparente
export function generarAtlasDigitos(): DatosTexturaRGBA {
  const anchoCelda = 16;
  const altoCelda = 24;
  const ancho = COLUMNAS_ATLAS_DIGITOS * anchoCelda;
  const alto = FILAS_ATLAS_DIGITOS * altoCelda;
  const datos = crearBuferRGBA(ancho, alto, COLOR_TRANSPARENTE);

  for (let digito = 0; digito <= 9; digito++) {
    const columna = digito % COLUMNAS_ATLAS_DIGITOS;
    const fila = Math.floor(digito / COLUMNAS_ATLAS_DIGITOS);
    if (fila >= FILAS_ATLAS_DIGITOS) {
      break;
    }
    dibujarTextoCentrado(
      datos,
      String(digito),
      columna * anchoCelda,
      fila * altoCelda,
      anchoCelda,
      altoCelda,
      2,
      COLOR_BLANCO,
    );
  }

  return datos;
}

// Genera una textura RGBA transparente con una mira minimalista centrada y hueco central
export function generarTexturaMira(): DatosTexturaRGBA {
  const tamaño = 32;
  const datos = crearBuferRGBA(tamaño, tamaño, COLOR_TRANSPARENTE);
  const grosor = 2;
  const centro = 15;

  // Dibuja los cuatro brazos de la cruz dejando libre el centro
  pintarRectangulo(datos, centro, 4, grosor, 8, COLOR_BLANCO);
  pintarRectangulo(datos, centro, 20, grosor, 8, COLOR_BLANCO);
  pintarRectangulo(datos, 4, centro, 8, grosor, COLOR_BLANCO);
  pintarRectangulo(datos, 20, centro, 8, grosor, COLOR_BLANCO);

  return datos;
}

// Genera la placa provisional semitransparente para el modo de cámara indicado
export function generarPlacaCamara(etiqueta: '3P' | 'CEN' | '1P'): DatosTexturaRGBA {
  const ancho = 80;
  const alto = 28;
  const fondo: ColorRGBA8 = [20, 30, 45, 200];
  const borde: ColorRGBA8 = [180, 210, 240, 255];
  const datos = crearBuferRGBA(ancho, alto, fondo);

  dibujarBorde(datos, 2, borde);
  dibujarTextoCentrado(datos, etiqueta, 0, 0, ancho, alto, 2, COLOR_BLANCO);

  return datos;
}

// Genera la placa provisional con color diferenciado para el nivel de fuerza indicado
export function generarPlacaFuerza(nivel: 1 | 2 | 3): DatosTexturaRGBA {
  const ancho = 80;
  const alto = 28;
  const paletaPorNivel: Record<1 | 2 | 3, { fondo: ColorRGBA8; borde: ColorRGBA8 }> = {
    1: { fondo: [25, 95, 45, 210], borde: [110, 230, 130, 255] },
    2: { fondo: [135, 95, 15, 210], borde: [245, 205, 70, 255] },
    3: { fondo: [145, 30, 30, 210], borde: [250, 115, 115, 255] },
  };
  const paleta = paletaPorNivel[nivel];
  const datos = crearBuferRGBA(ancho, alto, paleta.fondo);

  dibujarBorde(datos, 2, paleta.borde);
  dibujarTextoCentrado(datos, `F${nivel}`, 0, 0, ancho, alto, 2, COLOR_BLANCO);

  return datos;
}

// Crea y devuelve todas las texturas del HUD usando las rutas configuradas y respaldos en memoria
export function crearTexturasHUD(gl: WebGL2RenderingContext): TexturasHUD {
  return {
    camaraTercera: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.camaraTercera,
      generarPlacaCamara('3P'),
    ),
    camaraCenital: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.camaraCenital,
      generarPlacaCamara('CEN'),
    ),
    camaraPrimera: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.camaraPrimera,
      generarPlacaCamara('1P'),
    ),
    atlasDigitos: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.atlasDigitos,
      generarAtlasDigitos(),
    ),
    fuerza1: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.fuerza1,
      generarPlacaFuerza(1),
    ),
    fuerza2: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.fuerza2,
      generarPlacaFuerza(2),
    ),
    fuerza3: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.fuerza3,
      generarPlacaFuerza(3),
    ),
    mira: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.mira,
      generarTexturaMira(),
    ),
  };
}

// ----------------------------------------------------------------------------------------

// Genera una textura RGBA repetible de tierra marrón para el terreno
export function generarTexturaTerreno(): DatosTexturaRGBA {
  const tamaño = 64;
  const tierraBase: ColorRGBA8 = [132, 86, 48, 255];
  const tierraOscura: ColorRGBA8 = [108, 68, 36, 255];
  const tierraClara: ColorRGBA8 = [156, 106, 64, 255];
  const piedra: ColorRGBA8 = [92, 62, 38, 255];
  const datos = crearBuferRGBA(tamaño, tamaño, tierraBase);

  // Distribuye parches y piedritas en cuadrantes para suavizar la repetición
  pintarRectangulo(datos, 4, 6, 16, 10, tierraOscura);
  pintarRectangulo(datos, 36, 12, 18, 12, tierraClara);
  pintarRectangulo(datos, 14, 38, 20, 12, tierraClara);
  pintarRectangulo(datos, 44, 42, 14, 14, tierraOscura);
  pintarRectangulo(datos, 10, 22, 4, 4, piedra);
  pintarRectangulo(datos, 28, 8, 4, 3, piedra);
  pintarRectangulo(datos, 52, 28, 4, 4, piedra);
  pintarRectangulo(datos, 24, 52, 5, 3, piedra);

  return datos;
}

// Genera una textura RGBA de madera con tablones y marco para cajas
export function generarTexturaCaja(): DatosTexturaRGBA {
  const tamaño = 64;
  const maderaBase: ColorRGBA8 = [184, 130, 74, 255];
  const maderaClara: ColorRGBA8 = [202, 150, 92, 255];
  const maderaOscura: ColorRGBA8 = [120, 76, 36, 255];
  const datos = crearBuferRGBA(tamaño, tamaño, maderaBase);

  // Dibuja vetas horizontales y divisiones entre tablones
  pintarRectangulo(datos, 0, 8, tamaño, 6, maderaClara);
  pintarRectangulo(datos, 0, 34, tamaño, 6, maderaClara);
  pintarRectangulo(datos, 0, 20, tamaño, 2, maderaOscura);
  pintarRectangulo(datos, 0, 42, tamaño, 2, maderaOscura);

  // Agrega un marco doble en los bordes de la caja
  dibujarBorde(datos, 5, maderaOscura);
  dibujarBorde(datos, 2, [92, 56, 24, 255]);

  return datos;
}

// Genera una textura RGBA repetible de ladrillos rojos con mortero claro
export function generarTexturaPared(): DatosTexturaRGBA {
  const tamaño = 64;
  const mortero: ColorRGBA8 = [205, 198, 186, 255];
  const ladrilloClaro: ColorRGBA8 = [176, 68, 48, 255];
  const ladrilloOscuro: ColorRGBA8 = [150, 54, 38, 255];
  const datos = crearBuferRGBA(tamaño, tamaño, mortero);

  const altoFila = 16;
  const anchoLadrillo = 32;
  const junta = 2;

  // Dibuja cuatro filas de ladrillos intercaladas para permitir repetición continua
  for (let fila = 0; fila < 4; fila++) {
    const y = fila * altoFila + junta;
    const alto = altoFila - junta * 2;
    const desplazamiento = (fila % 2) * (anchoLadrillo / 2);

    for (let col = -1; col < 3; col++) {
      const x = col * anchoLadrillo + desplazamiento + junta;
      const color = (fila + col) % 2 === 0 ? ladrilloClaro : ladrilloOscuro;
      pintarRectangulo(datos, x, y, anchoLadrillo - junta * 2, alto, color);
    }
  }

  return datos;
}

// Genera una textura RGBA con degradado vertical azul para el skybox
export function generarTexturaSkybox(): DatosTexturaRGBA {
  const tamaño = 64;
  const datos = crearBuferRGBA(tamaño, tamaño, [135, 206, 235, 255]);

  // Interpola del azul intenso superior al azul claro del horizonte
  for (let y = 0; y < tamaño; y++) {
    const factor = y / (tamaño - 1);
    const r = Math.round(70 + (190 - 70) * factor);
    const g = Math.round(145 + (232 - 145) * factor);
    const b = Math.round(225 + (250 - 225) * factor);
    pintarRectangulo(datos, 0, y, tamaño, 1, [r, g, b, 255]);
  }

  return datos;
}

// Genera una textura RGBA de arbusto con fondo transparente para billboards
export function generarTexturaArbusto(): DatosTexturaRGBA {
  const tamaño = 64;
  // Usa RGB verde con alfa cero para evitar bordes oscuros al filtrar
  const fondoTransparente: ColorRGBA8 = [45, 110, 45, 0];
  const verdeOscuro: ColorRGBA8 = [34, 96, 36, 255];
  const verdeMedio: ColorRGBA8 = [56, 138, 52, 255];
  const verdeClaro: ColorRGBA8 = [88, 174, 72, 255];
  const tronco: ColorRGBA8 = [102, 66, 36, 255];
  const datos = crearBuferRGBA(tamaño, tamaño, fondoTransparente);

  // Construye el tronco inferior y la copa escalonada del arbusto
  pintarRectangulo(datos, 27, 50, 10, 12, tronco);
  pintarRectangulo(datos, 10, 26, 44, 26, verdeOscuro);
  pintarRectangulo(datos, 16, 16, 32, 32, verdeMedio);
  pintarRectangulo(datos, 22, 10, 20, 18, verdeClaro);
  pintarRectangulo(datos, 14, 24, 14, 14, verdeClaro);
  pintarRectangulo(datos, 36, 26, 14, 14, verdeClaro);

  return datos;
}

// Genera una textura RGBA metálica clara para modular el color del tanque
export function generarTexturaTanqueNeutral(): DatosTexturaRGBA {
  const tamaño = 64;
  const metalBase: ColorRGBA8 = [232, 236, 240, 255];
  const juntaPanel: ColorRGBA8 = [196, 202, 210, 255];
  const remache: ColorRGBA8 = [170, 178, 188, 255];
  const datos = crearBuferRGBA(tamaño, tamaño, metalBase);

  // Traza borde sutil, líneas de placa y remaches en las esquinas
  dibujarBorde(datos, 2, juntaPanel);
  pintarRectangulo(datos, 0, 31, tamaño, 2, juntaPanel);
  pintarRectangulo(datos, 31, 0, 2, tamaño, juntaPanel);
  pintarRectangulo(datos, 6, 6, 3, 3, remache);
  pintarRectangulo(datos, 55, 6, 3, 3, remache);
  pintarRectangulo(datos, 6, 55, 3, 3, remache);
  pintarRectangulo(datos, 55, 55, 3, 3, remache);

  return datos;
}

// Crea y devuelve todas las texturas 3D usando las rutas configuradas y respaldos
export function crearTexturasEscena(gl: WebGL2RenderingContext): TexturasEscena {
  return {
    terreno: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_ESCENA.terreno,
      generarTexturaTerreno(),
      'linear',
      'repeat',
    ),
    caja: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_ESCENA.caja,
      generarTexturaCaja(),
      'linear',
      'clamp',
    ),
    pared: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_ESCENA.pared,
      generarTexturaPared(),
      'linear',
      'repeat',
    ),
    skybox: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_ESCENA.skybox,
      generarTexturaSkybox(),
      'linear',
      'clamp',
    ),
    arbusto: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_ESCENA.arbusto,
      generarTexturaArbusto(),
      'linear',
      'clamp',
    ),
    tanqueNeutral: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_ESCENA.tanqueNeutral,
      generarTexturaTanqueNeutral(),
      'linear',
      'clamp',
    ),
  };
}
