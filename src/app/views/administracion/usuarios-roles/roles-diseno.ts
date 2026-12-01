import { Catalogo, Conexion } from '../../../components/catalogo/catalogo';

const ROLES_PERMITIDOS = ['Administrador', 'Trabajador'] as const;
const esRolPermitido = (nombre: string) =>
  ROLES_PERMITIDOS.some((rol) => rol.toLocaleLowerCase() === nombre.trim().toLocaleLowerCase());

export const rolesDiseno: Catalogo = {
  // Administrador y Trabajador son los dos roles base y el Backend los conserva.
  eliminar: false,
  crear: false,
  title: 'Roles',
  subtitle: '',
  panel: 'Roles',
  modal: 'Configuración de Rol / Permisos',
  note: 'Solo se conservan los roles Administrador y Trabajador; son roles base del sistema.',
  fields: [
    {
      key: 'nombre',
      label: 'Nombre del rol',
      kind: 'select',
      options: [...ROLES_PERMITIDOS],
    },
    {
      key: 'ventas',
      label: 'Registrar ventas y cobrar',
      kind: 'checkbox',
      options: [],
    },
    {
      key: 'inventario',
      label: 'Ver inventario / catálogo de productos',
      kind: 'checkbox',
      options: [],
    },
    {
      key: 'servicios',
      label: 'Configurar servicios e impresiones',
      kind: 'checkbox',
      options: [],
    },
    {
      key: 'reportes',
      label: 'Ver reportes financieros y corte de caja',
      kind: 'checkbox',
      options: [],
    },
    {
      key: 'usuarios',
      label: 'Administrar usuarios',
      kind: 'checkbox',
      options: [],
    },
  ],
  rows: [
    {
      nombre: 'Administrador',
      ventas: 'Sí',
      inventario: 'Sí',
      servicios: 'Sí',
      reportes: 'Sí',
      usuarios: 'Sí',
    },
    {
      nombre: 'Trabajador',
      ventas: 'Sí',
      inventario: 'Sí',
      servicios: 'No',
      reportes: 'No',
      usuarios: 'No',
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
    // Casilla de la pantalla -> clave del permiso en la base (database/004-permisos.sql).
    const claves: Record<string, string> = {
      ventas: 'ventas.cobrar',
      inventario: 'inventario.ver',
      servicios: 'servicios.configurar',
      reportes: 'reportes.ver',
      usuarios: 'usuarios.administrar',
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
          roles
            .filter((rol) => esRolPermitido(rol.nombre))
            .map(async (rol) => {
            const asignados = await api.get<PermisoApi[]>(`roles/${rol.idRol}/permisos`);
            const claveDe = new Set(asignados.map((p) => porId.get(p.idPermiso)));
            const fila: Record<string, string> = { nombre: rol.nombre };
            for (const [campo, clave] of Object.entries(claves)) {
              fila[campo] = claveDe.has(clave) ? 'Sí' : 'No';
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
        const elegidos = Object.entries(claves)
          .filter(([campo]) => fila[campo] === 'Sí')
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

