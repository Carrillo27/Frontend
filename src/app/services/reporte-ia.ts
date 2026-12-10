import { Injectable, signal } from '@angular/core';

export interface AnalisisIaApi {
  origen: string;
  modelo: string;
  resumenEjecutivo: string;
  focosAtencion: string[];
  recomendaciones: string[];
  aviso?: string;
}

/** Conserva el último análisis de IA entre cambios de módulo para evitar consumo repetido de tokens. */
@Injectable({ providedIn: 'root' })
export class ReporteIa {
  readonly analisis = signal<AnalisisIaApi | null>(null);
  readonly visible = signal(false);
  readonly periodo = signal('');
  readonly etiquetaPeriodo = signal('');
  readonly error = signal('');
  private usuarioClave: string | null = null;

  asegurarUsuario(clave: string) {
    if (this.usuarioClave !== null && this.usuarioClave !== clave) {
      this.limpiar();
    }
    this.usuarioClave = clave;
  }

  guardar(
    analisis: AnalisisIaApi,
    periodo: string,
    etiquetaPeriodo: string,
    usuarioClave: string,
    mostrar = true,
  ) {
    this.usuarioClave = usuarioClave;
    this.analisis.set(analisis);
    this.periodo.set(periodo);
    this.etiquetaPeriodo.set(etiquetaPeriodo);
    this.error.set('');
    this.visible.set(mostrar);
  }

  cerrar() {
    this.visible.set(false);
    this.error.set('');
  }

  limpiar() {
    this.analisis.set(null);
    this.visible.set(false);
    this.periodo.set('');
    this.etiquetaPeriodo.set('');
    this.error.set('');
    this.usuarioClave = null;
  }
}
