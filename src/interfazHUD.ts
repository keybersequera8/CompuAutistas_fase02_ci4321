// src/interfazHUD.ts: construye y renderiza el HUD 2D ortográfico mediante Camera Stacking y un árbol n-ario propio

import { mat4, type ReadonlyMat4 } from 'gl-matrix';
import { TipoCamara, type EstadoCamaraHUD } from './camara';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  HUD_CAMARA_ALTO,
  HUD_CAMARA_ANCHO,
  HUD_CAMARA_X,
  HUD_CAMARA_Y,
  HUD_FUERZA_ALTO,
  HUD_FUERZA_ANCHO,
  HUD_FUERZA_X,
  HUD_FUERZA_Y,
  HUD_MIRA_ALTO,
  HUD_MIRA_ANCHO,
} from './constants';
import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import { crearTexturasHUD, type TexturasHUD } from './texturas';
import {
  ATTRIB,
  LIGHTING,
  TEXTURE_2D,
  type Color,
  type FixedFunction,
} from './vendor/ff/ff';

// Color blanco neutro exigido por FF v1.2 al modular texturas sin iluminación
const COLOR_NEUTRO_HUD: Color = [1, 1, 1, 1];

// Construye un quad 2D unitario centrado con coordenadas UV para nodos del HUD
function crearGeometriaQuadHUD(gl: WebGL2RenderingContext): GeometriaNodo {
  // Vértices intercalados (x, y, z, u, v) con UV (0, 0) abajo a la izquierda
  const vertices = new Float32Array([
    -0.5, -0.5, 0, 0, 0,
    0.5, -0.5, 0, 1, 0,
    0.5, 0.5, 0, 1, 1,
    -0.5, 0.5, 0, 0, 1,
  ]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);

  const bufferVertices = gl.createBuffer();
  const bufferIndices = gl.createBuffer();
  const vao = gl.createVertexArray();
  if (!bufferVertices || !bufferIndices || !vao) {
    throw new Error('No se pudieron crear los recursos WebGL2 del quad HUD.');
  }

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, bufferVertices);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

  const strideBytes = 5 * 4;
  const offsetUvBytes = 3 * 4;
  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, strideBytes, 0);
  gl.enableVertexAttribArray(ATTRIB.UV);
  gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, strideBytes, offsetUvBytes);

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufferIndices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  return {
    vao,
    numIndices: indices.length,
    modo: gl.TRIANGLES,
    tipoIndice: gl.UNSIGNED_SHORT,
    offset: 0,
  };
}

// InterfazHUD administra el árbol 2D, las texturas y el pase ortográfico superpuesto sobre la escena 3D
export class InterfazHUD {
  private texturas: TexturasHUD;
  private raizHUD: NodoEscena;
  private nodoCamara: NodoEscena;
  private nodoFuerza: NodoEscena;
  private nodoMira: NodoEscena;
  private proyeccionOrtografica: mat4;
  private vistaIdentidad: mat4;

  // Inicializa las texturas, la proyección ortográfica y los nodos iniciales del HUD
  constructor(gl: WebGL2RenderingContext) {
    this.texturas = crearTexturasHUD(gl);
    const geometriaQuad = crearGeometriaQuadHUD(gl);

    this.proyeccionOrtografica = mat4.ortho(
      mat4.create(),
      0,
      CANVAS_WIDTH,
      0,
      CANVAS_HEIGHT,
      -1,
      1,
    );
    this.vistaIdentidad = mat4.create();

    this.raizHUD = new NodoEscena('raizHUD');

    // Convierte la posición superior izquierda a centro del quad en proyección con Y hacia arriba
    this.nodoCamara = new NodoEscena('hudCamara', geometriaQuad);
    this.nodoCamara.establecerPosicion(
      HUD_CAMARA_X + HUD_CAMARA_ANCHO / 2,
      CANVAS_HEIGHT - HUD_CAMARA_Y - HUD_CAMARA_ALTO / 2,
      0,
    );
    this.nodoCamara.establecerEscala(HUD_CAMARA_ANCHO, HUD_CAMARA_ALTO, 1);
    this.nodoCamara.textura = this.texturas.camaraTercera;
    this.raizHUD.agregarHijo(this.nodoCamara);

    // Posiciona la mira en el centro exacto de la pantalla, oculta inicialmente
    this.nodoMira = new NodoEscena('hudMira', geometriaQuad);
    this.nodoMira.establecerPosicion(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, 0);
    this.nodoMira.establecerEscala(HUD_MIRA_ANCHO, HUD_MIRA_ALTO, 1);
    this.nodoMira.textura = this.texturas.mira;
    this.nodoMira.visible = false;
    this.raizHUD.agregarHijo(this.nodoMira);

    // Posiciona el indicador de fuerza en la esquina superior derecha
    this.nodoFuerza = new NodoEscena('hudFuerza', geometriaQuad);
    this.nodoFuerza.establecerPosicion(
      HUD_FUERZA_X + HUD_FUERZA_ANCHO / 2,
      CANVAS_HEIGHT - HUD_FUERZA_Y - HUD_FUERZA_ALTO / 2,
      0,
    );
    this.nodoFuerza.establecerEscala(HUD_FUERZA_ANCHO, HUD_FUERZA_ALTO, 1);
    this.nodoFuerza.textura = this.texturas.fuerza1;
    this.raizHUD.agregarHijo(this.nodoFuerza);

    this.raizHUD.actualizarMatricesMundo();
  }

  // Sincroniza la textura de cámara, la visibilidad de la mira y las matrices del HUD
  actualizar(estadoCamara: EstadoCamaraHUD): void {
    if (estadoCamara.tipo === TipoCamara.TerceraPersona) {
      this.nodoCamara.textura = this.texturas.camaraTercera;
    } else if (estadoCamara.tipo === TipoCamara.Cenital) {
      this.nodoCamara.textura = this.texturas.camaraCenital;
    } else {
      this.nodoCamara.textura = this.texturas.camaraPrimera;
    }

    this.nodoMira.visible = estadoCamara.mostrarMira;
    this.raizHUD.actualizarMatricesMundo();
  }

  // Actualiza la textura del indicador de fuerza según el nivel con respaldo seguro
  actualizarFuerza(nivel: number): void {
    if (nivel <= 1) {
      this.nodoFuerza.textura = this.texturas.fuerza1;
    } else if (nivel === 2) {
      this.nodoFuerza.textura = this.texturas.fuerza2;
    } else {
      this.nodoFuerza.textura = this.texturas.fuerza3;
    }
  }

  // Dibuja el HUD sobre el búfer 3D actual y restaura el estado de renderizado 3D
  renderizar(
    gl: WebGL2RenderingContext,
    ff: FixedFunction,
    proyeccionPerspectiva: ReadonlyMat4,
  ): void {
    // Conserva el color 3D previo, desactiva profundidad e iluminación
    gl.disable(gl.DEPTH_TEST);
    ff.disable(LIGHTING);

    // Activa mezcla alfa estándar para transparencias del HUD
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Configura proyección ortográfica, vista identidad y color neutro
    ff.setProjectionMatrix(this.proyeccionOrtografica);
    ff.setViewMatrix(this.vistaIdentidad);
    ff.setColor(COLOR_NEUTRO_HUD);

    // Renderiza el árbol 2D completo del HUD
    this.raizHUD.renderizar(gl, ff);

    // Restaura exactamente el estado WebGL y FF para el siguiente pase 3D
    ff.disable(TEXTURE_2D);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    ff.enable(LIGHTING);
    ff.setProjectionMatrix(proyeccionPerspectiva);
  }
}
