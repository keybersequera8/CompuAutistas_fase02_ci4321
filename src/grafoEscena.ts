// src/grafoEscena.ts: pila de matrices y árbol de escena n-ario para WebGL2

import { mat3, mat4, vec3 } from 'gl-matrix';
import {
  LIGHTING,
  TEXTURE_2D,
  TEXTURE_UNIT,
  type Color,
  type FixedFunction,
  type MaterialParams,
} from './vendor/ff/ff';

// Matriz 3x3 reutilizable para evitar asignaciones de memoria durante el renderizado
const matrizNormal = mat3.create();
// Color blanco neutro para modular texturas sin alterar brillo ni opacidad
const COLOR_UNLIT_NEUTRO: Color = [1, 1, 1, 1];

// GeometriaNodo describe la malla WebGL asociada a un nodo dibujable
export interface GeometriaNodo {
  vao: WebGLVertexArrayObject;
  numIndices: number;
  modo?: GLenum;
  tipoIndice?: GLenum;
  offset?: number;
}

// PilaMatrices administra una pila de matrices 4x4 clonadas para transformaciones jerárquicas
export class PilaMatrices {
  private pila: mat4[];

  // Inicializa la pila con una matriz identidad como base
  constructor() {
    this.pila = [mat4.create()];
  }

  // Guarda una copia de la matriz en el tope para evitar mutaciones compartidas
  push(): void {
    this.pila.push(mat4.clone(this.tope()));
  }

  // Retira la matriz del tope asegurando que la pila nunca quede vacía
  pop(): void {
    if (this.pila.length > 1) {
      this.pila.pop();
    }
  }

  // Devuelve la matriz actual ubicada en la cima de la pila
  tope(): mat4 {
    return this.pila[this.pila.length - 1];
  }
}

// NodoEscena representa un nodo del árbol con transformaciones, geometría, material y textura opcionales
export class NodoEscena {
  nombre: string;
  hijos: NodoEscena[];
  posicion: vec3;
  rotacion: vec3;
  escala: vec3;
  visible: boolean;
  matrizMundo: mat4;
  geometria: GeometriaNodo | null;
  material: MaterialParams | null;
  // Textura WebGL opcional aplicada al dibujar este nodo
  textura: WebGLTexture | null = null;
  // Color directo opcional usado cuando la iluminación está desactivada
  colorUnlit: Color | null = null;

  // Inicializa el nodo en el origen con escala unitaria, visible y sin hijos
  constructor(
    nombre: string = '',
    geometria: GeometriaNodo | null = null,
    material: MaterialParams | null = null,
  ) {
    this.nombre = nombre;
    this.hijos = [];
    this.posicion = vec3.fromValues(0, 0, 0);
    this.rotacion = vec3.fromValues(0, 0, 0);
    this.escala = vec3.fromValues(1, 1, 1);
    this.visible = true;
    this.matrizMundo = mat4.create();
    this.geometria = geometria;
    this.material = material;
  }

  // Agrega un nodo hijo al final de la lista de hijos
  agregarHijo(hijo: NodoEscena): void {
    this.hijos.push(hijo);
  }

  // Elimina el nodo hijo indicado y devuelve si estaba presente en la lista
  eliminarHijo(hijo: NodoEscena): boolean {
    const indice = this.hijos.indexOf(hijo);
    if (indice === -1) {
      return false;
    }
    this.hijos.splice(indice, 1);
    return true;
  }

  // Establece la posición local del nodo en coordenadas 3D
  establecerPosicion(x: number, y: number, z: number): void {
    vec3.set(this.posicion, x, y, z);
  }

  // Establece la rotación local del nodo en radianes sobre cada eje
  establecerRotacion(rx: number, ry: number, rz: number): void {
    vec3.set(this.rotacion, rx, ry, rz);
  }

  // Establece la escala local del nodo en los tres ejes
  establecerEscala(sx: number, sy: number, sz: number): void {
    vec3.set(this.escala, sx, sy, sz);
  }

  // Asigna el color ambiente y difuso del material del nodo
  establecerColor(color: Color): void {
    this.material = {
      ambient: color,
      diffuse: color,
    };
  }

  // Recalcula las matrices de mundo del subárbol aplicando T·Ry·Rx·Rz·S en CPU
  actualizarMatricesMundo(pila?: PilaMatrices): void {
    const pilaActiva = pila ?? new PilaMatrices();
    pilaActiva.push();

    const actual = pilaActiva.tope();
    mat4.translate(actual, actual, this.posicion);
    mat4.rotateY(actual, actual, this.rotacion[1]);
    mat4.rotateX(actual, actual, this.rotacion[0]);
    mat4.rotateZ(actual, actual, this.rotacion[2]);
    mat4.scale(actual, actual, this.escala);
    mat4.copy(this.matrizMundo, actual);

    for (const hijo of this.hijos) {
      hijo.actualizarMatricesMundo(pilaActiva);
    }
    pilaActiva.pop();
  }

  // Dibuja el nodo si es visible y tiene geometría, recorriendo después sus hijos
  renderizar(gl: WebGL2RenderingContext, ff: FixedFunction): void {
    if (!this.visible) {
      return;
    }

    if (this.geometria !== null) {
      if (ff.isEnabled(LIGHTING)) {
        // Configura material, matriz de modelo y matriz normal antes de dibujar
        if (this.material !== null) {
          ff.setMaterial(this.material);
        }
        mat3.normalFromMat4(matrizNormal, this.matrizMundo);
        ff.setModelMatrix(this.matrizMundo);
        ff.setNormalMatrix(matrizNormal);
      } else {
        // Sube matriz de modelo y color directo para renderizado sin iluminación
        ff.setModelMatrix(this.matrizMundo);
        ff.setColor(this.colorUnlit ?? COLOR_UNLIT_NEUTRO);
      }

      if (this.textura !== null) {
        // Enlaza la textura en la unidad oficial de FF y activa muestreo 2D
        gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
        gl.bindTexture(gl.TEXTURE_2D, this.textura);
        ff.enable(TEXTURE_2D);
      } else {
        // Desactiva muestreo 2D para evitar fugas de textura entre nodos
        ff.disable(TEXTURE_2D);
      }

      gl.bindVertexArray(this.geometria.vao);
      ff.drawElements(
        this.geometria.modo ?? gl.TRIANGLES,
        this.geometria.numIndices,
        this.geometria.tipoIndice ?? gl.UNSIGNED_SHORT,
        this.geometria.offset ?? 0,
      );
    }

    for (const hijo of this.hijos) {
      hijo.renderizar(gl, ff);
    }
  }
}
