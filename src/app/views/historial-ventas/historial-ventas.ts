import { Component, Input, OnDestroy, OnInit, inject, signal, viewChild } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { VALIDACION_FORMULARIOS, ValidarFormulario } from '../../components/formularios/validacion-campo';
import { ReglasCampo, validarValor } from '../../components/formularios/reglas-campo';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, mensajeError } from '../../services/api';
import { Auth } from '../../services/auth';
import { AnalisisIaApi, ReporteIa } from '../../services/reporte-ia';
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
  ticketMinimo?: number;
  ticketMaximo?: number;
  ingresoProductos?: number;
  utilidadProductos?: number;
  ingresoServicios?: number;
  ingresoRentaComputo?: number;
}
interface MetodoReporteApi {
  metodo: string;
  tipo: string;
  tickets: number;
  total: number;
}
interface StockBajoApi {
  idProducto: number;
  codigoBarras: string;
  nombre: string;
  stockActual: number;
  stockMinimo: number;
  faltante: number;
}
interface ReporteVentasApi {
  sucursal?: string;
  ventas: VentaApi[];
  metodosPago?: MetodoReporteApi[];
  productosMasVendidos: ProductoReporteApi[];
  stockBajo?: StockBajoApi[];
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
  private reporteIa = inject(ReporteIa);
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
  sucursalNombre = signal('');
  productosReporte = signal<ProductoReporteApi[]>([]);
  resumenReporte = signal<ResumenReporteApi | null>(null);
  metodosReporte = signal<MetodoReporteApi[]>([]);
  stockBajoReporte = signal<StockBajoApi[]>([]);
  analisisIA = this.reporteIa.analisis;
  iaVisible = this.reporteIa.visible;
  etiquetaPeriodoAnalisis = this.reporteIa.etiquetaPeriodo;
  analizandoIA = signal(false);
  errorIA = this.reporteIa.error;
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

  private claveUsuario() {
    const u = this.auth.usuario();
    return this.real && u ? `${u.idUsuario}:${u.idSucursal}` : 'demo';
  }

  private rangoLegible() {
    return `${this.fechaVisible(this.inicio)} – ${this.fechaVisible(this.fin)}`;
  }

  cerrarAnalisisIA() {
    this.reporteIa.cerrar();
  }

  ngOnInit() {
    this.reporteIa.asegurarUsuario(this.claveUsuario());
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
      this.metodosReporte.set([]);
      this.stockBajoReporte.set([]);
      this.pagina.set(1);
      return;
    }
    this.cargando.set(true);
    // Evita mostrar ventas de un periodo anterior mientras se consulta el
    // reporte nuevo (o si la API responde con error).
    this.resultados.set([]);
    this.productosReporte.set([]);
    this.resumenReporte.set(null);
    this.metodosReporte.set([]);
    this.stockBajoReporte.set([]);
    this.errorIA.set('');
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
      this.sucursalNombre.set(reporte.sucursal ?? '');
      this.productosReporte.set(reporte.productosMasVendidos ?? []);
      this.resumenReporte.set(reporte.resumen ?? null);
      this.metodosReporte.set(reporte.metodosPago ?? []);
      this.stockBajoReporte.set(reporte.stockBajo ?? []);
      this.pagina.set(1);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.cargando.set(false);
    }
  }

  async analizarConIA(silencioso = false) {
    if (this.analizandoIA()) return;
    if (validarValor(this.inicio, this.reglaFecha) || validarValor(this.fin, this.reglaFin())) return;
    const clave = `${this.inicio}|${this.fin}`;
    const usuario = this.claveUsuario();
    const etiqueta = this.rangoLegible();
    if (!this.real) {
      this.reporteIa.guardar(
        this.analisisLocalRespaldo('Vista previa en modo demostración.'),
        clave,
        etiqueta,
        usuario,
        !silencioso || this.iaVisible(),
      );
      return;
    }
    this.analizandoIA.set(true);
    if (!silencioso) this.errorIA.set('');
    try {
      const analisis = await this.api.get<AnalisisIaApi>(
        `reportes/analisis?desde=${this.inicio}&hasta=${this.fin}`,
      );
      this.reporteIa.guardar(analisis, clave, etiqueta, usuario, !silencioso || this.iaVisible());
    } catch (e) {
      if (!silencioso) this.errorIA.set(mensajeError(e));
      if (!this.analisisIA() || this.reporteIa.periodo() !== clave || this.analisisIA()?.origen !== 'ia') {
        this.reporteIa.guardar(
          this.analisisLocalRespaldo('No se pudo conectar con la IA; se muestra el resumen automático.'),
          clave,
          etiqueta,
          usuario,
          !silencioso || this.iaVisible(),
        );
      }
    } finally {
      this.analizandoIA.set(false);
    }
  }

  private analisisLocalRespaldo(aviso: string): AnalisisIaApi {
    const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
    const top = this.productosMasVendidos()[0];
    return {
      origen: 'respaldo',
      modelo: 'local',
      resumenEjecutivo: this.cobradas
        ? `Se registraron ${this.cobradas} ventas cobradas por ${moneda.format(this.ingreso)} (promedio de ${moneda.format(this.promedio)} por ticket), con utilidad estimada en productos de ${moneda.format(this.utilidad)}.`
        : 'No se registraron ventas cobradas en el periodo seleccionado.',
      focosAtencion: [
        top && top.cantidad > 0
          ? `Concepto con mayor demanda: ${top.nombre} (${top.cantidad} unidades).`
          : 'Sin movimiento suficiente de productos en el rango consultado.',
        this.stockBajoReporte().length
          ? `Hay ${this.stockBajoReporte().length} productos por debajo o en el límite del stock mínimo.`
          : 'Todos los productos activos superan su stock mínimo configurado.',
      ],
      recomendaciones: [
        this.stockBajoReporte().length
          ? `Priorizar reposición de ${this.stockBajoReporte()[0].nombre} (${this.stockBajoReporte()[0].stockActual} disponibles).`
          : 'Mantener el seguimiento semanal del inventario de mayor rotación.',
        'Revisar el desempeño de impresiones y renta de cómputo para impulsar paquetes en mostrador.',
        'Conciliar los importes totales por método de pago al cierre de turno.',
      ],
      aviso,
    };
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

  async generarReporte() {
    if (!this.puedeGenerarReporte()) return;
    if (this.formulario() && !this.formulario()!.validar()) return;
    const ventana = window.open('', '_blank');
    if (!ventana) {
      this.error.set('Permite las ventanas emergentes para generar el reporte.');
      return;
    }
    const clave = `${this.inicio}|${this.fin}`;
    const tieneAnalisisIaVigente = !!this.analisisIA()
      && this.reporteIa.periodo() === clave
      && (!this.real || this.analisisIA()?.origen === 'ia');
    if (!tieneAnalisisIaVigente) {
      ventana.document.write(
        '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Generando reporte…</title></head>'
        + '<body style="font-family:Arial,sans-serif;color:#304b43;padding:32px;background:#f7faf8">'
        + '<h2>Preparando reporte ejecutivo e insights de IA…</h2><p>Un momento por favor.</p></body></html>',
      );
      await this.analizarConIA(true);
    }

    const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
    const porcentaje = new Intl.NumberFormat('es-MX', {
      style: 'percent',
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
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
    const sucursal = this.sucursalNombre() || `Sucursal ${usuario?.idSucursal ?? 1}`;
    const logoUrl = `${window.location.origin}/assets/logo-papeleria-sol-transparente.png`;
    const generado = new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date());

    const resumen = this.resumenReporte();
    const ingresoTotal = this.ingreso;
    const ingProd = Number(resumen?.ingresoProductos ?? ingresoTotal);
    const ingServ = Number(resumen?.ingresoServicios ?? 0);
    const ingPc = Number(resumen?.ingresoRentaComputo ?? 0);
    const totalRubros = ingProd + ingServ + ingPc;
    const pctRubro = (v: number) => (totalRubros > 0 ? Math.round((v / totalRubros) * 1000) / 10 : 0);

    const metodos = this.metodosReporte().length
      ? this.metodosReporte()
      : this.desgloseMetodosLocal();
    const totalMetodos = metodos.reduce((s, m) => s + Number(m.total || 0), 0);
    const metodoLider = metodos[0];
    const pctMetodoLider = metodoLider && totalMetodos > 0
      ? porcentaje.format(Number(metodoLider.total || 0) / totalMetodos)
      : '0.0%';

    const barraRubros = totalRubros > 0
      ? `<div class="barra-apilada"><span style="width:${pctRubro(ingProd)}%;background:#30735f"></span>`
        + `<span style="width:${pctRubro(ingServ)}%;background:#2563eb"></span>`
        + `<span style="width:${pctRubro(ingPc)}%;background:#0d9488"></span></div>`
      : '<div class="barra-apilada"><span style="width:100%;background:#dce5df"></span></div>';

    const coloresMet = ['#15803d', '#2563eb', '#7c3aed', '#0284c7'];
    const barraMetodos = totalMetodos > 0
      ? `<div class="barra-apilada">${metodos.map((m, i) => {
          const w = Math.round((Number(m.total || 0) / totalMetodos) * 1000) / 10;
          return `<span style="width:${w}%;background:${coloresMet[i % coloresMet.length]}"></span>`;
        }).join('')}</div>`
      : '<div class="barra-apilada"><span style="width:100%;background:#dce5df"></span></div>';

    const textoMetodos = metodos.length
      ? metodos.map((m, i) => `<span class="punto" style="background:${coloresMet[i % coloresMet.length]}"></span>${escapar(m.metodo)}: ${moneda.format(Number(m.total || 0))} (${m.tickets})`).join(' · ')
      : 'Sin cobros registrados';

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

    const stockBajo = this.stockBajoReporte();
    const bloqueStock = stockBajo.length
      ? `<h3 class="subtitulo subtitulo-alerta">Alertas de inventario (stock actual ≤ mínimo)</h3>
         <table class="stock-bajo"><thead><tr><th>Producto</th><th class="numerico">Stock actual</th><th class="numerico">Stock mínimo</th><th class="numerico">Faltante</th></tr></thead><tbody>${
           stockBajo.slice(0, 6).map((s) =>
             `<tr><td>${escapar(s.nombre)}</td><td class="numerico">${s.stockActual}</td><td class="numerico">${s.stockMinimo}</td><td class="numerico critica">${s.stockActual === 0 ? 'Agotado' : `-${s.faltante}`}</td></tr>`
           ).join('')
         }</tbody></table>`
      : '<div class="sin-alertas"><strong>Inventario saludable:</strong> Ningún producto activo está por debajo de su stock mínimo.</div>';

    const ia = this.analisisIA() ?? this.analisisLocalRespaldo('');
    const etiquetaIA = ia.origen === 'ia' ? `IA · ${escapar(ia.modelo)}` : 'Resumen automático';
    const focosHtml = ia.focosAtencion.map((f) => `<li>${escapar(f)}</li>`).join('');
    const recsHtml = ia.recomendaciones.map((r) => `<li>${escapar(r)}</li>`).join('');
    const avisoHtml = ia.aviso ? `<p class="ia-aviso">${escapar(ia.aviso)}</p>` : '';

    const filas = this.resultados().length
      ? this.resultados()
          .map((venta) => {
            const comentario =
              venta.estado === 'Cobrado' ? 'Venta cobrada' : `Venta ${venta.estado.toLowerCase()}`;
            return `<tr><td>${escapar(this.fechaVisible(venta.fecha))}</td><td>${escapar(venta.hora)}</td><td>#${venta.id}</td><td>${escapar(comentario)}</td><td>${escapar(venta.metodo)}</td><td>${escapar(venta.usuario)}</td><td class="monetario">${moneda.format(venta.total)}</td></tr>`;
          })
          .join('')
      : '<tr><td colspan="7">No hay ventas en el periodo seleccionado.</td></tr>';

    const rangoTickets = this.cobradas > 0 && resumen?.ticketMinimo !== undefined
      ? `Rango: ${moneda.format(Number(resumen.ticketMinimo || 0))} – ${moneda.format(Number(resumen.ticketMaximo || 0))}`
      : 'Sin rango disponible';
    const margenProd = ingProd > 0 ? porcentaje.format(this.utilidad / ingProd) : '0.0%';

    const encabezadoHtml = (tituloHoja: string) =>
      `<header class="encabezado">`
      + `<div class="marca-bloque"><img class="logo" src="${escapar(logoUrl)}" alt="Papelería Sol" onerror="this.style.display='none'"><div><div class="marca">PAPELERÍA SOL</div><div class="sucursal">${escapar(sucursal)}</div></div></div>`
      + `<div class="titulo-header">${escapar(tituloHoja)}</div>`
      + `<div class="periodo"><strong>Periodo:</strong> ${escapar(this.fechaVisible(this.inicio))} – ${escapar(this.fechaVisible(this.fin))}<br><strong>Generado:</strong> ${escapar(generado)}</div>`
      + `</header>`
      + `<div class="meta"><span><strong>Emitido por:</strong> ${escapar(nombreUsuario)}</span><span><strong>Moneda:</strong> MXN</span></div>`;

    ventana.document.open();
    ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Reporte Ejecutivo · Papelería Sol</title><style>
      @page{size:letter;margin:12mm 12mm 15mm 12mm;@bottom-left{content:"Generado desde Papelería Sol · Reporte Ejecutivo";color:#71847c;font-family:Arial,Helvetica,sans-serif;font-size:8px}@bottom-right{content:"Página " counter(page) " de " counter(pages);color:#304b43;font-family:Arial,Helvetica,sans-serif;font-size:8px;font-weight:700}}
      *{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#304b43;font-family:Arial,Helvetica,sans-serif;font-size:9.5px}
      .hoja{break-after:page}.hoja:last-child{break-after:auto}
      .encabezado{display:grid;grid-template-columns:1.25fr 1.5fr 1.15fr;align-items:center;border-top:3px solid #30735f;border-bottom:1px solid #dce5df;padding:7px 0 6px;gap:8px}
      .marca-bloque{display:flex;align-items:center;gap:8px}.logo{height:30px;width:auto;object-fit:contain}
      .marca{font-size:12px;font-weight:700;color:#30735f;letter-spacing:.03em}.sucursal{font-size:8.5px;color:#71847c}
      .titulo-header{text-align:center;font-weight:700;font-size:11.5px;color:#304b43}.periodo{text-align:right;font-size:8.5px;line-height:1.35;color:#71847c}
      .meta{display:flex;justify-content:space-between;border-bottom:1px solid #dce5df;padding:5px 0;font-size:8.5px;color:#71847c;margin-bottom:8px}
      .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:8px}
      .kpi{background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #30735f;border-radius:6px;padding:7px 9px}
      .kpi-verde{border-left-color:#30735f}.kpi-verde strong{color:#30735f}
      .kpi-azul{border-left-color:#2563eb}.kpi-azul strong{color:#1d4ed8}
      .kpi-teal{border-left-color:#0d9488}.kpi-teal strong{color:#0f766e}
      .kpi-indigo{border-left-color:#4f46e5}.kpi-indigo strong{color:#4338ca}
      .kpi small{display:block;font-size:7.5px;font-weight:700;text-transform:uppercase;color:#64748b;letter-spacing:.03em}
      .kpi strong{display:block;font-size:13px;margin:3px 0 2px}.kpi span{font-size:7.8px;color:#64748b}
      .barras-dobles{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}
      .caja-barra{background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:7px 9px}
      .caja-barra strong{display:block;font-size:8.5px;margin-bottom:5px;color:#1e293b}
      .barra-apilada{display:flex;height:9px;border-radius:5px;overflow:hidden;background:#e2e8f0;margin-bottom:4px}
      .leyenda{font-size:7.8px;color:#475569;line-height:1.35}
      .punto{display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:3px;vertical-align:middle}
      .subtitulo{font-weight:700;font-size:10.5px;color:#304b43;margin:10px 0 5px;border-bottom:1px solid #dce5df;padding-bottom:3px}
      .subtitulo-alerta{color:#991b1b;border-bottom-color:#fecaca}
      .grafica{background:#fff;border:1px solid #e2e8f0;border-radius:6px;padding:7px 9px;margin:4px 0 8px;break-inside:avoid}
      .grafica h2{font-size:10px;margin:0 0 2px;color:#1e293b}.grafica p{font-size:8px;margin:0 0 4px;color:#64748b}
      .grafica-barras{display:block;width:100%;height:auto;max-height:155px}.grafica-barras .eje{stroke:#cbd5e1;stroke-width:1;stroke-dasharray:3 3}
      .grafica-barras .barra.sin-datos{fill:#dce5df}
      .grafica-barras text{font-family:Arial,sans-serif;fill:#334155;font-size:9.5px}.grafica-barras .valor{font-weight:bold}
      table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8.2px;margin-bottom:8px}
      th{background:#334155;color:#fff;font-weight:700;text-align:left;padding:4px 5px;border:1px solid #334155}
      .stock-bajo th{background:#991b1b;border-color:#991b1b}.stock-bajo tbody tr{background:#fef2f2}
      td{padding:3.5px 5px;border-bottom:1px solid #e2e8f0;vertical-align:top;overflow-wrap:anywhere}
      tbody tr:nth-child(even){background:#f8fafc}
      .monetario,.numerico{text-align:right;white-space:nowrap}.critica{color:#991b1b;font-weight:700}
      .sin-alertas{background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:6px 9px;font-size:8.5px;color:#334155;margin:6px 0}
      .ia-caja{background:#fff;border:1px solid #e2e8f0;border-left:4px solid #30735f;border-radius:6px;padding:9px 11px;margin-top:8px;break-inside:avoid}
      .ia-cabecera{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:6px}
      .ia-cabecera strong{font-size:10px;color:#1e293b}.ia-badge{background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe;padding:2px 7px;border-radius:10px;font-size:7.5px;font-weight:700}
      .ia-caja h4{margin:6px 0 2px;font-size:8.5px;color:#30735f}.ia-caja p{margin:0 0 4px;line-height:1.35;font-size:8.5px;color:#334155}
      .ia-caja ul{margin:2px 0 4px 16px;padding:0;font-size:8.3px;line-height:1.35;color:#334155}.ia-aviso{color:#64748b;font-style:italic;font-size:7.5px;margin-top:4px}
      .productos th:nth-child(1){width:7%}.productos th:nth-child(2){width:45%}.productos th:nth-child(3){width:14%}.productos th:nth-child(4){width:19%}.productos th:nth-child(5){width:15%}
      .ventas th:nth-child(1){width:11%}.ventas th:nth-child(2){width:8%}.ventas th:nth-child(3){width:10%}.ventas th:nth-child(4){width:26%}.ventas th:nth-child(5){width:13%}.ventas th:nth-child(6){width:17%}.ventas th:nth-child(7){width:15%}
      .total-general{display:flex;justify-content:space-between;align-items:center;border-top:2px solid #30735f;border-bottom:2px solid #30735f;margin-top:10px;padding:6px 0;font-size:10.5px;font-weight:700}
      .total-general strong{font-size:13px;color:#30735f}
    </style></head><body>
      <section class="hoja">
        ${encabezadoHtml('Reporte Ejecutivo de Ventas e Insights')}
        <div class="kpis">
          <div class="kpi kpi-verde"><small>Ingreso total</small><strong>${moneda.format(ingresoTotal)}</strong><span>${this.cobradas} ventas cobradas</span></div>
          <div class="kpi kpi-azul"><small>Ticket promedio</small><strong>${moneda.format(this.promedio)}</strong><span>${escapar(rangoTickets)}</span></div>
          <div class="kpi kpi-teal"><small>Utilidad bruta (productos)</small><strong>${moneda.format(this.utilidad)}</strong><span>Margen aprox. ${margenProd}</span></div>
          <div class="kpi kpi-indigo"><small>Método principal</small><strong>${escapar(metodoLider?.metodo ?? 'Sin datos')}</strong><span>${pctMetodoLider} del ingreso</span></div>
        </div>
        <div class="barras-dobles">
          <div class="caja-barra"><strong>Ingresos por rubro</strong>${barraRubros}<div class="leyenda"><span class="punto" style="background:#30735f"></span>Productos: ${moneda.format(ingProd)} (${pctRubro(ingProd)}%) · <span class="punto" style="background:#2563eb"></span>Servicios: ${moneda.format(ingServ)} (${pctRubro(ingServ)}%) · <span class="punto" style="background:#0d9488"></span>Cómputo: ${moneda.format(ingPc)} (${pctRubro(ingPc)}%)</div></div>
          <div class="caja-barra"><strong>Distribución por método de pago</strong>${barraMetodos}<div class="leyenda">${textoMetodos}</div></div>
        </div>
        <section class="grafica"><h2>Top 10 productos y servicios más vendidos</h2><p>Unidades acumuladas en el periodo seleccionado.</p>${graficaProductos}</section>
        ${bloqueStock}
        <section class="ia-caja">
          <div class="ia-cabecera"><strong>ANÁLISIS EJECUTIVO E INSIGHTS</strong><span class="ia-badge">${etiquetaIA}</span></div>
          <h4>1. Resumen del periodo</h4><p>${escapar(ia.resumenEjecutivo)}</p>
          <h4>2. Focos de atención</h4><ul>${focosHtml}</ul>
          <h4>3. Recomendaciones accionables</h4><ul>${recsHtml}</ul>
          ${avisoHtml}
        </section>
      </section>
      <section class="hoja">
        ${encabezadoHtml('Anexo: Productos Vendidos y Detalle de Ventas')}
        <h3 class="subtitulo">Productos y servicios más vendidos del periodo (Top 10)</h3>
        <table class="productos"><thead><tr><th>No.</th><th>Producto / Servicio</th><th class="numerico">Unidades</th><th class="monetario">Importe</th><th class="numerico">Participación</th></tr></thead><tbody>${filasProductos}</tbody></table>
        <h3 class="subtitulo">Todas las ventas del periodo</h3>
        <table class="ventas"><thead><tr><th>Fecha</th><th>Hora</th><th>ID venta</th><th>Comentario</th><th>Método</th><th>Usuario</th><th class="monetario">Total</th></tr></thead><tbody>${filas}</tbody></table>
        <div class="total-general"><span>Total general del periodo (${this.cobradas} tickets cobrados)</span><strong>${moneda.format(ingresoTotal)}</strong></div>
      </section>
    </body></html>`);
    ventana.document.close();
    ventana.focus();
    ventana.setTimeout(() => ventana.print(), 300);
  }

  private desgloseMetodosLocal(): MetodoReporteApi[] {
    const mapa = new Map<string, { tickets: number; total: number }>();
    for (const v of this.resultados().filter((x) => x.estado === 'Cobrado')) {
      const actual = mapa.get(v.metodo) ?? { tickets: 0, total: 0 };
      actual.tickets += 1;
      actual.total += v.total;
      mapa.set(v.metodo, actual);
    }
    return [...mapa.entries()]
      .sort((a, b) => b[1].total - a[1].total)
      .map(([metodo, datos]) => ({ metodo, tipo: metodo, tickets: datos.tickets, total: datos.total }));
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
    const colores = [
      '#30735f', '#2563eb', '#0d9488', '#4f46e5', '#0284c7',
      '#7c3aed', '#059669', '#e11d48', '#334155', '#0891b2',
    ];
    const barras = productos
      .map((producto, indice) => {
        const altoBarra = producto.cantidad ? Math.max(4, (producto.cantidad / maximo) * altoGrafica) : 3;
        const x = margenIzquierdo + indice * espacio + (espacio - anchoBarra) / 2;
        const y = margenSuperior + altoGrafica - altoBarra;
        const etiqueta = escapar(producto.nombre.length > 20 ? producto.nombre.slice(0, 19) + '…' : producto.nombre);
        const valor = producto.cantidad || '—';
        const color = colores[indice % colores.length];
        const fillBarra = producto.cantidad ? ` style="fill:${color}"` : '';
        const fillValor = producto.cantidad ? ` style="fill:${color}"` : ' style="fill:#64748b"';
        return `<g><title>${escapar(producto.nombre)}: ${valor}</title><rect class="barra${producto.cantidad ? '' : ' sin-datos'}"${fillBarra} x="${x}" y="${y}" width="${anchoBarra}" height="${altoBarra}" rx="5" /><text class="valor"${fillValor} x="${x + anchoBarra / 2}" y="${y - 7}" text-anchor="middle">${valor}</text><text x="${x + anchoBarra / 2}" y="${alto - 29}" text-anchor="middle" transform="rotate(-25 ${x + anchoBarra / 2} ${alto - 29})">${etiqueta}</text></g>`;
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
  get utilidad() {
    const resumen = this.resumenReporte();
    if (this.real && resumen && resumen.utilidadProductos !== undefined) {
      return Number(resumen.utilidadProductos || 0);
    }
    return 0;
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

