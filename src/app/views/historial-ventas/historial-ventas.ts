import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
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
}

const iso = (d: Date) =>
  d.getFullYear() +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0');

@Component({
  selector: 'app-historial-ventas-diseno',
  imports: [FormsModule, CurrencyPipe, Modal, RouterLink],
  templateUrl: './historial-ventas.html',
  styleUrl: '../../styles/estilos-revision.css',
})
export class HistorialVentasDiseno implements OnInit {
  @Input() embebido = false;
  @Input() soloHoy = false;
  @Input() titulo = 'Historial de ventas';
  @Input() efectivoEsperado = 0;
  @Input() mostrarResumen = true;
  private api = inject(Api);
  private auth = inject(Auth);
  /** Con sesión real consulta la API; en modo demostración muestra ventas de muestra. */
  readonly real = !this.auth.demo();
  inicio = this.real ? iso(new Date(new Date().getFullYear(), new Date().getMonth(), 1)) : '2026-10-01';
  fin = this.real ? iso(new Date()) : '2026-10-31';
  error = signal('');
  cargando = signal(false);
  selected = signal<Venta | null>(null);
  detalleError = signal('');
  productosReporte = signal<ProductoReporteApi[]>([]);
  resumenReporte = signal<ResumenReporteApi | null>(null);
  pagina = signal(1);
  readonly tamanioPagina = 10;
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
  }

  private configurarSoloHoy() {
    // En demostración se usa el día de la venta de muestra más reciente.
    const fecha = this.real ? new Date() : new Date(2026, 9, 14);
    this.inicio = this.fin = iso(fecha);
    this.periodo = 'hoy';
  }

  async buscar() {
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
    try {
      const ruta = `reportes/ventas?desde=${this.inicio}&hasta=${this.fin}`;
      const reporte = await this.api.get<ReporteVentasApi>(ruta);
      const ventas = reporte.ventas ?? [];
      this.resultados.set(
        ventas.map((v) => ({
          id: v.idVenta,
          fecha: v.fechaHora.slice(0, 10),
          hora: v.fechaHora.slice(11, 16),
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
    const ventana = window.open('', '_blank');
    if (!ventana) {
      this.error.set('Permite las ventanas emergentes para generar el reporte.');
      return;
    }
    const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
    const escapar = (valor: unknown) =>
      String(valor ?? '').replace(/[&<>"']/g, (caracter) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[caracter] || caracter);
    const filas = this.resultados().length
      ? this.resultados()
          .map(
            (venta) => `<tr><td>#${venta.id}</td><td>${escapar(this.fechaVisible(venta.fecha))} ${escapar(venta.hora)}</td><td>${escapar(venta.usuario)}</td><td>${escapar(venta.metodo)}</td><td>${escapar(venta.estado)}</td><td>${moneda.format(venta.total)}</td></tr>`,
          )
          .join('')
      : '<tr><td colspan="6">No hay ventas en el periodo seleccionado.</td></tr>';
    const productos = this.productosMasVendidos();
    const graficaProductos = this.graficaBarrasSvg(productos, escapar);
    ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Reporte de ventas</title><style>
      body{font-family:Arial,sans-serif;color:#214d4b;margin:32px}h1{margin-bottom:4px}h2{margin:0 0 6px}p{color:#58716f}.resumen{display:flex;gap:28px;margin:24px 0;padding:16px;background:#edf4ef;border-radius:8px}.resumen strong{display:block;font-size:20px;margin-top:5px}.grafica{margin:24px 0;padding:16px;border:1px solid #dbe5df;border-radius:8px;break-inside:avoid}.grafica p{margin:0 0 14px;font-size:12px}.grafica-barras{display:block;width:100%;height:auto;min-height:250px}.grafica-barras .eje{stroke:#b8cbc2;stroke-width:1}.grafica-barras .barra{fill:#30735f}.grafica-barras .barra.sin-datos{fill:#cbd9d2}.grafica-barras text{font-family:Arial,sans-serif;fill:#36594d;font-size:11px}.grafica-barras .valor{font-weight:bold;fill:#30735f}table{width:100%;border-collapse:collapse;font-size:12px}th{background:#edf4ef;text-align:left}th,td{padding:9px;border:1px solid #dbe5df}footer{margin-top:24px;color:#58716f;font-size:11px}@media print{button{display:none}}
    </style></head><body><h1>Reporte de ventas</h1><p>Periodo: ${escapar(this.fechaVisible(this.inicio))} al ${escapar(this.fechaVisible(this.fin))}</p><div class="resumen"><div>Ingreso total<strong>${moneda.format(this.ingreso)}</strong></div><div>Tickets cobrados<strong>${this.cobradas}</strong></div><div>Ticket promedio<strong>${moneda.format(this.promedio)}</strong></div></div><section class="grafica"><h2>5 productos más vendidos</h2><p>Unidades vendidas en el periodo seleccionado.</p>${graficaProductos}</section><table><thead><tr><th>ID venta</th><th>Fecha / hora</th><th>Cobró</th><th>Método</th><th>Estado</th><th>Total</th></tr></thead><tbody>${filas}</tbody></table><footer>Generado desde Papelería Sol</footer></body></html>`);
    ventana.document.close();
    ventana.focus();
    ventana.print();
  }

  ventasPagina() {
    const inicio = (this.pagina() - 1) * this.tamanioPagina;
    return this.resultados().slice(inicio, inicio + this.tamanioPagina);
  }

  /** Usa el ranking del backend cuando hay sesión real y la muestra en demostración. */
  private productosMasVendidos() {
    if (this.real && this.productosReporte().length) return this.productosReporte();
    const acumulado = new Map<string, number>();
    for (const venta of this.resultados()) {
      for (const item of venta.items) {
        acumulado.set(item.descripcion, (acumulado.get(item.descripcion) || 0) + item.cantidad);
      }
    }
    const ordenados = [...acumulado.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([nombre, cantidad]) => ({ nombre, cantidad }));
    return Array.from({ length: 5 }, (_, indice) => ordenados[indice] || { nombre: 'Sin datos', cantidad: 0 });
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
    return `<svg class="grafica-barras" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Gráfica de barras de los cinco productos más vendidos">${lineas}${barras}</svg>`;
  }
  totalPaginas() {
    return Math.max(1, Math.ceil(this.resultados().length / this.tamanioPagina));
  }
  inicioVisible() {
    return this.resultados().length ? (this.pagina() - 1) * this.tamanioPagina + 1 : 0;
  }
  finVisible() {
    return Math.min(this.pagina() * this.tamanioPagina, this.resultados().length);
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
      this.selected.set({ ...v, items: d.lineas });
    } catch (e) {
      this.detalleError.set(mensajeError(e));
    }
  }
}

