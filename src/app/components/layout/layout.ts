import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from '../../services/auth';
import { ReporteIa } from '../../services/reporte-ia';
import { Ticket } from '../../services/ticket';
import { mensajeError } from '../../services/api';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './layout.html',
  styleUrl: './layout.css',
})
export class Layout {
  auth = inject(Auth);
  private router = inject(Router);
  private ticket = inject(Ticket);
  private reporteIa = inject(ReporteIa);
  menuAbierto = signal(true);
  error = signal('');
  ocupado = signal(false);

  alternarMenu() {
    this.menuAbierto.update((abierto) => !abierto);
  }

  async salir() {
    if (
      this.ticket.lineas().length &&
      !confirm('Hay un ticket sin cobrar. ¿Cerrar sesión y descartarlo?')
    )
      return;
    this.ocupado.set(true);
    try {
      await this.auth.salir();
      this.ticket.limpiar();
      this.reporteIa.limpiar();
      await this.router.navigateByUrl('/login');
    } catch (e) {
      this.error.set(mensajeError(e));
    } finally {
      this.ocupado.set(false);
    }
  }
}

