import { Component, OnInit, inject, input, signal, viewChild } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { VALIDACION_FORMULARIOS, ValidarFormulario } from '../formularios/validacion-campo';
import { IMPORTE_MAXIMO, ReglasCampo, validarValor } from '../formularios/reglas-campo';
import { FormsModule } from '@angular/forms';
import { Api, mensajeError } from '../../services/api';
import { Auth } from '../../services/auth';
import { Modal } from '../modal/modal';
import { Campo, Catalogo, Conexion, Registro } from './catalogo';
let siguienteFormulario = 0;
@Component({
  selector: 'app-catalogo-diseno',
  imports: [FormsModule, Modal, CurrencyPipe, ...VALIDACION_FORMULARIOS],
  templateUrl: './catalogo-diseno.html',
  styleUrl: '../../styles/estilos-revision.css',
})
export class CatalogoDiseno implements OnInit {
  readonly idFormulario = `catalogo-${++siguienteFormulario}`;
  config = input.required<Catalogo>();
  private api = inject(Api);
  private auth = inject(Auth);
  /** Solo existe con sesión real; en modo demostración se usan los datos de muestra. */
  conexion?: Conexion;
  campos = signal<Campo[]>([]);
  rows = signal<Registro[]>([]);
  cargando = signal(false);
  guardando = signal(false);
  eliminando = signal(false);
  error = signal('');
  errorFormulario = signal('');
  message = signal('');
  pendienteEliminar = signal<Registro | null>(null);
  query = '';
  filter = '';
  pagina = signal(1);
  readonly opcionesPagina = [10, 25, 50, 100];
  tamanioPagina = signal(10);

  comoNumero(valor: string | undefined): number {
    const n = Number(valor);
    return Number.isFinite(n) ? n : 0;
  }
  draft: Record<string, string> = {};
  editing: Registro | null = null;
  formulario = viewChild(ValidarFormulario);

  obligatorio(campo: Campo) {
    if (this.bloqueado(campo) || campo.kind === 'checkbox') return false;
    if (campo.kind === 'password' && this.editing) return false;
    return campo.obligatorio ?? campo.kind !== 'textarea';
  }
  reglas(campo: Campo): ReglasCampo {
    return {
      ...campo,
      obligatorio: this.obligatorio(campo),
      tipo: campo.kind,
      opciones: ['select', 'radio'].includes(campo.kind) ? campo.options : undefined,
      minimo: campo.kind === 'number' ? campo.minimo ?? 0 : undefined,
      maximo: campo.kind === 'number' ? campo.maximo ?? IMPORTE_MAXIMO : undefined,
      decimales: campo.kind === 'number' ? campo.paso === '1' ? 0 : 2 : undefined,
      mensajePatron: campo.mensajePatron ?? campo.ayuda,
    };
  }

  async ngOnInit() {
    const cfg = this.config();
    this.campos.set(cfg.fields.map((f) => ({ ...f, options: [...f.options] })));
    if (!cfg.conexion || this.auth.demo()) {
      this.rows.set(cfg.rows.map((fila, id) => ({ id, fila: { ...fila } })));
      return;
    }
    this.conexion = cfg.conexion(this.api);
    // Si la API permite activar o desactivar, la tabla conserva el interruptor de estado.
    if (this.conexion.estado && !this.campos().some((c) => c.key === 'estado')) {
      this.campos.update((c) => [
        ...c,
        { key: 'estado', label: 'Estado', kind: 'radio', options: ['Activo', 'Inactivo'] },
      ]);
    }
    await this.cargar(true);
  }

  /** Carga opciones dinámicas (solo la primera vez) y la lista de registros. */
  private async cargar(conOpciones = false) {
    if (!this.conexion) return;
    this.cargando.set(true);
    this.error.set('');
    try {
      if (conOpciones && this.conexion.opciones) {
        const campos = this.campos().map((c) => ({ ...c }));
        for (const [clave, obtener] of Object.entries(this.conexion.opciones)) {
          const campo = campos.find((c) => c.key === clave);
          if (campo) campo.options = await obtener();
        }
        this.campos.set(campos);
      }
      this.rows.set(await this.conexion.listar());
      this.pagina.set(1);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.cargando.set(false);
    }
  }

  columns() {
    return this.campos().filter((f) => f.kind !== 'password' && f.kind !== 'checkbox');
  }
  /** En modo API el estado se cambia con el interruptor de la tabla, no desde el formulario. */
  camposFormulario() {
    return this.conexion ? this.campos().filter((f) => f.key !== 'estado') : this.campos();
  }
  filtrados() {
    const texto = this.query.toLocaleLowerCase();
    const claves = this.columns().map((c) => c.key);
    return this.rows().filter(
      (r) =>
        claves.some((k) => String(r.fila[k] ?? '').toLocaleLowerCase().includes(texto)) &&
        (!this.filter || r.fila['categoria'] === this.filter),
    );
  }
  visible() {
    const inicio = (this.pagina() - 1) * this.tamanioPagina();
    return this.filtrados().slice(inicio, inicio + this.tamanioPagina());
  }
  totalFiltrados() {
    return this.filtrados().length;
  }
  totalPaginas() {
    return Math.max(1, Math.ceil(this.totalFiltrados() / this.tamanioPagina()));
  }
  inicioVisible() {
    return this.totalFiltrados() ? (this.pagina() - 1) * this.tamanioPagina() + 1 : 0;
  }
  finVisible() {
    return Math.min(this.pagina() * this.tamanioPagina(), this.totalFiltrados());
  }
  cambiarTamanioPagina(valor: number | string) {
    const tamanio = Number(valor);
    if (this.opcionesPagina.includes(tamanio)) this.tamanioPagina.set(tamanio);
    this.pagina.set(1);
  }
  irPagina(pagina: number) {
    if (pagina >= 1 && pagina <= this.totalPaginas()) this.pagina.set(pagina);
  }
  bloqueado(campo: Campo) {
    return (!!this.editing && !!campo.soloAlta) || !!campo.bloqueadoCuando?.(this.draft, !!this.editing);
  }
  puedeCrear() {
    const cfg = this.config();
    if (cfg.crear === false) return false;
    return !cfg.soloAdministrador || this.auth.esAdministrador();
  }
  puedeEditar() {
    return !this.config().soloAdministrador || this.auth.esAdministrador();
  }
  puedeEliminar(registro?: Registro) {
    const cfg = this.config();
    if (!cfg.eliminar) return false;
    if (cfg.soloAdministrador && !this.auth.esAdministrador()) return false;
    if (cfg.permisoEliminar && !this.auth.tienePermiso(cfg.permisoEliminar)) return false;
    return !registro || !cfg.puedeEliminarRegistro || cfg.puedeEliminarRegistro(registro);
  }
  open(modal: Modal, registro?: Registro) {
    this.editing = registro ?? null;
    this.draft = registro
      ? { ...registro.fila }
      : Object.fromEntries(this.campos().map((f) => [f.key, f.options[0] || '']));
    this.message.set('');
    this.errorFormulario.set('');
    this.formulario()?.reiniciar();
    modal.abrir();
    void this.refrescarOpciones();
  }

  /**
   * Vuelve a pedir las opciones dinámicas (por ejemplo, las categorías) cada vez que se abre el
   * formulario, para que una categoría recién creada se pueda usar de inmediato. Si el valor
   * elegido ya no existe entre las opciones, se corrige al primero disponible.
   */
  private async refrescarOpciones() {
    const opciones = this.conexion?.opciones;
    if (!opciones) return;
    try {
      const campos = this.campos().map((c) => ({ ...c }));
      for (const [clave, obtener] of Object.entries(opciones)) {
        const campo = campos.find((c) => c.key === clave);
        if (!campo) continue;
        campo.options = await obtener();
        const actual = this.draft[clave];
        if (campo.options.length && (!actual || !campo.options.includes(actual))) {
          if (!this.editing || !actual) this.draft[clave] = campo.options[0];
        }
      }
      this.campos.set(campos);
    } catch {
      // Si falla, se conservan las opciones que ya estaban cargadas.
    }
  }

  async save(modal: Modal) {
    if (this.guardando() || !this.formulario()?.validar()) return;
    // También cubre opciones dinámicas vacías, que no generan controles radio.
    for (const campo of this.camposFormulario()) {
      if (this.bloqueado(campo) || campo.kind === 'checkbox') continue;
      const error = validarValor(this.draft[campo.key], this.reglas(campo));
      if (error) { this.errorFormulario.set(`${campo.label}: ${error}`); return; }
    }
    if (!this.conexion) {
      const copy = { ...this.draft };
      delete copy['clave'];
      const editando = this.editing;
      if (!editando) this.rows.update((r) => [...r, { id: r.length, fila: copy }]);
      else this.rows.update((r) => r.map((x) => (x.id === editando.id ? { ...x, fila: copy } : x)));
      this.draft = {};
      this.message.set('Cambio aplicado.');
      modal.cerrar();
      return;
    }
    this.guardando.set(true);
    this.errorFormulario.set('');
    try {
      await this.conexion.guardar({ ...this.draft }, this.editing ?? undefined);
      if (this.config().recargarSesion) await this.auth.recargar();
      // `true`: la ventana está bloqueada mientras se guarda, así que se fuerza el cierre.
      modal.cerrar(true);
      this.message.set(this.editing ? 'Cambios guardados.' : 'Registro creado.');
      await this.cargar();
    } catch (e) {
      this.errorFormulario.set(mensajeError(e));
    } finally {
      this.guardando.set(false);
    }
  }

  async toggle(registro: Registro) {
    const activo = registro.fila['estado'] !== 'Activo';
    if (!this.conexion) {
      this.rows.update((r) =>
        r.map((x) =>
          x.id === registro.id
            ? { ...x, fila: { ...x.fila, estado: activo ? 'Activo' : 'Inactivo' } }
            : x,
        ),
      );
      return;
    }
    if (!this.conexion.estado) return;
    this.message.set('');
    this.error.set('');
    try {
      await this.conexion.estado(registro, activo);
      this.message.set('Estado actualizado.');
      await this.cargar();
    } catch (e) {
      this.error.set(mensajeError(e));
    }
  }

  solicitarEliminar(modal: Modal, registro: Registro) {
    this.pendienteEliminar.set(registro);
    this.message.set('');
    this.error.set('');
    modal.abrir();
  }

  async eliminarConfirmado(modal: Modal) {
    const registro = this.pendienteEliminar();
    if (!registro || this.eliminando()) return;
    this.message.set('');
    this.error.set('');
    this.eliminando.set(true);
    try {
      if (this.conexion?.eliminar) {
        await this.conexion.eliminar(registro);
      } else if (this.conexion?.estado) {
        // La baja es lógica para conservar ventas, compras e historial relacionados.
        await this.conexion.estado(registro, false);
      } else if (this.conexion && !this.auth.demo()) {
        throw new Error('El backend todavía no permite eliminar este tipo de registro.');
      }
      if (this.conexion && !this.auth.demo()) await this.cargar();
      else this.rows.update((rows) => rows.filter((row) => row.id !== registro.id));
      this.message.set('Registro eliminado.');
      this.pendienteEliminar.set(null);
      modal.cerrar(true);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.eliminando.set(false);
    }
  }
}

