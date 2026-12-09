import { Catalogo, Conexion } from '../../../components/catalogo/catalogo';

const ROLES_BASE = ['Administrador', 'Trabajador'] as const;
const esRolBase = (nombre: string) =>
  ROLES_BASE.some((rol) => rol.toLocaleLowerCase() === nombre.trim().toLocaleLowerCase());

export const rolesDiseno: Catalogo = {
  // Solo el rol Administrador puede crear, editar o eliminar roles; Administrador y Trabajador se conservan siempre.
  eliminar: true,
  crear: true,
  soloAdministrador: true,
  puedeEliminarRegistro: (registro) => !esRolBase(registro.fila['nombre'] ?? ''),
  recargarSesion: true,
  title: 'Roles',
  subtitle: '',
  panel: 'Roles',
  modal: 'Nuevo rol',
  note: 'Solo el Administrador puede crear, editar o eliminar roles. Administrador y Trabajador son roles base y no se pueden eliminar.',
  fields: [
    {
      key: 'nombre',
      label: 'Nombre del rol',
      kind: 'text',
      options: [],
      longitudMinima: 2,
      longitudMaxima: 50,
      patron: '[A-Za-zÀ-ÖØ-öø-ÿ0-9]+(?:[ ]+[A-Za-zÀ-ÖØ-öø-ÿ0-9]+)*',
      ayuda: 'Ej. Cajero, Encargado o Bodeguero (2 a 50 caracteres).',
      bloqueadoCuando: (fila, editando) => editando && esRolBase(fila['nombre'] ?? ''),
    },
    {
      key: 'caja',
      label: 'Caja y equipos de cómputo',
      kind: 'checkbox',
      options: [],
    },
    {
      key: 'servicios',
      label: 'Servicios',
      kind: 'checkbox',
      options: [],
    },
    {
      key: 'corteCaja',
      label: 'Corte de caja',
      kind: 'checkbox',
      options: [],
    },
    {
      key: 'reportes',
      label: 'Reportes',
      kind: 'checkbox',
      options: [],
    },
    {
      key: 'productos',
      label: 'Productos',
      kind: 'checkbox',
      options: [],
    },
    {
      key: 'administracion',
      label: 'Administración',
      kind: 'checkbox',
      options: [],
      bloqueadoCuando: (fila, editando) =>
        editando && (fila['nombre'] ?? '').trim().toLocaleLowerCase() === 'administrador',
    },
    {
      key: 'proveedores',
      label: 'Proveedores',
      kind: 'checkbox',
      options: [],
    },
    {
      key: 'generarReportes',
      label: 'Generar reportes',
      kind: 'checkbox',
      options: [],
    },
    {
      key: 'generarTickets',
      label: 'Generar tickets',
      kind: 'checkbox',
      options: [],
    },
    {
      key: 'eliminarProductos',
      label: 'Eliminar productos',
      kind: 'checkbox',
      options: [],
    },
  ],
  rows: [
    {
      nombre: 'Administrador',
      caja: 'Sí',
      servicios: 'Sí',
      corteCaja: 'Sí',
      reportes: 'Sí',
      productos: 'Sí',
      administracion: 'Sí',
      proveedores: 'Sí',
      generarReportes: 'Sí',
      generarTickets: 'Sí',
      eliminarProductos: 'Sí',
    },
    {
      nombre: 'Trabajador',
      caja: 'Sí',
      servicios: 'No',
      corteCaja: 'No',
      reportes: 'No',
      productos: 'Sí',
      administracion: 'No',
      proveedores: 'No',
      generarReportes: 'No',
      generarTickets: 'Sí',
      eliminarProductos: 'No',
    },
  ],
  conexion: (api): Conexion => {
    interface RolApi {
      idRol: number;
      nombre: string;
    }
    interface PermisoApi {
      idPermiso: number;
      clave: string;
    }
    // Casilla de la pantalla -> clave del permiso en la base (mismos nombres que el menú lateral).
    const claves: Record<string, string> = {
      caja: 'ventas.cobrar',
      servicios: 'servicios.configurar',
      corteCaja: 'corte_caja.ver',
      reportes: 'reportes.ver',
      productos: 'inventario.ver',
      administracion: 'usuarios.administrar',
      proveedores: 'proveedores.ver',
      generarReportes: 'reportes.generar',
      generarTickets: 'tickets.generar',
      eliminarProductos: 'productos.eliminar',
    };
    const idsConocidos = async () => {
      const permisos = await api.get<PermisoApi[]>('permisos');
      const faltan = Object.values(claves).filter((c) => !permisos.some((p) => p.clave === c));
      if (faltan.length) {
        throw new Error('Faltan permisos en la base de datos. Ejecuta database/004-permisos.sql.');
      }
      return permisos;
    };
    return {
      async listar() {
        const [roles, permisos] = await Promise.all([api.get<RolApi[]>('roles'), idsConocidos()]);
        const porId = new Map(permisos.map((p) => [p.idPermiso, p.clave]));
        return Promise.all(
          roles.map(async (rol) => {
            const asignados = await api.get<PermisoApi[]>(`roles/${rol.idRol}/permisos`);
            const claveDe = new Set(asignados.map((p) => porId.get(p.idPermiso)));
            const fila: Record<string, string> = { nombre: rol.nombre };
            for (const [campo, clave] of Object.entries(claves)) {
              fila[campo] = claveDe.has(clave) ? 'Sí' : 'No';
            }
            if (rol.nombre.trim().toLocaleLowerCase() === 'administrador') {
              fila['administracion'] = 'Sí';
            }
            // Permisos que esta pantalla no maneja: se conservan al guardar.
            const otros = asignados
              .filter((p) => !Object.values(claves).includes(p.clave))
              .map((p) => p.idPermiso);
            return { id: rol.idRol, fila, origen: { otros } };
            }),
        );
      },
      async guardar(fila, registro) {
        const permisos = await idsConocidos();
        let idRol = registro?.id;
        if (idRol === undefined) {
          idRol = (await api.post<RolApi>('roles', { nombre: fila['nombre'] })).idRol;
        } else {
          await api.put(`roles/${idRol}`, { nombre: fila['nombre'] });
        }
        const esAdmin = (fila['nombre'] ?? '').trim().toLocaleLowerCase() === 'administrador';
        const elegidos = Object.entries(claves)
          .filter(([campo]) => fila[campo] === 'Sí' || (esAdmin && campo === 'administracion'))
          .map(([, clave]) => permisos.find((p) => p.clave === clave)!.idPermiso);
        const otros = (registro?.origen as { otros: number[] } | undefined)?.otros ?? [];
        await api.put(`roles/${idRol}/permisos`, { permisos: [...elegidos, ...otros] });
      },
      async eliminar(registro) {
        await api.delete(`roles/${registro.id}`);
      },
    };
  },
};

