import { Component, OnInit, inject, signal, viewChild } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { VALIDACION_FORMULARIOS, ValidarFormulario } from '../../components/formularios/validacion-campo';
import { IMPORTE_MAXIMO, ReglasCampo } from '../../components/formularios/reglas-campo';
import { FormsModule } from '@angular/forms';
import { Api, EstadoCaja, Resultado, mensajeError } from '../../services/api';
import { Auth } from '../../services/auth';
import { Modal } from '../../components/modal/modal';

type Operacion = 'aperturas' | 'entradas' | 'retiros' | 'cierres';

interface CierreCaja {
  id: string;
  fecha: string;
  turno: string;
  usuario: string;
  esperado: number;
  contado: number;
  diferencia: number;
}

interface CierreCajaApi {
  id: number;
  fecha: string;
  turno: string;
  usuario: string;
  esperado: number;
  contado: number;
  diferencia: number;
  estado?: string;
}

@Component({
  imports: [CurrencyPipe, FormsModule, ...VALIDACION_FORMULARIOS, Modal],
  templateUrl: './corte-caja.html',
  styleUrl: './corte-caja.css',
})
export class CorteCaja implements OnInit {
  api = inject(Api);
  auth = inject(Auth);
  modal = viewChild.required<Modal>('operacionModal');
  caja = signal<EstadoCaja | null>(null);
  cargando = signal(false);
  ocupado = signal(false);
  error = signal('');
  errorModal = signal('');
  resultado = signal<Resultado | null>(null);
  pagina = signal(1);
  readonly opcionesPagina = [10, 25, 50, 100];
  tamanioPagina = signal(10);
  historialCierres = signal<CierreCaja[]>([
    { id: 'C-0003', fecha: '28/11/2026', turno: 'Turno 3', usuario: 'Usuario', esperado: 1250, contado: 1250, diferencia: 0 },
    { id: 'C-0002', fecha: '27/11/2026', turno: 'Turno 2', usuario: 'María López', esperado: 980, contado: 975, diferencia: -5 },
    { id: 'C-0001', fecha: '26/11/2026', turno: 'Turno 1', usuario: 'Carlos Díaz', esperado: 1475, contado: 1480, diferencia: 5 },
  ]);
  formulario = viewChild(ValidarFormulario);
  readonly reglaMotivo: ReglasCampo = { obligatorio: true, longitudMaxima: 200 };
  reglaMonto(): ReglasCampo {
    return { obligatorio: true, tipo: 'number', minimo: ['entradas', 'retiros'].includes(this.operacion) ? 0.01 : 0,
      maximo: IMPORTE_MAXIMO, decimales: 2 };
  }
  operacion: Operacion = 'aperturas';
  monto: number | null = null;
  motivo = '';
  turno?: number;
  titulos = {
    aperturas: 'Iniciar caja',
    entradas: 'Registrar entrada',
    retiros: 'Registrar retiro',
    cierres: 'Cierre de caja',
  };

  cierresPagina() {
    const inicio = (this.pagina() - 1) * this.tamanioPagina();
    return this.historialCierres().slice(inicio, inicio + this.tamanioPagina());
  }
  totalPaginas() {
    return Math.max(1, Math.ceil(this.historialCierres().length / this.tamanioPagina()));
  }
  inicioCierres() {
    return this.historialCierres().length ? (this.pagina() - 1) * this.tamanioPagina() + 1 : 0;
  }
  finCierres() {
    return Math.min(this.pagina() * this.tamanioPagina(), this.historialCierres().length);
  }
  cambiarTamanioPagina(valor: number | string) {
    const tamanio = Number(valor);
    if (this.opcionesPagina.includes(tamanio)) this.tamanioPagina.set(tamanio);
    this.pagina.set(1);
  }
  irPagina(pagina: number) {
    if (pagina >= 1 && pagina <= this.totalPaginas()) this.pagina.set(pagina);
  }

  ngOnInit() {
    void this.actualizar();
  }

  async actualizar() {
    if (this.auth.demo()) {
      this.caja.set({ abierta: false, efectivoEsperado: 0 });
      return;
    }
    this.cargando.set(true);
    this.error.set('');
    try {
      const [estado, cierres] = await Promise.all([
        this.api.get<EstadoCaja>('caja/actual'),
        this.api.get<CierreCajaApi[]>('caja/historial'),
      ]);
      this.caja.set(estado);
      this.historialCierres.set(
        cierres.map((cierre) => ({
          id: `C-${String(cierre.id).padStart(4, '0')}`,
          fecha: cierre.fecha,
          turno: cierre.turno,
          usuario: cierre.usuario,
          esperado: Number(cierre.esperado || 0),
          contado: Number(cierre.contado || 0),
          diferencia: Number(cierre.diferencia || 0),
        })),
      );
    } catch (e) {
      this.caja.set(null);
      this.error.set(mensajeError(e));
    } finally {
      this.cargando.set(false);
    }
  }

  abrir(tipo: Operacion) {
    this.operacion = tipo;
    this.monto = null;
    this.motivo = '';
    this.turno = this.caja()?.idTurno;
    this.errorModal.set('');
    this.formulario()?.reiniciar();
    this.modal().abrir();
  }

  diferencia() {
    return Math.round(((this.monto || 0) - (this.caja()?.efectivoEsperado || 0)) * 100) / 100;
  }

  async guardar() {
    if (this.ocupado() || !this.formulario()?.validar()) return;
    if (this.operacion === 'cierres' && !confirm('¿Confirmar el cierre definitivo de este turno?'))
      return;
    if (this.auth.demo()) {
      this.guardarLocalmente();
      return;
    }
    this.ocupado.set(true);
    this.errorModal.set('');
    const body =
      this.operacion === 'aperturas'
        ? { fondoInicial: this.monto }
        : this.operacion === 'cierres'
          ? { idTurno: this.turno, efectivoContado: this.monto }
          : { idTurno: this.turno, monto: this.monto, motivo: this.motivo.trim() };
    try {
      this.resultado.set(await this.api.post<Resultado>('caja/' + this.operacion, body));
      this.modal().cerrar(true);
      await this.actualizar();
    } catch (e) {
      this.errorModal.set(mensajeError(e));
    } finally {
      this.ocupado.set(false);
    }
  }

  private guardarLocalmente() {
    const actual = this.caja() ?? { abierta: false, efectivoEsperado: 0 };
    const monto = this.monto || 0;
    if (this.operacion === 'aperturas') {
      this.caja.set({ abierta: true, idTurno: 1, efectivoEsperado: monto });
      this.resultado.set({ mensaje: 'Caja iniciada.' });
    } else if (this.operacion === 'entradas') {
      this.caja.set({ ...actual, efectivoEsperado: actual.efectivoEsperado + monto });
      this.resultado.set({ mensaje: 'Entrada registrada.' });
    } else if (this.operacion === 'retiros') {
      this.caja.set({ ...actual, efectivoEsperado: actual.efectivoEsperado - monto });
      this.resultado.set({ mensaje: 'Retiro registrado.' });
    } else {
      const esperado = actual.efectivoEsperado;
      this.historialCierres.update((cierres) => [
        {
          id: `C-${String(cierres.length + 1).padStart(4, '0')}`,
          fecha: new Intl.DateTimeFormat('es-MX').format(new Date()),
          turno: `Turno ${this.turno || cierres.length + 1}`,
          usuario: 'Usuario',
          esperado,
          contado: monto,
          diferencia: Math.round((monto - esperado) * 100) / 100,
        },
        ...cierres,
      ]);
      this.caja.set({ abierta: false, efectivoEsperado: 0 });
      this.resultado.set({ mensaje: 'Caja cerrada.', diferencia: Math.round((monto - esperado) * 100) / 100 });
    }
    this.modal().cerrar(true);
  }
}

