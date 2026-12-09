import { Component, Input, OnDestroy, OnInit, inject, signal, viewChild } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { VALIDACION_FORMULARIOS, ValidarFormulario } from '../../components/formularios/validacion-campo';
import { ReglasCampo, validarValor } from '../../components/formularios/reglas-campo';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, mensajeError } from '../../services/api';
import { Auth } from '../../services/auth';
import { Modal } from '../../components/modal/modal';

interface Linea {
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  importe: number;
}
interface Venta {
  id: number;
  fecha: string;
  hora: string;
  usuario: string;
  metodo: string;
  estado: string;
  total: number;
  items: Linea[];
  montoRecibido?: number;
  folioPago?: string | null;
}
interface VentaApi {
  idVenta: number;
  fechaHora: string;
  usuario: string;
  metodoPago: string | null;
  estado: string;
  total: number;
}
interface ProductoReporteApi {
  nombre: string;
  cantidad: number;
  importe?: number;
}
interface ResumenReporteApi {
  ingresoTotal: number;
  ticketsCobrados: number;
  ticketPromedio: number;
}
interface ReporteVentasApi {
  ventas: VentaApi[];
  productosMasVendidos: ProductoReporteApi[];
  resumen: ResumenReporteApi;
}
interface DetalleApi {
  lineas: Linea[];
  usuario?: string;
  metodoPago?: string | null;
  total?: number;
  montoRecibido?: number;
  folioPago?: string | null;
}

const iso = (d: Date) =>
  d.getFullYear() +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0');

@Component({
  selector: 'app-historial-ventas-diseno',
  imports: [FormsModule, ...VALIDACION_FORMULARIOS, CurrencyPipe, Modal, RouterLink],
  templateUrl: './historial-ventas.html',
  styleUrl: '../../styles/estilos-revision.css',
})
export class HistorialVentasDiseno implements OnInit, OnDestroy {
  @Input() embebido = false;
  @Input() soloHoy = false;
  @Input() titulo = 'Historial de ventas';
  @Input() efectivoEsperado = 0;
  @Input() mostrarResumen = true;
  private api = inject(Api);
  private auth = inject(Auth);
  /** Con sesión real consulta la API; en modo demostración muestra ventas de muestra. */
  readonly real = !this.auth.demo();
  puedeGenerarReporte() {
    return this.auth.tienePermiso('reportes.generar');
  }
  puedeGenerarTicket() {
    return this.auth.tienePermiso('tickets.generar');
  }
  formulario = viewChild(ValidarFormulario);
  readonly reglaFecha: ReglasCampo = { obligatorio: true, tipo: 'date' };
  reglaFin(): ReglasCampo {
    return { ...this.reglaFecha, validar: (valor) => this.inicio && valor < this.inicio
      ? 'La fecha final debe ser igual o posterior a la inicial.' : '' };
  }
  inicio = this.real ? iso(new Date(new Date().getFullYear(), new Date().getMonth(), 1)) : '2026-10-01';
  fin = this.real ? iso(new Date()) : '2026-10-31';
  error = signal('');
  cargando = signal(false);
  selected = signal<Venta | null>(null);
  detalleError = signal('');
  productosReporte = signal<ProductoReporteApi[]>([]);
  resumenReporte = signal<ResumenReporteApi | null>(null);
  pagina = signal(1);
  readonly opcionesPagina = [10, 25, 50, 100];
  tamanioPagina = signal(10);
  private actualizacion?: ReturnType<typeof setInterval>;
  private readonly alVolverVisible = () => {
    if (document.visibilityState === 'visible' && this.real && !this.cargando()) void this.buscar();
  };
  periodo: 'hoy' | 'mes' | 'mes-anterior' | 'anio' | 'personalizado' = 'mes';
  private muestra: Venta[] = [
    {
      id: 1042,
      fecha: '2026-10-14',
      hora: '14:12',
      usuario: 'mlopez',
      metodo: 'Efectivo',
      estado: 'Cobrado',
      total: 103,
      items: [
        { descripcion: 'Copias B/N Carta', cantidad: 50, precioUnitario: 1, importe: 50 },
        { descripcion: 'Impresión Color Carta', cantidad: 3, precioUnitario: 6, importe: 18 },
        { descripcion: 'Cuaderno Profesional Raya', cantidad: 1, precioUnitario: 35, importe: 35 },
      ],
    },
    {
      id: 1041,
      fecha: '2026-10-13',
      hora: '11:50',
      usuario: 'cdiaz',
      metodo: 'Tarjeta',
      estado: 'Cobrado',
      total: 248,
      items: [
        { descripcion: 'Cuaderno', cantidad: 4, precioUnitario: 35, importe: 140 },
        { descripcion: 'Pluma azul', cantidad: 6, precioUnitario: 8, importe: 48 },
        { descripcion: 'Impresión color', cantidad: 10, precioUnitario: 6, importe: 60 },
      ],
    },
    {
      id: 1040,
      fecha: '2026-10-12',
      hora: '11:20',
      usuario: 'cdiaz',
      metodo: 'Efectivo',
      estado: 'Cobrado',
      total: 65,
      items: [
        { descripcion: 'Cuaderno', cantidad: 1, precioUnitario: 35, importe: 35 },
        { descripcion: 'Copias B/N Carta', cantidad: 30, precioUnitario: 1, importe: 30 },
      ],
    },
  ];
  resultados = signal<Venta[]>(this.muestra);

  ngOnInit() {
    if (this.soloHoy) this.configurarSoloHoy();
    if (this.real || this.soloHoy) void this.buscar();
    if (this.real) {
      // Mantiene la lista actualizada si se cobra desde otra pestaña o módulo.
      this.actualizacion = setInterval(() => {
        if (!this.cargando()) void this.buscar();
      }, 15_000);
      document.addEventListener('visibilitychange', this.alVolverVisible);
    }
  }

  ngOnDestroy() {
    if (this.actualizacion) clearInterval(this.actualizacion);
    document.removeEventListener('visibilitychange', this.alVolverVisible);
  }

  private configurarSoloHoy() {
    // En demostración se usa el día de la venta de muestra más reciente.
    const fecha = this.real ? new Date() : new Date(2026, 9, 14);
    this.inicio = this.fin = iso(fecha);
    this.periodo = 'hoy';
  }

  async buscar() {
    if (this.cargando()) return;
    if (validarValor(this.inicio, this.reglaFecha) || validarValor(this.fin, this.reglaFin())) return;
    this.error.set(
      this.inicio && this.fin && this.inicio > this.fin
        ? 'La fecha inicial debe ser anterior a la final.'
        : '',
    );
    if (this.error()) return;
    if (!this.real) {
      this.resultados.set(
        this.muestra.filter(
          (v) => (!this.inicio || v.fecha >= this.inicio) && (!this.fin || v.fecha <= this.fin),
        ),
      );
      this.productosReporte.set([]);
      this.resumenReporte.set(null);
      this.pagina.set(1);
      return;
    }
    this.cargando.set(true);
    // Evita mostrar ventas de un periodo anterior mientras se consulta el
    // reporte nuevo (o si la API responde con error).
    this.resultados.set([]);
    this.productosReporte.set([]);
    this.resumenReporte.set(null);
    try {
      const ruta = `reportes/ventas?desde=${this.inicio}&hasta=${this.fin}`;
      const reporte = await this.api.get<ReporteVentasApi>(ruta);
      const ventas = reporte.ventas ?? [];
      this.resultados.set(
        ventas.map((v) => ({
          id: v.idVenta,
          fecha: String(v.fechaHora ?? '').slice(0, 10),
          hora: String(v.fechaHora ?? '').slice(11, 16) || '—',
          usuario: v.usuario,
          metodo: v.metodoPago ?? '—',
          estado: v.estado,
          total: v.total,
          items: [],
        })),
      );
      this.productosReporte.set(reporte.productosMasVendidos ?? []);
      this.resumenReporte.set(reporte.resumen ?? null);
      this.pagina.set(1);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.cargando.set(false);
    }
  }

  hoy() {
    this.aplicarPeriodo('hoy');
  }

  aplicarPeriodo(periodo: 'hoy' | 'mes' | 'mes-anterior' | 'anio' | 'personalizado') {
    if (this.soloHoy) return;
    this.periodo = periodo;
    if (periodo === 'personalizado') return;

    // En demostración usamos octubre de 2026, que es el periodo de los datos de muestra.
    const referencia = this.real ? new Date() : new Date(2026, 9, 31);
    const anio = referencia.getFullYear();
    const mes = referencia.getMonth();
    if (periodo === 'hoy') {
      this.inicio = this.fin = iso(referencia);
    } else if (periodo === 'mes') {
      this.inicio = iso(new Date(anio, mes, 1));
      this.fin = iso(referencia);
    } else if (periodo === 'mes-anterior') {
      this.inicio = iso(new Date(anio, mes - 1, 1));
      this.fin = iso(new Date(anio, mes, 0));
    } else {
      this.inicio = iso(new Date(anio, 0, 1));
      this.fin = iso(referencia);
    }
    void this.buscar();
  }

  generarReporte() {
    if (!this.puedeGenerarReporte()) return;
    if (this.formulario() && !this.formulario()!.validar()) return;
    const ventana = window.open('', '_blank');
    if (!ventana) {
      this.error.set('Permite las ventanas emergentes para generar el reporte.');
      return;
    }
    const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
    const porcentaje = new Intl.NumberFormat('es-MX', {
      style: 'percent',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const escapar = (valor: unknown) =>
      String(valor ?? '').replace(/[&<>"']/g, (caracter) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[caracter] || caracter);
    const usuario = this.auth.usuario();
    const nombreUsuario = usuario
      ? `${usuario.nombres} ${usuario.apellidoPaterno}`.trim() || usuario.username
      : 'Usuario General';
    const generado = new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date());
    const filas = this.resultados().length
      ? this.resultados()
          .map(
            (venta) => {
              const comentario =
                venta.estado === 'Cobrado' ? 'Venta cobrada' : `Venta ${venta.estado.toLowerCase()}`;
              return `<tr><td>${escapar(this.fechaVisible(venta.fecha))}</td><td>${escapar(venta.hora)}</td><td>#${venta.id}</td><td>${escapar(comentario)}</td><td>${escapar(venta.metodo)}</td><td>${escapar(venta.usuario)}</td><td class="monetario">${moneda.format(venta.total)}</td></tr>`;
            },
          )
          .join('')
      : '<tr><td colspan="7">No hay ventas en el periodo seleccionado.</td></tr>';
    const productos = this.productosMasVendidos();
    const graficaProductos = this.graficaBarrasSvg(productos, escapar);
    const totalUnidades = productos.reduce((total, producto) => total + Number(producto.cantidad || 0), 0);
    const filasProductos = productos.length
      ? productos
          .map((producto, indice) => {
            const importeApi = (producto as ProductoReporteApi & { importe?: number; total?: number }).importe ??
              (producto as ProductoReporteApi & { importe?: number; total?: number }).total;
            const importeLocal = this.resultados()
              .flatMap((venta) => venta.items)
              .filter((item) => item.descripcion === producto.nombre)
              .reduce((total, item) => total + Number(item.importe || 0), 0);
            const tieneImporte = importeApi !== undefined && importeApi !== null;
            const importe = tieneImporte ? Number(importeApi) : importeLocal;
            const textoImporte = tieneImporte || importeLocal > 0 ? moneda.format(importe) : '—';
            const participacion = totalUnidades ? Number(producto.cantidad || 0) / totalUnidades : 0;
            return `<tr><td>${indice + 1}</td><td>${escapar(producto.nombre)}</td><td class="numerico">${producto.cantidad}</td><td class="monetario">${textoImporte}</td><td class="numerico">${porcentaje.format(participacion)}</td></tr>`;
          })
          .join('')
      : '<tr><td colspan="5">No hay productos vendidos en el periodo seleccionado.</td></tr>';
    const participacionTop = totalUnidades ? porcentaje.format(1) : porcentaje.format(0);
    ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Reporte de movimientos de caja</title><style>
      @page{size:letter;margin:12mm}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#1f302b;font-family:Arial,Helvetica,sans-serif;font-size:10px}.hoja{position:relative;min-height:245mm;padding-bottom:14mm;break-after:page}.hoja:last-child{break-after:auto}.encabezado{display:grid;grid-template-columns:1fr 1.6fr 1fr;align-items:start;border-top:1px solid #8d9791;border-bottom:1px solid #8d9791;padding:7px 0 6px}.marca{font-size:12px;font-weight:700;letter-spacing:.03em}.titulo-header{text-align:center;font-weight:700;font-size:11px}.periodo{text-align:right;font-size:9px}.meta{display:flex;justify-content:space-between;border-bottom:1px solid #b8beb9;padding:6px 0;font-size:9px}.meta strong{font-weight:700}.subtitulo{font-weight:700;font-size:12px;margin:13px 0 6px;border-bottom:1px solid #b8beb9;padding-bottom:5px}p{margin:4px 0;color:#384c45;line-height:1.35}.descripcion{font-size:9px;margin:8px 0 12px}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8.5px}th{background:#0d5c9e;color:#fff;font-weight:700;text-align:left;padding:4px 5px;border:1px solid #0d5c9e}td{padding:4px 5px;border-bottom:1px solid #d6dcd7;vertical-align:top;overflow-wrap:anywhere}tbody tr:nth-child(even){background:#f3f5f3}.monetario{text-align:right;white-space:nowrap}.numerico{text-align:right;white-space:nowrap}.ventas th:nth-child(1){width:11%}.ventas th:nth-child(2){width:8%}.ventas th:nth-child(3){width:11%}.ventas th:nth-child(4){width:27%}.ventas th:nth-child(5){width:12%}.ventas th:nth-child(6){width:16%}.ventas th:nth-child(7){width:15%}.grafica{border:1px solid #cbd5cf;padding:8px 10px;margin:10px 0 12px;break-inside:avoid}.grafica h2{font-size:12px;margin:0 0 3px}.grafica p{font-size:9px;margin:0 0 5px}.grafica-barras{display:block;width:100%;height:auto;min-height:180px}.grafica-barras .eje{stroke:#c9d3cd;stroke-width:1}.grafica-barras .barra{fill:#0b6b2a}.grafica-barras .barra.sin-datos{fill:#bdc9c1}.grafica-barras text{font-family:Arial,sans-serif;fill:#36594d;font-size:10px}.grafica-barras .valor{font-weight:bold;fill:#0b6b2a}.productos th:nth-child(1){width:8%}.productos th:nth-child(2){width:42%}.productos th:nth-child(3){width:16%}.productos th:nth-child(4){width:19%}.productos th:nth-child(5){width:15%}.conclusiones{margin-top:12px;border-top:1px solid #8d9791;padding-top:8px;font-size:9px}.total-general{display:flex;justify-content:space-between;align-items:center;border-top:1px solid #1f302b;border-bottom:1px solid #1f302b;margin-top:14px;padding:7px 0;font-size:11px;font-weight:700}.total-general strong{font-size:14px}.pie-pagina{position:absolute;bottom:0;left:0;right:0;border-top:1px solid #8d9791;padding-top:4px;display:flex;justify-content:space-between;color:#51645c;font-size:8px}.pagina:after{content:'Página ' counter(page) ' / ' counter(pages)}@media print{button{display:none}}
    </style></head><body><section class="hoja"><header class="encabezado"><div class="marca">PAPELERÍA SOL</div><div class="titulo-header">Reporte de movimientos de caja</div><div class="periodo"><strong>Periodo:</strong> ${escapar(this.fechaVisible(this.inicio))} - ${escapar(this.fechaVisible(this.fin))}</div></header><div class="meta"><span><strong>Usuario:</strong> ${escapar(nombreUsuario)}</span><span><strong>Generado:</strong> ${escapar(generado)}</span></div><h2 class="subtitulo">Todas las ventas del periodo</h2><table class="ventas"><thead><tr><th>Fecha</th><th>Hora</th><th>ID venta</th><th>Comentario</th><th>Método</th><th>Usuario</th><th>Total</th></tr></thead><tbody>${filas}</tbody></table><div class="total-general"><span>Total general</span><strong>${moneda.format(this.ingreso)}</strong></div><footer class="pie-pagina"><span>Generado desde Papelería Sol</span><span class="pagina"></span></footer></section><section class="hoja"><header class="encabezado"><div class="marca">PAPELERÍA SOL</div><div class="titulo-header">Análisis de productos más vendidos</div><div class="periodo"><strong>Periodo:</strong> ${escapar(this.fechaVisible(this.inicio))} - ${escapar(this.fechaVisible(this.fin))}</div></header><div class="meta"><span><strong>Usuario:</strong> ${escapar(nombreUsuario)}</span><span><strong>Generado:</strong> ${escapar(generado)}</span></div><p class="descripcion">Durante el periodo del ${escapar(this.fechaVisible(this.inicio))} al ${escapar(this.fechaVisible(this.fin))} se muestran los 10 productos con mayor número de unidades vendidas, ordenados de mayor a menor.</p><section class="grafica"><h2>Unidades vendidas por producto</h2><p>Los productos se ordenan por cantidad de unidades vendidas.</p>${graficaProductos}</section><table class="productos"><thead><tr><th>No.</th><th>Producto</th><th>Unidades</th><th>Importe</th><th>Participación</th></tr></thead><tbody>${filasProductos}</tbody></table><div class="conclusiones"><strong>Conclusión:</strong><p>Los productos mostrados concentran el ${participacionTop} de las unidades registradas entre los productos incluidos en este análisis.</p></div><footer class="pie-pagina"><span>Generado desde Papelería Sol</span><span class="pagina"></span></footer></section></body></html>`);
    ventana.document.close();
    ventana.focus();
    ventana.print();
  }

  ventasPagina() {
    const inicio = (this.pagina() - 1) * this.tamanioPagina();
    return this.resultados().slice(inicio, inicio + this.tamanioPagina());
  }

  /** Usa el ranking del backend cuando hay sesión real y la muestra en demostración. */
  private productosMasVendidos() {
    if (this.real && this.productosReporte().length) return this.productosReporte().slice(0, 10);
    const acumulado = new Map<string, number>();
    for (const venta of this.resultados()) {
      for (const item of venta.items) {
        acumulado.set(item.descripcion, (acumulado.get(item.descripcion) || 0) + item.cantidad);
      }
    }
    const ordenados = [...acumulado.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([nombre, cantidad]) => ({ nombre, cantidad }));
    return ordenados.length
      ? ordenados
      : [{ nombre: 'Sin datos', cantidad: 0 }];
  }

  private graficaBarrasSvg(
    productos: { nombre: string; cantidad: number }[],
    escapar: (valor: unknown) => string,
  ) {
    const ancho = 760;
    const alto = 290;
    const margenIzquierdo = 24;
    const margenDerecho = 24;
    const margenSuperior = 24;
    const margenInferior = 72;
    const altoGrafica = alto - margenSuperior - margenInferior;
    const anchoGrafica = ancho - margenIzquierdo - margenDerecho;
    const maximo = Math.max(...productos.map((producto) => producto.cantidad), 1);
    const espacio = anchoGrafica / productos.length;
    const anchoBarra = Math.min(74, espacio * 0.58);
    const lineas = [0, 0.25, 0.5, 0.75, 1]
      .map((proporcion) => {
        const y = margenSuperior + altoGrafica - altoGrafica * proporcion;
        return `<line class="eje" x1="${margenIzquierdo}" y1="${y}" x2="${ancho - margenDerecho}" y2="${y}" />`;
      })
      .join('');
    const barras = productos
      .map((producto, indice) => {
        const altoBarra = producto.cantidad ? Math.max(4, (producto.cantidad / maximo) * altoGrafica) : 3;
        const x = margenIzquierdo + indice * espacio + (espacio - anchoBarra) / 2;
        const y = margenSuperior + altoGrafica - altoBarra;
        const etiqueta = escapar(producto.nombre.length > 20 ? producto.nombre.slice(0, 19) + '…' : producto.nombre);
        const valor = producto.cantidad || '—';
        return `<g><title>${escapar(producto.nombre)}: ${valor}</title><rect class="barra${producto.cantidad ? '' : ' sin-datos'}" x="${x}" y="${y}" width="${anchoBarra}" height="${altoBarra}" rx="5" /><text class="valor" x="${x + anchoBarra / 2}" y="${y - 7}" text-anchor="middle">${valor}</text><text x="${x + anchoBarra / 2}" y="${alto - 29}" text-anchor="middle" transform="rotate(-25 ${x + anchoBarra / 2} ${alto - 29})">${etiqueta}</text></g>`;
      })
      .join('');
    return `<svg class="grafica-barras" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Gráfica de barras de los diez productos más vendidos">${lineas}${barras}</svg>`;
  }
  totalPaginas() {
    return Math.max(1, Math.ceil(this.resultados().length / this.tamanioPagina()));
  }
  inicioVisible() {
    return this.resultados().length ? (this.pagina() - 1) * this.tamanioPagina() + 1 : 0;
  }
  finVisible() {
    return Math.min(this.pagina() * this.tamanioPagina(), this.resultados().length);
  }
  cambiarTamanioPagina(valor: number | string) {
    const tamanio = Number(valor);
    if (this.opcionesPagina.includes(tamanio)) this.tamanioPagina.set(tamanio);
    this.pagina.set(1);
  }
  fechaVisible(fecha: string) {
    const [anio, mes, dia] = fecha.split('-');
    return anio && mes && dia ? `${dia}/${mes}/${anio}` : fecha;
  }
  textoVentas() {
    const total = this.resultados().length;
    return `${total} ${total === 1 ? 'venta encontrada' : 'ventas encontradas'}`;
  }
  irPagina(pagina: number) {
    if (pagina >= 1 && pagina <= this.totalPaginas()) this.pagina.set(pagina);
  }

  /** Total de las ventas cobradas; las pendientes y canceladas no son ingreso. */
  get ingreso() {
    const resumen = this.resumenReporte();
    if (this.real && resumen) return Number(resumen.ingresoTotal || 0);
    return this.resultados()
      .filter((v) => v.estado === 'Cobrado')
      .reduce((s, v) => s + v.total, 0);
  }
  get cobradas() {
    const resumen = this.resumenReporte();
    if (this.real && resumen) return Number(resumen.ticketsCobrados || 0);
    return this.resultados().filter((v) => v.estado === 'Cobrado').length;
  }
  get promedio() {
    const resumen = this.resumenReporte();
    if (this.real && resumen) return Number(resumen.ticketPromedio || 0);
    return this.cobradas ? this.ingreso / this.cobradas : 0;
  }

  async detalle(v: Venta, m: Modal) {
    this.selected.set(v);
    this.detalleError.set('');
    m.abrir();
    if (!this.real || v.items.length) return;
    try {
      const d = await this.api.get<DetalleApi>(`ventas/${v.id}`);
      this.selected.set({
        ...v,
        items: d.lineas,
        usuario: d.usuario ?? v.usuario,
        metodo: d.metodoPago ?? v.metodo,
        total: d.total ?? v.total,
        montoRecibido: d.montoRecibido,
        folioPago: d.folioPago,
      });
    } catch (e) {
      this.detalleError.set(mensajeError(e));
    }
  }

  imprimirTicket(venta: Venta) {
    if (!this.puedeGenerarTicket()) return;
    if (!venta.items.length) {
      this.detalleError.set('Espera a que cargue el detalle de la venta para imprimir el ticket.');
      return;
    }
    const ventana = window.open('', '_blank', 'width=420,height=720');
    if (!ventana) {
      this.detalleError.set('Permite las ventanas emergentes para imprimir el ticket.');
      return;
    }
    const moneda = new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
    });
    const escapar = (valor: unknown) =>
      String(valor ?? '').replace(/[&<>"']/g, (caracter) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[caracter] || caracter);
    const filas = venta.items.map((item) => `<tr>
      <td class="descripcion">${escapar(item.descripcion)}</td>
      <td class="cantidad">${item.cantidad}</td>
      <td class="importe">${moneda.format(item.precioUnitario)}</td>
      <td class="importe">${moneda.format(item.importe)}</td>
    </tr>`).join('');
    const fecha = `${this.fechaVisible(venta.fecha)} · ${venta.hora}`;
    const esEfectivo = venta.metodo.trim().toLocaleLowerCase() === 'efectivo';
    const pago = esEfectivo && venta.montoRecibido != null
      ? `<div class="linea"><span>Recibido</span><span>${moneda.format(venta.montoRecibido)}</span></div>
         <div class="linea"><span>Cambio</span><span>${moneda.format(Math.max(0, venta.montoRecibido - venta.total))}</span></div>`
      : venta.folioPago
        ? `<div class="linea"><span>Referencia</span><span>${escapar(venta.folioPago)}</span></div>`
        : '';
    ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Ticket #${escapar(venta.id)}</title><style>
      @page{size:80mm auto;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#111;font-family:Arial,Helvetica,sans-serif;font-size:11px}body{width:80mm;padding:5mm 4mm}.ticket{text-align:left}.encabezado{text-align:center;border-bottom:1px dashed #111;padding-bottom:4mm;margin-bottom:3mm}.empresa{font-size:17px;font-weight:700;letter-spacing:.04em}.subtitulo{font-size:11px;margin-top:2mm}.datos{font-size:10px;border-bottom:1px dashed #111;padding-bottom:3mm;margin-bottom:3mm}.linea{display:flex;justify-content:space-between;gap:8px;margin:1.5mm 0}.linea span:last-child{text-align:right}.tabla{width:100%;border-collapse:collapse;table-layout:fixed;font-size:10px}.tabla th{border-bottom:1px solid #111;padding:1.5mm 0;text-align:left}.tabla td{padding:1.5mm 0;vertical-align:top;border-bottom:1px dotted #aaa}.tabla .descripcion{width:43%;overflow-wrap:anywhere}.tabla .cantidad{width:12%;text-align:center}.tabla .importe{width:22.5%;text-align:right;white-space:nowrap}.totales{border-top:1px dashed #111;margin-top:3mm;padding-top:2mm}.total{font-size:15px;font-weight:700;border-top:1px solid #111;border-bottom:1px solid #111;padding:2mm 0;margin-top:2mm}.pie{text-align:center;border-top:1px dashed #111;margin-top:4mm;padding-top:3mm;font-size:10px;line-height:1.4}.no-print{display:none}@media print{body{width:80mm}}
    </style></head><body><main class="ticket"><header class="encabezado"><div class="empresa">PAPELERÍA SOL</div><div class="subtitulo">Ticket de venta #${escapar(venta.id)}</div></header><section class="datos"><div class="linea"><span>Fecha y hora</span><span>${escapar(fecha)}</span></div><div class="linea"><span>Cajero</span><span>${escapar(venta.usuario)}</span></div><div class="linea"><span>Método de pago</span><span>${escapar(venta.metodo)}</span></div>${pago}</section><table class="tabla"><thead><tr><th class="descripcion">Descripción</th><th class="cantidad">Cant.</th><th class="importe">P. unit.</th><th class="importe">Importe</th></tr></thead><tbody>${filas}</tbody></table><section class="totales"><div class="linea total"><span>TOTAL</span><span>${moneda.format(venta.total)}</span></div></section><footer class="pie">Gracias por su compra.<br>Papelería Sol</footer></main></body></html>`);
    ventana.document.close();
    ventana.focus();
    ventana.setTimeout(() => ventana.print(), 150);
  }
}

