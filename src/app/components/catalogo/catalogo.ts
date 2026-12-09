import { Api } from '../../services/api';

import { ReglasCampo } from '../formularios/reglas-campo';

export interface Campo extends ReglasCampo {
  key: string;
  label: string;
  kind: string;
  options: string[];
  /** El campo se captura al crear y queda bloqueado al editar. */
  soloAlta?: boolean;
  /** Si devuelve true, el campo queda bloqueado aunque no sea `soloAlta`. */
  bloqueadoCuando?: (fila: Record<string, string>, editando: boolean) => boolean;
  /** Incremento de los campos numéricos; '1' para enteros. Por omisión 0.01. */
  paso?: string;
  /** Texto de ejemplo dentro del campo vacío. */
  placeholder?: string;
  /** Explicación corta bajo la etiqueta, para que quede claro qué se debe capturar. */
  ayuda?: string;
  /** Expresión regular que debe cumplir el valor (solo campos de texto). */
  patron?: string;
}

/** Fila mostrada en la tabla; `origen` conserva el registro completo de la API. */
export interface Registro {
  id: number;
  fila: Record<string, string>;
  origen?: unknown;
}

/** Operaciones contra la API que necesita un catálogo. */
export interface Conexion {
  listar(): Promise<Registro[]>;
  guardar(fila: Record<string, string>, registro?: Registro): Promise<void>;
  estado?(registro: Registro, activo: boolean): Promise<void>;
  eliminar?(registro: Registro): Promise<void>;
  /** Opciones dinámicas para campos select o radio, por clave de campo. */
  opciones?: Record<string, () => Promise<string[]>>;
}

export interface Catalogo {
  title: string;
  subtitle: string;
  panel: string;
  modal: string;
  note: string;
  /** Muestra una acción de eliminación en las filas. */
  eliminar?: boolean;
  /** Clave de permiso requerida para mostrar el botón Eliminar (si se omite, basta acceso al módulo). */
  permisoEliminar?: string;
  /** Permite ocultar el botón Eliminar en filas protegidas (por ejemplo, roles base). */
  puedeEliminarRegistro?: (registro: Registro) => boolean;
  /** Si es true, solo el rol Administrador puede ver y gestionar este catálogo. */
  soloAdministrador?: boolean;
  /** Recarga la sesión actual tras guardar cambios (útil al editar roles/permisos). */
  recargarSesion?: boolean;
  /** Oculta el alta cuando el catálogo debe limitarse a registros predefinidos. */
  crear?: boolean;
  fields: Campo[];
  /** Datos de muestra: se usan solo en el modo demostración (sin sesión real). */
  rows: Record<string, string>[];
  /** Si existe, el catálogo trabaja contra la API cuando hay una sesión real. */
  conexion?: (api: Api) => Conexion;
}

