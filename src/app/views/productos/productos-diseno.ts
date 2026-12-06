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
      longitudMaxima: 50,
      label: 'Código',
      kind: 'text',
      options: [],
    },
    {
      key: 'producto',
      longitudMaxima: 150,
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
      minimo: 0.01,
      label: 'P. venta',
      kind: 'number',
      options: [],
    },
    {
      key: 'stock',
      maximo: 2147483647,
      label: 'Stock',
      kind: 'number',
      options: [],
      // Las existencias solo cambian por ventas: se capturan al dar de alta y quedan bloqueadas.
      soloAlta: true,
      paso: '1',
    },
    {
      key: 'minimo',
      maximo: 2147483647,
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
    {
      codigo: '7501003', producto: 'Lápiz HB', categoria: 'Papelería y Mercería', compra: '2', venta: '5', stock: '60', minimo: '10',
    },
    {
      codigo: '7501004', producto: 'Borrador blanco', categoria: 'Papelería y Mercería', compra: '3', venta: '7', stock: '42', minimo: '8',
    },
    {
      codigo: '7501005', producto: 'Regla 30 cm', categoria: 'Papelería y Mercería', compra: '6', venta: '12', stock: '24', minimo: '5',
    },
    {
      codigo: '7501006', producto: 'Marcador permanente', categoria: 'Papelería y Mercería', compra: '9', venta: '16', stock: '31', minimo: '6',
    },
    {
      codigo: '7501007', producto: 'Carpeta tamaño carta', categoria: 'Papelería y Mercería', compra: '14', venta: '25', stock: '18', minimo: '4',
    },
    {
      codigo: '7501008', producto: 'Memoria USB 32 GB', categoria: 'Cómputo y Electrónica', compra: '90', venta: '135', stock: '12', minimo: '3',
    },
    {
      codigo: '7501009', producto: 'Cable USB-C', categoria: 'Cómputo y Electrónica', compra: '35', venta: '60', stock: '15', minimo: '3',
    },
    {
      codigo: '7501010', producto: 'Audífonos básicos', categoria: 'Cómputo y Electrónica', compra: '55', venta: '85', stock: '9', minimo: '2',
    },
    {
      codigo: '7501011', producto: 'Papel fotográfico', categoria: 'Servicios e Impresiones', compra: '40', venta: '65', stock: '20', minimo: '5',
    },
    {
      codigo: '7501012', producto: 'Sobre para regalo', categoria: 'Regalos y Envolturas', compra: '5', venta: '12', stock: '35', minimo: '8',
    },
    {
      codigo: '7501013', producto: 'Moño decorativo', categoria: 'Regalos y Envolturas', compra: '4', venta: '10', stock: '28', minimo: '6',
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

