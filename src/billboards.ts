// src/billboards.ts: sistema de billboards cilíndricos para arbustos con transparencia
// Usado por main.ts para orientar los arbustos hacia la cámara

import type { ReadonlyVec3 } from 'gl-matrix';
import {
  NORMAL_OFFSET_BYTES,
  STRIDE_BYTES,
  UV_OFFSET_BYTES,
  type DefinicionBillboard,
} from './constants';
import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import { ATTRIB, type FixedFunction } from './vendor/ff/ff';

const COLOR_BLANCO_BILLBOARD: readonly [number, number, number, number] = [1, 1, 1, 1];

// Vértices intercalados (x, y, z, nx, ny, nz, u, v) con base apoyada en y = 0
const QUAD_BILLBOARD_VERTICES = new Float32Array([
  -0.5, 0, 0, 0, 0, 1, 0, 0,
  0.5, 0, 0, 0, 0, 1, 1, 0,
  0.5, 1, 0, 0, 0, 1, 1, 1,
  -0.5, 1, 0, 0, 0, 1, 0, 1,
]);
const QUAD_BILLBOARD_INDICES = new Uint16Array([0, 1, 2, 0, 2, 3]);

// Crea y devuelve la geometría compartida del quad para los billboards
function crearGeometriaQuad(gl: WebGL2RenderingContext): GeometriaNodo {
  const bufferVertices = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, bufferVertices);
  gl.bufferData(gl.ARRAY_BUFFER, QUAD_BILLBOARD_VERTICES, gl.STATIC_DRAW);

  const bufferIndices = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufferIndices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, QUAD_BILLBOARD_INDICES, gl.STATIC_DRAW);

  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, bufferVertices);
  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, STRIDE_BYTES, 0);
  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(ATTRIB.NORMAL, 3, gl.FLOAT, false, STRIDE_BYTES, NORMAL_OFFSET_BYTES);
  gl.enableVertexAttribArray(ATTRIB.UV);
  gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, STRIDE_BYTES, UV_OFFSET_BYTES);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufferIndices);
  gl.bindVertexArray(null);

  return { vao, numIndices: QUAD_BILLBOARD_INDICES.length };
}

// SistemaBillboards administra los arbustos que rotan en Y hacia la cámara
export class SistemaBillboards {
  raizBillboards: NodoEscena;

  // Inicializa el nodo raíz y los hijos billboard sobre el suelo
  constructor(
    gl: WebGL2RenderingContext,
    definiciones: readonly DefinicionBillboard[],
    textura: WebGLTexture,
  ) {
    const geometriaQuad = crearGeometriaQuad(gl);
    this.raizBillboards = new NodoEscena('raizBillboards');

    for (const def of definiciones) {
      const nodo = new NodoEscena(def.id, geometriaQuad);
      nodo.establecerColor(COLOR_BLANCO_BILLBOARD);
      nodo.textura = textura;
      nodo.establecerPosicion(def.posicion[0], def.posicion[1], def.posicion[2]);
      nodo.establecerEscala(def.ancho, def.alto, 1);
      this.raizBillboards.agregarHijo(nodo);
    }
  }

  // Orienta los billboards en Y hacia la cámara y los ordena por distancia
  actualizar(posicionCamara: ReadonlyVec3): void {
    const camX = posicionCamara[0];
    const camY = posicionCamara[1];
    const camZ = posicionCamara[2];

    for (const nodo of this.raizBillboards.hijos) {
      const dx = camX - nodo.posicion[0];
      const dz = camZ - nodo.posicion[2];
      nodo.rotacion[0] = 0;
      nodo.rotacion[1] = Math.atan2(dx, dz);
      nodo.rotacion[2] = 0;
    }

    this.raizBillboards.hijos.sort((a, b) => {
      const daX = camX - a.posicion[0];
      const daY = camY - a.posicion[1];
      const daZ = camZ - a.posicion[2];
      const distA = daX * daX + daY * daY + daZ * daZ;

      const dbX = camX - b.posicion[0];
      const dbY = camY - b.posicion[1];
      const dbZ = camZ - b.posicion[2];
      const distB = dbX * dbX + dbY * dbY + dbZ * dbZ;

      return distB - distA;
    });

    this.raizBillboards.actualizarMatricesMundo();
  }

  // Dibuja los billboards con mezcla alfa sin escribir en el búfer de profundidad
  renderizar(gl: WebGL2RenderingContext, ff: FixedFunction): void {
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    this.raizBillboards.renderizar(gl, ff);

    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}
