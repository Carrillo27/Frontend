import { Catalogo } from '../../components/catalogo/catalogo';
import {
  activo,
  conexionRest,
  numero,
  texto,
} from '../../components/catalogo/conexion-rest';

export const productosDiseno: Catalogo = {
  eliminar: true,
  title: 'Productos',
  subtitle: 'Administra los productos, precios y existencias.',
  panel: 'Productos registrados',
  modal: 'Agregar producto',
  note: 'Mantén actualizado tu catálogo de productos. Usa las acciones para editar un artículo.',
  fields: [
    {
      key: 'codigo',
      label: 'Código',
      kind: 'text',
      options: [],
    },
    {
      key: 'producto',
      label: 'Producto',
      kind: 'text',
      options: [],
    },
    {
      key: 'categoria',
      label: 'Categoría',
      kind: 'select',
      options: [
        'Papelería y Mercería',
        'Cómputo y Electrónica',
        'Servicios e Impresiones',
        'Regalos y Envolturas',
      ],
    },
    {
      key: 'compra',
      label: 'P. compra',
      kind: 'number',
      options: [],
    },
    {
      key: 'venta',
      label: 'P. venta',
      kind: 'number',
      options: [],
    },
    {
      key: 'stock',
      label: 'Stock',
      kind: 'number',
      options: [],
      // Las existencias solo cambian por ventas: se capturan al dar de alta y quedan bloqueadas.
      soloAlta: true,
      paso: '1',
    },
    {
      key: 'minimo',
      label: 'Mínimo',
      kind: 'number',
      options: [],
      paso: '1',
    },
  ],
  rows: [
    {
      codigo: '7501001',
      producto: 'Cuaderno',
      categoria: 'Papelería y Mercería',
      compra: '22',
      venta: '35',
      stock: '48',
      minimo: '10',
    },
    {
      codigo: '7501002',
      producto: 'Pluma azul',
      categoria: 'Papelería y Mercería',
      compra: '4',
      venta: '8',
      stock: '5',
      minimo: '8',
    },
  ],
  conexion: (api) => {
    // La pantalla elige la categoría por nombre; la API necesita su identificador.
    const categorias = new Map<string, number>();
    return conexionRest(api, {
      ruta: 'productos',
      rutaLista: 'productos/administracion',
      id: 'idProducto',
      campoEstado: 'activo',
      opciones: {
        categoria: async () => {
          const lista = await api.get<
            { idCategoria: number; nombre: string; activa: boolean }[]
          >('categorias');
          categorias.clear();
          lista.forEach((c) => categorias.set(c.nombre, c.idCategoria));
          return lista.filter((c) => c.activa).map((c) => c.nombre);
        },
      },
      aFila: (r) => ({
        codigo: texto(r.codigoBarras),
        producto: texto(r.nombre),
        categoria: texto(r.categoria),
        compra: texto(r.precioCompra),
        venta: texto(r.precioVenta),
        stock: texto(r.stockActual),
        minimo: texto(r.stockMinimo),
        estado: activo(r.activo),
      }),
      aCuerpo: (f, origen) => {
        const idCategoria = categorias.get(f['categoria'] ?? '');
        if (idCategoria === undefined) throw new Error('Elige una categoría.');
        return {
          idCategoria,
          codigoBarras: f['codigo'],
          nombre: f['producto'],
          precioCompra: numero(f['compra']),
          precioVenta: numero(f['venta']),
          stockActual: numero(f['stock']),
          stockMinimo: numero(f['minimo']),
          // Conserva el proveedor asignado: la pantalla todavía no lo edita.
          idProveedor: origen?.idProveedor ?? null,
        };
      },
    });
  },
};

