import { Routes } from '@angular/router';
import { sesionGuard } from './services/auth';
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
      { path: 'caja', loadComponent: () => import('./views/venta/venta').then((m) => m.Venta) },
      rutaCatalogo('servicios', serviciosDiseno),
      {
        path: 'corte-caja',
        loadComponent: () => import('./views/corte-caja/corte-caja').then((m) => m.CorteCaja),
      },
      {
        path: 'reportes',
        loadComponent: () => import('./views/reportes/reportes').then((m) => m.Reportes),
      },
      rutaCatalogo('productos', productosDiseno),
      rutaCatalogo('proveedores', proveedoresDiseno),
      {
        path: 'administracion',
        loadChildren: () =>
          import('./views/administracion/administracion.routes').then(
            (m) => m.ADMINISTRACION_DISENO_ROUTES,
          ),
      },
      {
        path: 'historial-ventas',
        redirectTo: 'reportes',
        pathMatch: 'full',
      },
      { path: '', pathMatch: 'full', redirectTo: 'caja' },
    ],
  },
  { path: '**', redirectTo: 'caja' },
];

