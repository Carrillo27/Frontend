import { Routes } from '@angular/router';
import { inicioGuard, permisoGuard, sesionGuard } from './services/auth';
import { Layout } from './components/layout/layout';
import { rutaCatalogo } from './components/catalogo/pagina-catalogo';
import { productosDiseno } from './views/productos/productos-diseno';
import { serviciosDiseno } from './views/servicios/servicios-diseno';
import { proveedoresDiseno } from './views/proveedores/proveedores-diseno';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./views/acceso/acceso').then((m) => m.Acceso) },
  {
    path: 'recuperacion',
    loadComponent: () => import('./views/acceso/acceso').then((m) => m.Acceso),
  },
  {
    path: '',
    component: Layout,
    canActivate: [sesionGuard],
    children: [
      {
        path: 'disenos',
        loadChildren: () =>
          import('./views/disenos/disenos.routes').then((m) => m.DISENO_ROUTES),
      },
      {
        path: 'caja',
        canActivate: [permisoGuard('ventas.cobrar')],
        loadComponent: () => import('./views/venta/venta').then((m) => m.Venta),
      },
      { ...rutaCatalogo('servicios', serviciosDiseno), canActivate: [permisoGuard('servicios.configurar')] },
      {
        path: 'corte-caja',
        canActivate: [permisoGuard('corte_caja.ver')],
        loadComponent: () => import('./views/corte-caja/corte-caja').then((m) => m.CorteCaja),
      },
      {
        path: 'reportes',
        canActivate: [permisoGuard('reportes.ver')],
        loadComponent: () => import('./views/reportes/reportes').then((m) => m.Reportes),
      },
      { ...rutaCatalogo('productos', productosDiseno), canActivate: [permisoGuard('inventario.ver')] },
      { ...rutaCatalogo('proveedores', proveedoresDiseno), canActivate: [permisoGuard('proveedores.ver')] },
      {
        path: 'administracion',
        canActivate: [permisoGuard('usuarios.administrar')],
        loadChildren: () =>
          import('./views/administracion/administracion.routes').then(
            (m) => m.ADMINISTRACION_DISENO_ROUTES,
          ),
      },
      {
        path: 'historial-ventas',
        canActivate: [permisoGuard('reportes.ver')],
        redirectTo: 'reportes',
        pathMatch: 'full',
      },
      {
        path: 'sin-acceso',
        loadComponent: () => import('./views/sin-acceso/sin-acceso').then((m) => m.SinAcceso),
      },
      {
        path: '',
        pathMatch: 'full',
        canActivate: [inicioGuard],
        loadComponent: () => import('./views/sin-acceso/sin-acceso').then((m) => m.SinAcceso),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];

