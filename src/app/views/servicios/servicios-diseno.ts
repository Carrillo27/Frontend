import { Catalogo } from '../../components/catalogo/catalogo';
import {
  activo,
  conexionRest,
  numero,
  patronNombre,
  texto,
} from '../../components/catalogo/conexion-rest';

export const serviciosDiseno: Catalogo = {
  eliminar: true,
  title: 'Configuración de servicios',
  subtitle: 'Administra tus servicios y sus precios vigentes.',
  panel: 'Servicios',
  modal: 'Nuevo servicio',
  note: 'Haz doble clic sobre un precio para editarlo. La renta de equipos se cobra desde la sesión de cómputo.',
  fields: [
    {
      key: 'tipo',
      longitudMaxima: 60,
      label: 'Tipo de servicio',
      kind: 'text',
      options: [],
      patron: patronNombre,
      ayuda: 'Usa únicamente letras y espacios; se aceptan acentos.',
      placeholder: 'Ej. Renta de cómputo',
    },
    {
      key: 'descripcion',
      obligatorio: false, longitudMaxima: 250,
      label: 'Descripción',
      kind: 'textarea',
      options: [],
      placeholder: 'Describe brevemente el servicio',
    },
    {
      key: 'precio',
      label: 'Precio vigente',
      kind: 'number',
      options: [],
    },
  ],
  rows: [
    {
      tipo: 'Copia',
      descripcion: 'Servicio de copias',
      precio: '1.00',
    },
    {
      tipo: 'Impresión',
      descripcion: 'Impresión de documentos',
      precio: '6.00',
    },
    {
      tipo: 'Impresión',
      descripcion: 'Impresión en blanco y negro',
      precio: '2.00',
    },
  ],
  conexion: (api) => {
    const base = conexionRest(api, {
      ruta: 'servicios',
      id: 'idServicio',
      campoEstado: 'activo',
      aFila: (r) => ({
        tipo: texto(r.tipoServicio),
        descripcion: texto(r.descripcion),
        precio: Number(r.precioVigente).toFixed(2),
        estado: activo(r.activo),
      }),
      aCuerpo: (f) => ({
        tipoServicio: f['tipo'],
        // El Backend actual todavía conserva estos campos de compatibilidad;
        // ya no se muestran en el formulario porque no aplican a todo servicio.
        color: 'B/N',
        tamano: 'General',
        dobleCara: false,
        descripcion: String(f['descripcion'] ?? '').trim(),
        precioVigente: numero(f['precio']),
      }),
    });
    // La renta de computadoras usa una tarifa interna fija y no es un servicio de mostrador.
    return {
      ...base,
      async listar() {
        const registros = await base.listar();
        return registros.filter((registro) => {
          const tipo = String(registro.fila['tipo'] ?? '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLocaleLowerCase();
          return tipo !== 'renta de computo';
        });
      },
    };
  },
};

