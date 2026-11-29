import { Injectable, computed, signal } from '@angular/core';
import { Producto } from './api';
export interface Linea {
  producto: Producto;
  cantidad: number;
}
/** Cantidad de tickets que se pueden tener abiertos a la vez (t1, t2). */
export const NUM_TICKETS = 2;
@Injectable({ providedIn: 'root' })
export class Ticket {
  /** Líneas de cada ticket abierto; cada ticket es independiente de los demás. */
  private tickets = signal<Linea[][]>(Array.from({ length: NUM_TICKETS }, () => []));
  /** Posición (0 = t1, 1 = t2) del ticket con el que se está trabajando. */
  activo = signal(0);
  /** Cantidad de conceptos de cada ticket, para mostrar cuál tiene algo pendiente. */
  conceptos = computed(() => this.tickets().map((t) => t.length));
  /** Líneas del ticket activo. */
  lineas = computed(() => this.tickets()[this.activo()]);
  total = computed(
    () =>
      this.lineas().reduce((s, l) => s + Math.round(l.producto.precioVenta * 100) * l.cantidad, 0) /
      100,
  );
  /** Cambia de ticket sin tocar el contenido de ninguno. */
  seleccionar(posicion: number) {
    if (posicion >= 0 && posicion < NUM_TICKETS) this.activo.set(posicion);
  }
  private cambiarActivo(cambio: (lineas: Linea[]) => Linea[]) {
    const i = this.activo();
    this.tickets.update((ts) => ts.map((t, n) => (n === i ? cambio(t) : t)));
  }
  agregar(p: Producto) {
    const actual = this.lineas().find((l) => l.producto.idProducto === p.idProducto);
    if ((actual?.cantidad || 0) + 1 > p.stockActual)
      throw new Error('No hay existencias suficientes.');
    this.cambiarActivo((ls) =>
      actual
        ? ls.map((l) => (l === actual ? { producto: p, cantidad: l.cantidad + 1 } : l))
        : [...ls, { producto: p, cantidad: 1 }],
    );
  }
  cantidad(id: number, cantidad: number) {
    const linea = this.lineas().find((l) => l.producto.idProducto === id);
    if (
      !linea ||
      !Number.isInteger(cantidad) ||
      cantidad < 1 ||
      cantidad > linea.producto.stockActual
    )
      throw new Error('La cantidad debe ser entera y no superar las existencias.');
    this.cambiarActivo((ls) => ls.map((l) => (l === linea ? { ...l, cantidad } : l)));
  }
  quitar(id: number) {
    this.cambiarActivo((ls) => ls.filter((l) => l.producto.idProducto !== id));
  }
  /** Vacía solo el ticket activo (después de cobrar o cancelar). */
  limpiar() {
    this.cambiarActivo(() => []);
  }
}
