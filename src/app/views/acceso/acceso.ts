import { Component, inject, signal, viewChild } from '@angular/core';
import { VALIDACION_FORMULARIOS, ValidarFormulario } from '../../components/formularios/validacion-campo';
import { ReglasCampo } from '../../components/formularios/reglas-campo';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../services/auth';
import { Ticket } from '../../services/ticket';
import { Api, mensajeError } from '../../services/api';
@Component({
  imports: [FormsModule, ...VALIDACION_FORMULARIOS, RouterLink],
  templateUrl: './acceso.html',
  styleUrl: './acceso.css',
})
export class Acceso {
  auth = inject(Auth);
  api = inject(Api);
  router = inject(Router);
  ticket = inject(Ticket);
  recuperacion = this.router.url.startsWith('/recuperacion');
  formulario = viewChild(ValidarFormulario);
  readonly reglaUsuario: ReglasCampo = { obligatorio: true, longitudMaxima: 40 };
  readonly reglaPassword: ReglasCampo = { obligatorio: true, longitudMaxima: 200 };
  readonly reglaNueva: ReglasCampo = { obligatorio: true, longitudMinima: 8, longitudMaxima: 200 };
  readonly reglaCodigo: ReglasCampo = { obligatorio: true, patron: '[0-9]{6}', mensajePatron: 'Escribe el código de 6 dígitos.' };
  username = '';
  password = '';
  codigo = '';
  nuevaContrasena = '';
  visible = false;
  solicitado = signal(false);
  error = signal('');
  ocupado = signal(false);
  async ingresar() {
    if (this.ocupado() || !this.formulario()?.validar()) return;
    if (this.recuperacion && !this.solicitado()) { await this.solicitarCodigo(); return; }
    this.error.set('');
    this.ocupado.set(true);
    try {
      if (this.recuperacion) {
        if (!this.solicitado()) throw new Error('Solicita primero un código.');
        await this.api.post('codigos-acceso/restablecer', {
          username: this.username.trim(),
          codigo: this.codigo.trim(),
          nuevaContrasena: this.nuevaContrasena,
        });
        await this.router.navigateByUrl('/login');
        return;
      }
      await this.auth.ingresar(this.username.trim(), this.password);
      this.ticket.limpiar();
      this.password = '';
      await this.router.navigateByUrl(this.auth.rutaInicial());
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.ocupado.set(false);
    }
  }
  async solicitarCodigo() {
    if (this.ocupado() || !this.formulario()?.validar()) return;
    this.error.set('');
    this.ocupado.set(true);
    try {
      await this.api.post('codigos-acceso/solicitar', { username: this.username.trim() });
      this.solicitado.set(true);
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.ocupado.set(false);
    }
  }
}

