import { Catalogo } from '../../../components/catalogo/catalogo';
import {
  activo,
  conexionRest,
  opcional,
  texto,
} from '../../../components/catalogo/conexion-rest';

export const categoriasDiseno: Catalogo = {
  eliminar: true,
  title: 'Administración',
  subtitle: 'Administra tus categorías de productos.',
  panel: 'Categorías',
  modal: 'Nueva categoría',
  note: 'Gestiona y organiza las categorías de la papelería. Facilita la búsqueda y el control del inventario.',
  fields: [
    {
      key: 'nombre',
      longitudMaxima: 100,
      label: 'Nombre de categoría',
      kind: 'text',
      options: [],
    },
    {
      key: 'descripcion',
      obligatorio: false, longitudMaxima: 255,
      label: 'Descripción / Detalle',
      kind: 'textarea',
      options: [],
    },
    {
      key: 'estado',
      label: 'Estado',
      kind: 'radio',
      options: ['Activo', 'Inactivo'],
    },
  ],
  rows: [
    {
      nombre: 'Papelería y Mercería',
      descripcion: 'Cuadernos, hojas, lápices…',
      estado: 'Activo',
    },
    {
      nombre: 'Cómputo y Electrónica',
      descripcion: 'USB, cables, periféricos…',
      estado: 'Activo',
    },
    {
      nombre: 'Servicios e Impresiones',
      descripcion: 'Copias, impresiones, escaneos…',
      estado: 'Activo',
    },
    {
      nombre: 'Regalos y Envolturas',
      descripcion: 'Bolsas, papel regalo…',
      estado: 'Activo',
    },
    {
      nombre: 'Promociones / Varios',
      descripcion: 'Artículos de temporada',
      estado: 'Inactivo',
    },
  ],
  conexion: (api) =>
    conexionRest(api, {
      ruta: 'categorias',
      id: 'idCategoria',
      campoEstado: 'activa',
      aFila: (r) => ({
        nombre: texto(r.nombre),
        descripcion: texto(r.descripcion),
        estado: activo(r.activa),
      }),
      aCuerpo: (f) => ({ nombre: f['nombre'], descripcion: opcional(f['descripcion']) }),
    }),
};

