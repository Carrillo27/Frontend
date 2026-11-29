import { Routes } from '@angular/router';

/** Alias para enlaces guardados anteriormente; las pantallas ahora viven en sus rutas finales. */
export const DISENO_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: '/servicios' },
  { path: 'servicios', pathMatch: 'full', redirectTo: '/servicios' },
  { path: 'ventas', pathMatch: 'full', redirectTo: '/historial-ventas' },
  { path: 'productos', pathMatch: 'full', redirectTo: '/productos' },
  { path: 'proveedores', pathMatch: 'full', redirectTo: '/proveedores' },
  { path: 'usuarios', pathMatch: 'full', redirectTo: '/administracion/usuarios' },
  { path: 'categorias', pathMatch: 'full', redirectTo: '/administracion/categorias' },
  { path: 'metodos', pathMatch: 'full', redirectTo: '/administracion/metodos' },
  { path: 'equipos', pathMatch: 'full', redirectTo: '/administracion/equipos' },
  {
    path: 'administracion',
    children: [
      { path: '', pathMatch: 'full', redirectTo: '/administracion' },
      { path: 'usuarios', pathMatch: 'full', redirectTo: '/administracion/usuarios' },
      { path: 'categorias', pathMatch: 'full', redirectTo: '/administracion/categorias' },
      { path: 'metodos', pathMatch: 'full', redirectTo: '/administracion/metodos' },
      { path: 'equipos', pathMatch: 'full', redirectTo: '/administracion/equipos' },
      { path: '**', redirectTo: '/administracion' },
    ],
  },
  { path: '**', redirectTo: '/servicios' },
];
