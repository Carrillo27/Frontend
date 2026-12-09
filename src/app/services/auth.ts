import { Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Api, Usuario } from './api';

const RUTAS_MODULOS: ReadonlyArray<{ ruta: string; permiso: string }> = [
  { ruta: '/caja', permiso: 'ventas.cobrar' },
  { ruta: '/servicios', permiso: 'servicios.configurar' },
  { ruta: '/corte-caja', permiso: 'corte_caja.ver' },
  { ruta: '/reportes', permiso: 'reportes.ver' },
  { ruta: '/productos', permiso: 'inventario.ver' },
  { ruta: '/administracion', permiso: 'usuarios.administrar' },
  { ruta: '/proveedores', permiso: 'proveedores.ver' },
];

@Injectable({ providedIn: 'root' })
export class Auth {
  private api = inject(Api);
  usuario = signal<Usuario | null>(null);
  demo = signal(sessionStorage.getItem('papeleria-demo') === '1');
  private carga?: Promise<void>;
  restaurar() {
    return (this.carga ??= this.api
      .get<Usuario>('auth/me')
      .then((u) => {
        this.usuario.set(u);
      })
      .catch(() => {
        this.usuario.set(null);
      }));
  }
  async recargar() {
    if (this.demo()) return;
    this.carga = undefined;
    await this.restaurar();
  }
  tienePermiso(clave: string) {
    if (this.demo()) return true;
    return !!this.usuario()?.permisos?.includes(clave);
  }
  esAdministrador() {
    if (this.demo()) return true;
    return (this.usuario()?.rol ?? '').trim().toLocaleLowerCase() === 'administrador';
  }
  rutaInicial() {
    const modulo = RUTAS_MODULOS.find((m) => this.tienePermiso(m.permiso));
    return modulo ? modulo.ruta : '/sin-acceso';
  }
  async ingresar(username: string, password: string) {
    const u = await this.api.post<Usuario>('auth/login', { username, password });
    this.usuario.set(u);
    this.demo.set(false);
    sessionStorage.removeItem('papeleria-demo');
    this.carga = Promise.resolve();
  }
  demostracion() {
    this.demo.set(true);
    this.usuario.set(null);
    sessionStorage.setItem('papeleria-demo', '1');
  }
  async salir() {
    if (!this.demo()) await this.api.post('auth/logout');
    this.usuario.set(null);
    this.demo.set(false);
    sessionStorage.removeItem('papeleria-demo');
    this.carga = undefined;
  }
}
export const sesionGuard: CanActivateFn = async () => {
  const auth = inject(Auth),
    router = inject(Router);
  if (!auth.demo()) await auth.restaurar();
  return !!auth.usuario() || auth.demo() || router.createUrlTree(['/login']);
};
export const permisoGuard =
  (clave: string): CanActivateFn =>
  async () => {
    const auth = inject(Auth),
      router = inject(Router);
    if (!auth.demo()) await auth.restaurar();
    if (!auth.usuario() && !auth.demo()) return router.createUrlTree(['/login']);
    return auth.tienePermiso(clave) || router.createUrlTree([auth.rutaInicial()]);
  };
export const inicioGuard: CanActivateFn = async () => {
  const auth = inject(Auth),
    router = inject(Router);
  if (!auth.demo()) await auth.restaurar();
  if (!auth.usuario() && !auth.demo()) return router.createUrlTree(['/login']);
  return router.createUrlTree([auth.rutaInicial()]);
};
