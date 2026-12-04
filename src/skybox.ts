// src/skybox.ts: caja inversa centrada en la cámara para dibujar el cielo de fondo
// Usado por main.ts antes de renderizar la escena 3D

import { mat4, type ReadonlyMat4 } from 'gl-matrix';
import {
  CUBE_INDICES,
  CUBE_VERTICES,
  NORMAL_OFFSET_BYTES,
  STRIDE_BYTES,
  UV_OFFSET_BYTES,
} from './constants';
import { ATTRIB, LIGHTING, TEXTURE_2D, TEXTURE_UNIT, type FixedFunction } from './vendor/ff/ff';

const ESCALA_SKYBOX = 2;
const COLOR_BLANCO_SKYBOX: readonly [number, number, number, number] = [1, 1, 1, 1];

// Crea y devuelve los índices del cubo invertidos para ver las caras desde adentro
function crearIndicesInvertidos(): Uint16Array {
  const indicesInvertidos = new Uint16Array(CUBE_INDICES.length);
  for (let i = 0; i < CUBE_INDICES.length; i += 3) {
    indicesInvertidos[i] = CUBE_INDICES[i];
    indicesInvertidos[i + 1] = CUBE_INDICES[i + 2];
    indicesInvertidos[i + 2] = CUBE_INDICES[i + 1];
  }
  return indicesInvertidos;
}

// Skybox representa el fondo envolvente del cielo dibujado alrededor de la cámara activa
export class Skybox {
  private vao: WebGLVertexArrayObject;
  private numIndices: number;
  private textura: WebGLTexture;
  private matrizModelo: mat4;

  // Inicializa los búferes, el VAO y la matriz de escala segura del skybox
  constructor(gl: WebGL2RenderingContext, textura: WebGLTexture) {
    this.textura = textura;
    this.matrizModelo = mat4.fromScaling(mat4.create(), [
      ESCALA_SKYBOX,
      ESCALA_SKYBOX,
      ESCALA_SKYBOX,
    ]);

    const indicesInvertidos = crearIndicesInvertidos();
    this.numIndices = indicesInvertidos.length;

    const bufferVertices = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferVertices);
    gl.bufferData(gl.ARRAY_BUFFER, CUBE_VERTICES, gl.STATIC_DRAW);

    const bufferIndices = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufferIndices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indicesInvertidos, gl.STATIC_DRAW);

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

    this.vao = vao;
  }

  // Dibuja el skybox sin traslación de cámara y restaura el estado previo de WebGL
  dibujar(gl: WebGL2RenderingContext, ff: FixedFunction, matrizVista: ReadonlyMat4): void {
    const vistaSkybox = mat4.clone(matrizVista);
    vistaSkybox[12] = 0;
    vistaSkybox[13] = 0;
    vistaSkybox[14] = 0;

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    ff.disable(LIGHTING);
    ff.setColor(COLOR_BLANCO_SKYBOX);
    ff.setViewMatrix(vistaSkybox);
    ff.setModelMatrix(this.matrizModelo);
    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, this.textura);
    ff.enable(TEXTURE_2D);

    gl.bindVertexArray(this.vao);
    ff.drawElements(gl.TRIANGLES, this.numIndices, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);

    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
    ff.enable(LIGHTING);
    ff.disable(TEXTURE_2D);
    ff.setViewMatrix(matrizVista);
  }
}
