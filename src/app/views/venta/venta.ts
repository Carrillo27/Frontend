import { Component, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Api, Producto, Resultado, mensajeError } from '../../services/api';
import { Auth } from '../../services/auth';
import { Ticket } from '../../services/ticket';
import { Modal } from '../../components/modal/modal';
interface Equipo {
  idEquipo: number;
  numeroEquipo: number;
  estadoActual: string;
  idRenta?: number;
  tarifaPorHora?: number;
  tiempoUsoMinutos?: number;
  tiempoRestanteMinutos?: number;
}
interface ServicioRenta {
  idServicio: number;
  tipoServicio: string;
  color?: string;
  tamano?: string;
  dobleCara?: boolean;
  precioVigente: number;
  activo?: boolean;
}
@Component({
  imports: [CurrencyPipe, FormsModule, Modal],
  templateUrl: './venta.html',
  styleUrl: './venta.css',
})
export class Venta implements OnDestroy {
  api = inject(Api);
  auth = inject(Auth);
  ticket = inject(Ticket);
  modal = viewChild.required<Modal>('cobro');
  rentaModal = viewChild.required<Modal>('renta');
  busqueda = '';
  recibido: number | null = null;
  resultados = signal<Producto[]>([]);
  error = signal('');
  errorCobro = signal('');
  buscando = signal(false);
  ocupado = signal(false);
  recibo = signal<Resultado | null>(null);
  /** Equipos de la sucursal para mostrar disponibilidad y estado en Caja. */
  equipos = signal<Equipo[]>([]);
  rentaServicios = signal<ServicioRenta[]>([]);
  equipoSeleccionado = signal<number | null>(null);
  rentaEquipo = signal<Equipo | null>(null);
  rentaAccion = signal<'ocupar' | 'ampliar'>('ocupar');
  rentaServicioId: number | null = null;
  rentaMinutos = 60;
  private rentasLocales = signal<Record<number, { inicio: number; minutos: number }>>({});
  private reloj = signal(Date.now());
  private relojInterval?: ReturnType<typeof setInterval>;
  readonly tiemposRenta = [30, 60, 90, 120, 180];
  readonly fechaActual = new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  constructor() {
    this.relojInterval = setInterval(() => this.reloj.set(Date.now()), 60_000);
    void this.cargarEquipos();
    void this.cargarServiciosRenta();
  }

  private async cargarServiciosRenta() {
    if (this.auth.demo()) {
      this.rentaServicios.set([
        { idServicio: 1, tipoServicio: 'Renta de cómputo', tamano: 'Por hora', precioVigente: 20, activo: true },
      ]);
      this.rentaServicioId = 1;
      return;
    }
    try {
      const lista = await this.api.get<ServicioRenta[]>('servicios');
      const activos = lista.filter((servicio) => servicio.activo !== false && Number(servicio.precioVigente) > 0);
      this.rentaServicios.set(activos);
      this.rentaServicioId = activos[0]?.idServicio ?? null;
      if (!activos.length) this.error.set('No hay un servicio activo para calcular la tarifa de cómputo.');
    } catch (e) {
      this.error.set(mensajeError(e));
    }
  }
  private async cargarEquipos() {
    if (this.auth.demo()) {
      this.equipos.set([
        { idEquipo: 1, numeroEquipo: 1, estadoActual: 'Disponible' },
        { idEquipo: 2, numeroEquipo: 2, estadoActual: 'Disponible' },
        { idEquipo: 3, numeroEquipo: 3, estadoActual: 'Disponible' },
        { idEquipo: 4, numeroEquipo: 4, estadoActual: 'Disponible' },
        { idEquipo: 5, numeroEquipo: 5, estadoActual: 'Disponible' },
        { idEquipo: 6, numeroEquipo: 6, estadoActual: 'Disponible' },
        { idEquipo: 7, numeroEquipo: 7, estadoActual: 'Disponible' },
        { idEquipo: 8, numeroEquipo: 8, estadoActual: 'Sin servicio' },
      ]);
      this.equipoSeleccionado.set(1);
      if (!this.ticket.lineas().length) {
        const muestra: Producto[] = [
          { idProducto: 902, codigoBarras: 'IMP-BN', nombre: 'Impresión blanco y negro', categoria: 'Servicio', precioCompra: 0, precioVenta: 2, stockActual: 99, stockMinimo: 0 },
          { idProducto: 903, codigoBarras: 'IMP-COLOR', nombre: 'Impresión a color', categoria: 'Servicio', precioCompra: 0, precioVenta: 8, stockActual: 99, stockMinimo: 0 },
          { idProducto: 904, codigoBarras: 'AGUA-600', nombre: 'Agua embotellada', categoria: 'Producto', precioCompra: 0, precioVenta: 12, stockActual: 99, stockMinimo: 0 },
        ];
        for (let i = 0; i < 5; i++) this.ticket.agregar(muestra[0]);
        for (let i = 0; i < 2; i++) this.ticket.agregar(muestra[1]);
        this.ticket.agregar(muestra[2]);
      }
      return;
    }
    try {
      const lista = await this.api.get<Equipo[]>('equipos');
      this.equipos.set(lista);
      const inicial = lista.find((equipo) => equipo.estadoActual === 'Disponible');
      if (inicial) this.equipoSeleccionado.set(inicial.numeroEquipo);
    } catch (e) {
      this.error.set(mensajeError(e));
    }
  }
  seleccionarEquipo(equipo: Equipo) {
    if (equipo.estadoActual === 'Sin servicio') return;
    this.equipoSeleccionado.set(equipo.numeroEquipo);
    this.rentaEquipo.set(equipo);
    this.rentaAccion.set(equipo.estadoActual === 'En uso' ? 'ampliar' : 'ocupar');
    const servicioActual = equipo.estadoActual === 'En uso' && equipo.tarifaPorHora
      ? this.rentaServicios().find((servicio) => Number(servicio.precioVigente) === Number(equipo.tarifaPorHora))
      : undefined;
    this.rentaServicioId = servicioActual?.idServicio ?? this.rentaServicios()[0]?.idServicio ?? null;
    this.rentaMinutos = 60;
    this.rentaModal().abrir();
  }
  tarifaEquipo(equipo: Equipo | null) {
    return equipo?.tarifaPorHora && equipo.tarifaPorHora > 0
      ? equipo.tarifaPorHora
      : Number(this.rentaServicios().find((servicio) => servicio.idServicio === this.rentaServicioId)?.precioVigente || 0);
  }
  costoRenta() {
    return Math.round((this.tarifaEquipo(this.rentaEquipo()) * this.rentaMinutos) / 60 * 100) / 100;
  }
  tiempoUso(equipo: Equipo) {
    this.reloj();
    const local = this.rentasLocales()[equipo.idEquipo];
    if (local) return Math.max(0, Math.floor((Date.now() - local.inicio) / 60000));
    return Number(equipo.tiempoUsoMinutos || 0);
  }
  tiempoUsoTexto(equipo: Equipo) {
    const minutos = this.tiempoUso(equipo);
    if (!minutos) return 'Tiempo activo';
    return `En uso · ${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')} h`;
  }
  tiempoRestante(equipo: Equipo) {
    this.reloj();
    const local = this.rentasLocales()[equipo.idEquipo];
    if (local) {
      const transcurridos = Math.floor((Date.now() - local.inicio) / 60000);
      return Math.max(0, local.minutos - transcurridos);
    }
    return typeof equipo.tiempoRestanteMinutos === 'number' ? Math.max(0, equipo.tiempoRestanteMinutos) : null;
  }
  tiempoRestanteTexto(equipo: Equipo) {
    const minutos = this.tiempoRestante(equipo);
    if (minutos === null) return 'Tiempo restante · —';
    if (minutos === 0) return 'Tiempo agotado';
    const horas = Math.floor(minutos / 60);
    const restantes = minutos % 60;
    return horas ? `Restan ${horas} h ${restantes ? `${restantes} min` : ''}`.trim() : `Restan ${minutos} min`;
  }
  tiempoRestanteCorto(equipo: Equipo) {
    const minutos = this.tiempoRestante(equipo);
    if (minutos === null) return '—';
    if (minutos === 0) return '0 min';
    const horas = Math.floor(minutos / 60);
    const restantes = minutos % 60;
    return horas ? `${horas}:${String(restantes).padStart(2, '0')} h` : `${minutos} min`;
  }
  equiposPorEstado(estado: string) {
    return this.equipos().filter((equipo) => equipo.estadoActual === estado).length;
  }
  async confirmarRenta() {
    const equipo = this.rentaEquipo();
    if (!equipo || this.rentaMinutos < 1 || this.ocupado()) return;
    if (this.rentaAccion() === 'ocupar' && !this.rentaServicioId) {
      this.error.set('Selecciona un servicio activo para calcular la tarifa.');
      return;
    }
    const costo = this.costoRenta();
    this.ocupado.set(true);
    this.error.set('');
    try {
      let actualizado: Equipo = { ...equipo, estadoActual: 'En uso', tarifaPorHora: this.tarifaEquipo(equipo) };
      if (!this.auth.demo()) {
        actualizado = await (this.rentaAccion() === 'ocupar'
          ? this.api.post<Equipo>('renta-computo', {
              idEquipo: equipo.idEquipo,
              idServicio: this.rentaServicioId,
              minutos: this.rentaMinutos,
            })
          : this.api.put<Equipo>(`renta-computo/${equipo.idRenta}/tiempo`, { minutos: this.rentaMinutos }));
      } else {
        const anterior = this.rentasLocales()[equipo.idEquipo];
        this.rentasLocales.update((rentas) => ({
          ...rentas,
          [equipo.idEquipo]: {
            inicio: anterior?.inicio ?? Date.now(),
            minutos: (anterior?.minutos || 0) + this.rentaMinutos,
          },
        }));
        this.agregarRentaDemo(equipo, costo);
      }
      this.equipos.update((equipos) => equipos.map((item) => item.idEquipo === equipo.idEquipo
        ? { ...item, ...actualizado, estadoActual: 'En uso' }
        : item));
      this.rentaModal().cerrar(true);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.ocupado.set(false);
    }
  }
  async terminarRenta() {
    const equipo = this.rentaEquipo();
    if (!equipo || !confirm(`¿Terminar la sesión de PC ${equipo.numeroEquipo}?`) || this.ocupado()) return;
    this.ocupado.set(true);
    try {
      if (!this.auth.demo() && equipo.idRenta) {
        await this.api.put(`renta-computo/${equipo.idRenta}/terminar`, {});
      }
      this.equipos.update((equipos) => equipos.map((item) => item.idEquipo === equipo.idEquipo
        ? { ...item, estadoActual: 'Disponible', idRenta: undefined, tiempoRestanteMinutos: undefined, tarifaPorHora: undefined }
        : item));
      this.rentasLocales.update((rentas) => {
        const copia = { ...rentas };
        delete copia[equipo.idEquipo];
        return copia;
      });
      this.rentaModal().cerrar(true);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.ocupado.set(false);
    }
  }
  private agregarRentaDemo(equipo: Equipo, costo: number) {
    const producto: Producto = {
      idProducto: 900000 + equipo.idEquipo * 100 + this.rentaMinutos,
      codigoBarras: `RENTA-PC-${equipo.numeroEquipo}-${this.rentaMinutos}`,
      nombre: `Renta PC ${equipo.numeroEquipo} · ${this.rentaMinutos} min`,
      categoria: 'Renta',
      precioCompra: 0,
      precioVenta: costo,
      stockActual: 99,
      stockMinimo: 0,
    };
    try {
      this.ticket.agregar(producto);
    } catch {
      // El ticket es independiente de la sesión visual del equipo.
    }
  }
  cambiarTicket(posicion: number) {
    this.ticket.seleccionar(posicion);
    this.resultados.set([]);
    this.busqueda = '';
    this.error.set('');
  }
  private timer?: ReturnType<typeof setTimeout>;
  private secuencia = 0;
  programar() {
    clearTimeout(this.timer);
    this.secuencia++;
    if (!this.busqueda.trim()) {
      this.resultados.set([]);
      this.buscando.set(false);
      return;
    }
    this.timer = setTimeout(() => void this.buscar(), 250);
  }
  async buscar(exacto = false) {
    if (this.auth.demo()) return;
    clearTimeout(this.timer);
    const secuencia = ++this.secuencia,
      texto = this.busqueda.trim();
    this.error.set('');
    this.buscando.set(true);
    try {
      const ps = await this.api.productos(texto);
      if (secuencia !== this.secuencia) return;
      const encontrado = exacto ? ps.find((p) => p.codigoBarras === texto) : undefined;
      if (encontrado) this.agregar(encontrado);
      else this.resultados.set(ps.slice(0, 8));
    } catch (e) {
      if (secuencia === this.secuencia) this.error.set(mensajeError(e));
    } finally {
      if (secuencia === this.secuencia) this.buscando.set(false);
    }
  }
  agregar(p: Producto) {
    try {
      this.ticket.agregar(p);
      this.resultados.set([]);
      this.busqueda = '';
      this.error.set('');
    } catch (e) {
      this.error.set(mensajeError(e));
    }
  }
  cantidad(id: number, event: Event) {
    const input = event.target as HTMLInputElement;
    try {
      this.ticket.cantidad(id, input.valueAsNumber);
      this.error.set('');
    } catch (e) {
      this.error.set(mensajeError(e));
      input.value = String(
        this.ticket.lineas().find((l) => l.producto.idProducto === id)?.cantidad || 1,
      );
    }
  }
  cancelar() {
    if (confirm('¿Vaciar el ticket sin cobrar?')) this.ticket.limpiar();
  }
  abrirCobro() {
    this.recibido = null;
    this.errorCobro.set('');
    this.modal().abrir();
  }
  cambio() {
    return Math.round(((this.recibido || 0) - this.ticket.total()) * 100) / 100;
  }
  async cobrar() {
    if (this.ocupado() || this.auth.demo() || !this.ticket.lineas().length) return;
    if (this.recibido == null || !Number.isFinite(this.recibido) || this.cambio() < 0) {
      this.errorCobro.set('El importe recibido no cubre el total.');
      return;
    }
    this.ocupado.set(true);
    this.errorCobro.set('');
    try {
      const respuesta = await this.api.post<Resultado>('ventas', {
        lineas: this.ticket
          .lineas()
          .map((l) => ({ idProducto: l.producto.idProducto, cantidad: l.cantidad })),
        recibido: this.recibido,
        totalEsperado: this.ticket.total(),
      });
      this.recibo.set(respuesta);
      this.ticket.limpiar();
      this.resultados.set([]);
      this.ocupado.set(false);
      this.modal().cerrar(true);
    } catch (e) {
      this.errorCobro.set(mensajeError(e));
    } finally {
      this.ocupado.set(false);
    }
  }
  ngOnDestroy() {
    clearTimeout(this.timer);
    if (this.relojInterval) clearInterval(this.relojInterval);
    this.secuencia++;
  }
}

