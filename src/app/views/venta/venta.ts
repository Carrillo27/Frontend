import { Component, OnDestroy, inject, signal, viewChild, viewChildren } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { VALIDACION_FORMULARIOS, ValidarCampo, ValidarFormulario } from '../../components/formularios/validacion-campo';
import { IMPORTE_MAXIMO, ReglasCampo, validarValor } from '../../components/formularios/reglas-campo';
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
  idVenta?: number | null;
  pagada?: boolean;
  tarifaPorHora?: number;
  montoCalculado?: number | null;
  tiempoUsoMinutos?: number;
  tiempoRestanteMinutos?: number;
  idRentaPendiente?: number | null;
  montoPendiente?: number | null;
}
interface RentaRespuesta extends Equipo {
  idServicio?: number;
  precioServicio?: number;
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
interface MetodoPago {
  idMetodo: number;
  nombre: string;
  tipo: string;
  requiereFolio: boolean;
  activo?: boolean;
}
const TARIFA_COMPUTO = 10;
const esRentaComputo = (tipo: string) => tipo
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase() === 'renta de computo';
@Component({
  imports: [CurrencyPipe, FormsModule, ...VALIDACION_FORMULARIOS, Modal],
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
  camposCantidad = viewChildren<ValidarCampo>('unidades');
  reglaCantidad(stock: number): ReglasCampo {
    return { obligatorio: true, tipo: 'number', minimo: 1, maximo: stock, decimales: 0 };
  }
  cantidadesValidas() {
    return this.camposCantidad().every((campo) => campo.validar());
  }
  recibido: number | null = null;
  recibidoTexto = '';
  resultados = signal<Producto[]>([]);
  error = signal('');
  errorCobro = signal('');
  buscando = signal(false);
  ocupado = signal(false);
  recibo = signal<Resultado | null>(null);
  /** Equipos de la sucursal para mostrar disponibilidad y estado en Caja. */
  equipos = signal<Equipo[]>([]);
  rentaServicios = signal<ServicioRenta[]>([]);
  metodosPago = signal<MetodoPago[]>([]);
  metodoPagoId: number | null = null;
  formularioCobro = viewChild<ValidarFormulario>('formularioCobro');
  readonly reglaFolio: ReglasCampo = { obligatorio: true, longitudMaxima: 100 };
  reglaRecibido(): ReglasCampo {
    return { obligatorio: true, tipo: 'number', minimo: 0.01, maximo: IMPORTE_MAXIMO, decimales: 2,
      patron: '(?:0|[1-9]\\d*)(?:[.,]\\d{1,2})?',
      mensajePatron: 'Escribe un importe positivo, sin ceros a la izquierda y con hasta 2 decimales.',
      validar: (valor) => Number(valor.replace(',', '.')) < this.ticket.total()
        ? 'El efectivo recibido no cubre el total de la venta.' : '' };
  }
  folioPago = '';
  equipoSeleccionado = signal<number | null>(null);
  rentaEquipo = signal<Equipo | null>(null);
  rentaAccion = signal<'ocupar' | 'ampliar'>('ocupar');
  rentaServicioId: number | null = null;
  rentaMinutos = 60;
  private rentasLocales = signal<Record<number, { inicio: number; minutos: number }>>({});
  private reloj = signal(Date.now());
  private relojInterval?: ReturnType<typeof setInterval>;
  private vencidasNotificadas = new Set<number>();
  readonly tiemposRenta = [15, 30, 45, 60];
  readonly fechaActual = new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  constructor() {
    this.relojInterval = setInterval(() => {
      this.reloj.set(Date.now());
      this.verificarVencidas();
    }, 1_000);
    void this.cargarEquipos();
    void this.cargarServiciosRenta();
    void this.cargarMetodosPago();
  }

  private async cargarMetodosPago() {
    if (this.auth.demo()) {
      const demo: MetodoPago[] = [
        { idMetodo: 2, nombre: 'Efectivo', tipo: 'Efectivo', requiereFolio: false, activo: true },
        { idMetodo: 3, nombre: 'Tarjeta de crédito', tipo: 'Tarjeta', requiereFolio: true, activo: true },
        { idMetodo: 4, nombre: 'Tarjeta de débito', tipo: 'Tarjeta', requiereFolio: true, activo: true },
        { idMetodo: 5, nombre: 'Transferencia bancaria', tipo: 'Transferencia', requiereFolio: true, activo: true },
      ];
      this.metodosPago.set(demo);
      this.metodoPagoId = 2;
      return;
    }
    try {
      const lista = await this.api.get<MetodoPago[]>('metodos-pago');
      const activos = lista.filter((metodo) => metodo.activo !== false);
      this.metodosPago.set(activos);
      this.metodoPagoId = activos.find((metodo) => metodo.tipo.trim().toLocaleLowerCase() === 'efectivo')?.idMetodo
        ?? activos[0]?.idMetodo ?? null;
    } catch (e) {
      this.error.set(mensajeError(e));
    }
  }

  metodoSeleccionado() {
    return this.metodosPago().find((metodo) => metodo.idMetodo === this.metodoPagoId) ?? null;
  }

  esEfectivo() {
    return this.metodoSeleccionado()?.tipo === 'Efectivo';
  }

  seleccionarMetodoPago() {
    if (!this.esEfectivo()) {
      this.recibido = this.ticket.total();
      this.recibidoTexto = String(this.ticket.total());
    } else {
      this.recibido = null;
      this.recibidoTexto = '';
    }
    this.folioPago = '';
    this.errorCobro.set('');
  }

  private async cargarServiciosRenta() {
    if (this.auth.demo()) {
      const servicios = [
        { idServicio: 1, tipoServicio: 'Renta de cómputo', tamano: 'Por hora', precioVigente: TARIFA_COMPUTO, activo: true },
        { idServicio: 2, tipoServicio: 'Copia', color: 'B/N', tamano: 'Carta', precioVigente: 1, activo: true },
        { idServicio: 3, tipoServicio: 'Impresión', color: 'Color', tamano: 'Carta', dobleCara: true, precioVigente: 6, activo: true },
        { idServicio: 4, tipoServicio: 'Impresión', color: 'B/N', tamano: 'Oficio', precioVigente: 2, activo: true },
      ];
      this.rentaServicioId = 1;
      this.rentaServicios.set(servicios.filter((servicio) => !esRentaComputo(servicio.tipoServicio)));
      return;
    }
    try {
      const lista = await this.api.get<ServicioRenta[]>('servicios');
      const configurados = lista.filter((servicio) => Number(servicio.precioVigente) > 0);
      // La tarifa interna puede estar inactiva en el catálogo visible: no se
      // vende como servicio de mostrador, pero sigue identificando las rentas.
      const renta = configurados.find((servicio) => esRentaComputo(servicio.tipoServicio));
      const activos = configurados.filter((servicio) => servicio.activo !== false);
      this.rentaServicios.set(activos.filter((servicio) => !esRentaComputo(servicio.tipoServicio)));
      this.rentaServicioId = renta?.idServicio ?? null;
      if (!renta) this.error.set('No está configurada la tarifa interna de renta de computadoras.');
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
      const activas = lista.filter((equipo) => equipo.estadoActual === 'En uso'
        && typeof equipo.tiempoRestanteMinutos === 'number');
      const ahora = Date.now();
      this.rentasLocales.set(Object.fromEntries(activas.map((equipo) => {
        // El listado ya trae el tiempo transcurrido y el restante calculados
        // por el backend. Conservamos ambos al reconstruir el reloj local;
        // así una recarga no reinicia el cronómetro ni reduce el importe.
        const transcurridos = Math.max(0, Number(equipo.tiempoUsoMinutos || 0));
        const restantes = Math.max(0, Number(equipo.tiempoRestanteMinutos || 0));
        return [equipo.idEquipo, {
          inicio: ahora - transcurridos * 60_000,
          minutos: transcurridos + restantes,
        }];
      })));
      for (const id of [...this.vencidasNotificadas]) {
        if (!activas.some((equipo) => equipo.idRenta === id)) {
          this.vencidasNotificadas.delete(id);
        }
      }
      if (!this.equipoSeleccionado()) {
        const inicial = lista.find((equipo) => equipo.estadoActual === 'Disponible');
        if (inicial) this.equipoSeleccionado.set(inicial.numeroEquipo);
      }
    } catch (e) {
      this.error.set(mensajeError(e));
    }
  }
  seleccionarEquipo(equipo: Equipo) {
    if (equipo.estadoActual === 'Sin servicio') return;
    this.equipoSeleccionado.set(equipo.numeroEquipo);
    this.rentaEquipo.set(equipo);
    this.rentaAccion.set(equipo.estadoActual === 'En uso' ? 'ampliar' : 'ocupar');
    this.rentaMinutos = 60;
    this.rentaModal().abrir();
  }
  tarifaEquipo(equipo: Equipo | null) {
    void equipo;
    return TARIFA_COMPUTO;
  }
  costoRenta() {
    const importe = (this.tarifaEquipo(this.rentaEquipo()) * this.rentaMinutos) / 60;
    return Math.max(1, Math.round(importe));
  }
  agregarServicioAlTicket(servicio: ServicioRenta) {
    const descripcion = [
      servicio.tipoServicio,
      servicio.color,
      servicio.tamano,
      servicio.dobleCara ? 'Doble cara' : '',
    ].filter(Boolean).join(' · ');
    const producto: Producto = {
      idProducto: -1000000 - servicio.idServicio,
      codigoBarras: `SERVICIO-${servicio.idServicio}`,
      nombre: descripcion,
      categoria: 'Servicio',
      precioCompra: 0,
      precioVenta: Number(servicio.precioVigente),
      stockActual: 999,
      stockMinimo: 0,
    };
    this.ticket.agregarServicio(producto, servicio.idServicio);
    this.error.set('');
  }
  serviciosParaVenta() {
    // El backend puede devolver el nombre con o sin acento; el servicio
    // interno de renta nunca debe aparecer como un botón cobrable aparte.
    return this.rentaServicios().filter((servicio) => !esRentaComputo(servicio.tipoServicio));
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
  private calcularSegundosRestantes(equipo: Equipo) {
    const local = this.rentasLocales()[equipo.idEquipo];
    if (local) {
      const transcurridos = Math.floor((Date.now() - local.inicio) / 1000);
      return Math.max(0, local.minutos * 60 - transcurridos);
    }
    return typeof equipo.tiempoRestanteMinutos === 'number'
      ? Math.max(0, Math.round(equipo.tiempoRestanteMinutos * 60))
      : null;
  }
  tiempoRestanteSegundos(equipo: Equipo) {
    this.reloj();
    return this.calcularSegundosRestantes(equipo);
  }
  private verificarVencidas() {
    if (this.auth.demo()) return;
    const porLiberar = this.equipos().some((equipo) => {
      if (equipo.estadoActual !== 'En uso' || !equipo.idRenta) return false;
      if (this.vencidasNotificadas.has(equipo.idRenta)) return false;
      if (this.calcularSegundosRestantes(equipo) !== 0) return false;
      this.vencidasNotificadas.add(equipo.idRenta);
      return true;
    });
    if (porLiberar) void this.cargarEquipos();
  }
  tiempoRestanteTexto(equipo: Equipo) {
    const segundos = this.tiempoRestanteSegundos(equipo);
    if (segundos === null) return 'Tiempo restante · —';
    if (segundos === 0) return 'Tiempo agotado';
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const restantes = segundos % 60;
    return horas
      ? `Restan ${horas} h ${String(minutos).padStart(2, '0')} min`
      : `Restan ${minutos} min ${String(restantes).padStart(2, '0')} s`;
  }
  tiempoRestanteCorto(equipo: Equipo) {
    const segundos = this.tiempoRestanteSegundos(equipo);
    if (segundos === null) return '—';
    if (segundos === 0) return '0:00';
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const restantes = segundos % 60;
    return horas
      ? `${horas}:${String(minutos).padStart(2, '0')}:${String(restantes).padStart(2, '0')}`
      : `${minutos}:${String(restantes).padStart(2, '0')}`;
  }
  equiposPorEstado(estado: string) {
    return this.equipos().filter((equipo) => equipo.estadoActual === estado).length;
  }
  async confirmarRenta() {
    const equipo = this.rentaEquipo();
    if (!equipo || this.rentaMinutos < 1 || this.ocupado()) return;
    if (this.rentaAccion() === 'ocupar' && !this.rentaServicioId) {
      this.error.set('No está configurada la tarifa interna de renta de computadoras.');
      return;
    }
    const costo = this.costoRenta();
    this.ocupado.set(true);
    this.error.set('');
    try {
      let actualizado: RentaRespuesta = { ...equipo, estadoActual: 'En uso', tarifaPorHora: this.tarifaEquipo(equipo) };
      if (!this.auth.demo()) {
        actualizado = await (this.rentaAccion() === 'ocupar'
          ? this.api.post<RentaRespuesta>('renta-computo', {
              idEquipo: equipo.idEquipo,
              idServicio: this.rentaServicioId,
              minutos: this.rentaMinutos,
            })
          : this.api.put<RentaRespuesta>(`renta-computo/${equipo.idRenta}/tiempo`, { minutos: this.rentaMinutos }));
      } else {
        const anterior = this.rentasLocales()[equipo.idEquipo];
        const idRentaLocal = equipo.idRenta ?? -Math.abs(Date.now());
        this.rentasLocales.update((rentas) => ({
          ...rentas,
          [equipo.idEquipo]: {
            inicio: anterior?.inicio ?? Date.now(),
            minutos: (anterior?.minutos || 0) + this.rentaMinutos,
          },
        }));
        actualizado = {
          ...actualizado,
          idRenta: idRentaLocal,
          montoCalculado: Math.max(1, Math.round((this.tarifaEquipo(equipo)
            * ((anterior?.minutos || 0) + this.rentaMinutos)) / 60)),
          tiempoRestanteMinutos: (anterior?.minutos || 0) + this.rentaMinutos,
        };
      }
      const esNuevaExtension = this.rentaAccion() === 'ampliar'
        && equipo.idRenta != null
        && actualizado.idRenta != null
        && Number(actualizado.idRenta) !== equipo.idRenta;
      const idRenta = Number(actualizado.idRenta || equipo.idRenta || -(Date.now()));
      const minutosPrevios = esNuevaExtension ? undefined : this.rentaTicket(equipo.idRenta)?.minutos;
      const minutosTotales = this.rentaAccion() === 'ampliar' && !esNuevaExtension
        ? (minutosPrevios || 0) + this.rentaMinutos
        : this.rentaMinutos;
      const costoTotal = Number(actualizado.montoCalculado ?? costo);
      const minutosTicket = this.rentaAccion() === 'ocupar' || esNuevaExtension
        ? this.rentaMinutos
        : minutosPrevios != null
          ? minutosPrevios + this.rentaMinutos
          : (!this.auth.demo() && actualizado.montoCalculado != null
              ? this.minutosPorCosto(costoTotal, minutosTotales)
              : minutosTotales);
      const servicioId = Number(actualizado.idServicio || this.rentaServicioId || 0);
      if (servicioId <= 0) throw new Error('No está configurada la tarifa interna de renta de computadoras.');
      const productoRenta = this.productoRenta({ ...equipo, idRenta }, minutosTicket, costoTotal);
      const actualizada = this.rentaAccion() === 'ampliar'
        && !esNuevaExtension
        && equipo.idRenta
        && this.ticket.actualizarRenta(equipo.idRenta, productoRenta, {
          idRenta,
          idServicio: servicioId,
          minutos: minutosTicket,
        });
      if (!actualizada) {
        this.ticket.agregarRenta(productoRenta, { idRenta, idServicio: servicioId, minutos: minutosTicket });
      }
      this.rentasLocales.update((rentas) => ({
        ...rentas,
        [equipo.idEquipo]: {
          inicio: this.rentaAccion() === 'ampliar' && rentas[equipo.idEquipo]
            ? rentas[equipo.idEquipo].inicio
            : Date.now(),
          minutos: this.rentaAccion() === 'ampliar' && rentas[equipo.idEquipo]
            ? rentas[equipo.idEquipo].minutos + this.rentaMinutos
            : this.rentaMinutos,
        },
      }));
      this.equipos.update((equipos) => equipos.map((item) => item.idEquipo === equipo.idEquipo
        ? {
            ...item,
            ...actualizado,
            estadoActual: 'En uso',
            pagada: esNuevaExtension || this.rentaAccion() === 'ocupar'
              ? false
              : Boolean(actualizado.pagada ?? item.pagada),
          }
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
    if (equipo.idRenta && !this.rentaServicioId) {
      this.error.set('No está configurada la tarifa interna de renta de computadoras.');
      return;
    }
    this.ocupado.set(true);
    try {
      let terminada: RentaRespuesta = equipo;
      if (!this.auth.demo() && equipo.idRenta) {
        terminada = await this.api.put<RentaRespuesta>(`renta-computo/${equipo.idRenta}/terminar`, {});
      }
      const yaPagada = Boolean(equipo.pagada || terminada.pagada || terminada.idVenta != null);
      if (equipo.idRenta && !yaPagada) {
        const linea = this.ticket.lineas().find((item) => item.renta?.idRenta === equipo.idRenta);
        const minutos = linea?.renta?.minutos
          || (terminada.montoCalculado != null
            ? this.minutosPorCosto(Number(terminada.montoCalculado), Math.max(1, this.tiempoUso(equipo)))
            : Math.max(1, this.tiempoUso(equipo)));
        // La sesión se puede terminar antes, pero se cobra el tiempo que se
        // contrató al ocuparla. Si la línea ya está en el ticket, conservamos
        // exactamente su importe; si no, usamos el monto reservado guardado
        // por el backend.
        const costo = Number(linea?.producto.precioVenta ?? terminada.montoCalculado
          ?? (this.tarifaEquipo(equipo) * minutos / 60));
        // La página puede haberse recargado mientras la sesión seguía activa.
        // En ese caso ya no existe la línea local del ticket: actualizarRenta
        // no encuentra nada y el importe se perdía al cobrar. Conservamos la
        // línea si existe y la creamos cuando no existe.
        const idServicio = Number(terminada.idServicio || this.rentaServicioId || 0);
        if (idServicio <= 0) {
          throw new Error('No está configurada la tarifa interna de renta de computadoras.');
        }
        const producto = linea?.producto ?? this.productoRenta(equipo, minutos, costo);
        const actualizada = this.ticket.actualizarRenta(equipo.idRenta, producto, {
          idRenta: equipo.idRenta,
          idServicio,
          minutos,
        });
        if (!actualizada) {
          this.ticket.agregarRenta(producto, {
            idRenta: equipo.idRenta,
            idServicio,
            minutos,
          });
        }
      }
      this.rentasLocales.update((rentas) => {
        const copia = { ...rentas };
        delete copia[equipo.idEquipo];
        return copia;
      });
      if (this.auth.demo()) {
        this.equipos.update((equipos) => equipos.map((item) => item.idEquipo === equipo.idEquipo
          ? {
              ...item,
              estadoActual: 'Disponible',
              idRenta: undefined,
              idVenta: undefined,
              pagada: false,
              tiempoRestanteMinutos: undefined,
              tarifaPorHora: undefined,
            }
          : item));
      } else {
        await this.cargarEquipos();
      }
      this.rentaModal().cerrar(true);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.ocupado.set(false);
    }
  }
  private productoRenta(equipo: Equipo, minutos: number, costo: number): Producto {
    return {
      idProducto: -Math.abs(Number(equipo.idRenta || equipo.idEquipo * 100000 + Date.now() % 100000)),
      codigoBarras: `RENTA-PC-${equipo.numeroEquipo}`,
      nombre: `Renta PC ${equipo.numeroEquipo} · ${minutos} min`,
      categoria: 'Renta',
      precioCompra: 0,
      precioVenta: costo,
      stockActual: 1,
      stockMinimo: 0,
    };
  }
  private minutosPorCosto(costo: number, alternativa: number) {
    const tarifa = this.tarifaEquipo(this.rentaEquipo());
    if (!Number.isFinite(costo) || costo <= 0 || tarifa <= 0) return alternativa;
    const minutosExactos = (costo / tarifa) * 60;
    return Math.max(15, Math.round(minutosExactos / 15) * 15);
  }
  tieneEnTicket(idRenta?: number | null) {
    return idRenta != null && this.ticket.lineas().some((linea) => linea.renta?.idRenta === idRenta);
  }
  recuperarCobroPendiente(equipo: Equipo, idRenta: number, monto?: number | null) {
    if (!this.rentaServicioId) {
      this.error.set('No está configurada la tarifa interna de renta de computadoras.');
      return;
    }
    const importe = Number(monto || this.tarifaEquipo(equipo));
    const minutos = this.minutosPorCosto(importe, 15);
    const producto = this.productoRenta({ ...equipo, idRenta }, minutos, importe);
    this.ticket.agregarRenta(producto, {
      idRenta,
      idServicio: this.rentaServicioId,
      minutos,
    });
    this.rentaModal().cerrar(true);
  }
  private rentaTicket(idRenta?: number) {
    return idRenta == null ? undefined : this.ticket.lineas().find((linea) => linea.renta?.idRenta === idRenta)?.renta;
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
  cantidad(id: number, valor: number | null) {
    const linea = this.ticket.lineas().find((l) => l.producto.idProducto === id);
    if (!linea) return;
    const error = validarValor(valor, this.reglaCantidad(linea.producto.stockActual));
    if (error) return;
    try {
      this.ticket.cantidad(id, Number(valor));
      this.error.set('');
    } catch (e) {
      this.error.set(mensajeError(e));
    }
  }
  cancelar() {
    if (confirm('¿Vaciar el ticket sin cobrar?')) this.ticket.limpiar();
  }
  abrirCobro() {
    if (!this.cantidadesValidas()) {
      this.error.set('Corrige las cantidades marcadas en rojo antes de cobrar.');
      return;
    }
    this.recibido = this.esEfectivo() ? null : this.ticket.total();
    this.recibidoTexto = this.esEfectivo() ? '' : String(this.ticket.total());
    this.folioPago = '';
    this.errorCobro.set('');
    this.formularioCobro()?.reiniciar();
    this.modal().abrir();
  }
  cambio() {
    if (!this.esEfectivo()) return 0;
    return Math.round(((this.recibido || 0) - this.ticket.total()) * 100) / 100;
  }
  validarRecibido(mostrar = true) {
    if (!this.esEfectivo()) return true;
    const error = validarValor(this.recibidoTexto, this.reglaRecibido());
    this.recibido = error ? null : Number(this.recibidoTexto.trim().replace(',', '.'));
    // Los errores de captura aparecen junto al campo; aquí se conservan los del servidor.
    if (mostrar && error) this.formularioCobro()?.validar();
    return !error;
  }
  async cobrar() {
    if (!this.cantidadesValidas() || !this.formularioCobro()?.validar()) return;
    if (this.ocupado() || this.auth.demo() || !this.ticket.lineas().length) return;
    const metodo = this.metodoSeleccionado();
    if (!metodo) {
      this.errorCobro.set('Selecciona un método de pago.');
      return;
    }
    const folio = this.folioPago.trim();
    if (metodo.requiereFolio && !folio) {
      this.errorCobro.set('Ingresa el folio o referencia del pago.');
      return;
    }
    if (this.esEfectivo() && !this.validarRecibido()) return;
    const importeRecibido = this.esEfectivo() ? this.recibido : this.ticket.total();
    if (importeRecibido == null || !Number.isFinite(importeRecibido)
      || (this.esEfectivo() && this.cambio() < 0)) {
      this.errorCobro.set('El importe recibido no cubre el total.');
      return;
    }
    this.ocupado.set(true);
    this.errorCobro.set('');
    try {
      const lineas = this.ticket.lineas();
      const rentas = Array.from(new Set(
        lineas
          .filter((l) => l.renta && l.renta.idRenta > 0)
          .map((l) => l.renta!.idRenta),
      ));
      const respuesta = await this.api.post<Resultado>('ventas', {
        lineas: lineas.filter((l) => !l.renta && !l.servicio)
          .map((l) => ({ idProducto: l.producto.idProducto, cantidad: l.cantidad })),
        servicios: Array.from(lineas.filter((l) => l.renta || l.servicio).reduce((acumulados, linea) => {
          const idServicio = linea.renta?.idServicio ?? linea.servicio!.idServicio;
          // El importe de renta está redondeado al peso; enviamos la fracción
          // equivalente al precio cobrado para que coincida con ValidacionVenta.
          const cantidad = linea.renta
            ? Math.round((linea.producto.precioVenta / this.tarifaEquipo(null)) * 10_000) / 10_000
            : linea.cantidad;
          acumulados.set(idServicio, (acumulados.get(idServicio) || 0) + cantidad);
          return acumulados;
        }, new Map<number, number>()).entries()).map(([idServicio, cantidad]) => ({
          idServicio,
          cantidad: Math.round(cantidad * 10_000) / 10_000,
        })),
        rentas,
        idMetodoPago: metodo.idMetodo,
        folioPago: metodo.requiereFolio ? folio : null,
        recibido: importeRecibido,
        totalEsperado: this.ticket.total(),
      });
      this.recibo.set(respuesta);
      this.ticket.limpiar();
      this.folioPago = '';
      this.resultados.set([]);
      this.ocupado.set(false);
      this.modal().cerrar(true);
      void this.cargarEquipos();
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

