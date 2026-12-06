import { Catalogo } from '../../../components/catalogo/catalogo';
import {
  activo,
  conexionRest,
  opcional,
  patronNombre,
  texto,
} from '../../../components/catalogo/conexion-rest';

const ROLES_PERMITIDOS = ['Administrador', 'Trabajador'] as const;
const esRolPermitido = (nombre: string) =>
  ROLES_PERMITIDOS.some((rol) => rol.toLocaleLowerCase() === nombre.trim().toLocaleLowerCase());

export const usuariosDiseno: Catalogo = {
  eliminar: true,
  title: 'Administración',
  subtitle: 'Administra usuarios, sus roles y los catálogos de la sucursal.',
  panel: 'Usuarios',
  modal: 'Nuevo usuario',
  note: 'Gestiona el acceso de tu equipo. Asigna un rol a cada usuario.',
  fields: [
    {
      key: 'nombre',
      longitudMaxima: 100,
      label: 'Nombre(s)',
      kind: 'text',
      options: [],
      patron: patronNombre,
      ayuda: 'Usa únicamente letras y espacios; se aceptan acentos.',
    },
    {
      key: 'apellidos',
      longitudMaxima: 201, validar: (valor) => { const [paterno, ...materno] = valor.split(/\s+/); return paterno.length > 100 || materno.join(' ').length > 100 ? 'Cada apellido admite como máximo 100 caracteres.' : ''; },
      label: 'Apellidos',
      kind: 'text',
      options: [],
      patron: patronNombre,
      ayuda: 'Usa únicamente letras y espacios; se aceptan acentos.',
    },
    {
      key: 'usuario',
      longitudMinima: 3, longitudMaxima: 50, patron: '[A-Za-z0-9._-]{3,50}', mensajePatron: 'Usa de 3 a 50 letras sin acentos, números, puntos, guiones o guiones bajos.',
      label: 'Username',
      kind: 'text',
      options: [],
      soloAlta: true,
    },
    {
      key: 'clave',
      longitudMinima: 8, longitudMaxima: 72, bytesMaximos: 72, ayuda: 'Mínimo 8 caracteres. Al editar, déjala vacía para conservar la contraseña.',
      label: 'Contraseña',
      kind: 'password',
      options: [],
    },
    {
      key: 'rol',
      label: 'Rol',
      kind: 'radio',
      options: [...ROLES_PERMITIDOS],
    },
  ],
  rows: [
    {
      nombre: 'María',
      apellidos: 'López',
      usuario: 'mlopez',
      clave: '',
      rol: 'Administrador',
    },
    {
      nombre: 'Carlos',
      apellidos: 'Díaz',
      usuario: 'cdiaz',
      clave: '',
      rol: 'Trabajador',
    },
  ],
  conexion: (api) => {
    // La pantalla elige el rol por nombre; la API necesita su identificador.
    const roles = new Map<string, number>();
    const base = conexionRest(api, {
      ruta: 'usuarios',
      id: 'idUsuario',
      campoEstado: 'activo',
      opciones: {
        rol: async () => {
          const lista = await api.get<{ idRol: number; nombre: string }[]>('roles');
          roles.clear();
          const permitidos = lista.filter((r) => esRolPermitido(r.nombre));
          permitidos.forEach((r) => roles.set(r.nombre, r.idRol));
          return permitidos.map((r) => r.nombre);
        },
      },
      aFila: (r) => ({
        nombre: texto(r.nombres),
        apellidos: [r.apellidoPaterno, r.apellidoMaterno].filter(Boolean).join(' '),
        usuario: texto(r.username),
        clave: '',
        rol: texto(r.rol),
        estado: activo(r.activo),
      }),
      aCuerpo: (f) => {
        const idRol = roles.get(f['rol'] ?? '');
        if (idRol === undefined) throw new Error('Elige un rol.');
        // Primer apellido = paterno; lo demás = materno.
        const [paterno, ...resto] = (f['apellidos'] ?? '').trim().split(/\s+/);
        return {
          username: f['usuario'],
          contrasena: f['clave'],
          nombres: f['nombre'],
          apellidoPaterno: paterno,
          apellidoMaterno: opcional(resto.join(' ')),
          idRol,
        };
      },
    });
    return {
      ...base,
      async guardar(fila, registro) {
        await base.guardar(fila, registro);
        // Al editar, la contraseña solo cambia si se escribió una nueva.
        if (registro && fila['clave']) {
          await api.put(`usuarios/${registro.id}/contrasena`, { contrasena: fila['clave'] });
        }
      },
    };
  },
};

