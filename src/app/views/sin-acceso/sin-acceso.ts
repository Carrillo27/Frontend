import { Component } from '@angular/core';

@Component({
  template: `
    <section class="panel sin-acceso">
      <h1>Sin módulos asignados</h1>
      <p>Tu rol no tiene módulos asignados. Solicita acceso a un administrador.</p>
    </section>
  `,
  styles: [
    `
      .sin-acceso {
        max-width: 520px;
        margin: 48px auto;
        padding: 28px;
        text-align: center;
      }
      .sin-acceso h1 {
        margin: 0 0 10px;
      }
      .sin-acceso p {
        margin: 0;
        color: var(--muted);
      }
    `,
  ],
})
export class SinAcceso {}
