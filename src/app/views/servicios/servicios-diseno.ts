import { Catalogo } from '../../components/catalogo/catalogo';
import {
  activo,
  conexionRest,
  numero,
  patronNombre,
  siNo,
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
      label: 'Tipo de servicio',
      kind: 'text',
      options: [],
      patron: patronNombre,
      ayuda: 'Usa únicamente letras y espacios; se aceptan acentos.',
      placeholder: 'Ej. Renta de cómputo',
    },
    {
      key: 'color',
      label: 'Color',
      kind: 'radio',
      options: ['B/N', 'Color'],
    },
    {
      key: 'tamano',
      label: 'Tamaño',
      kind: 'select',
      options: ['Carta', 'Oficio'],
    },
    {
      key: 'doble',
      label: 'Doble cara',
      kind: 'radio',
      options: ['No', 'Sí'],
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
      color: 'B/N',
      tamano: 'Carta',
      doble: 'No',
      precio: '1.00',
    },
    {
      tipo: 'Impresión',
      color: 'Color',
      tamano: 'Carta',
      doble: 'Sí',
      precio: '6.00',
    },
    {
      tipo: 'Impresión',
      color: 'B/N',
      tamano: 'Oficio',
      doble: 'No',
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
        color: texto(r.color),
        tamano: texto(r.tamano),
        doble: siNo(r.dobleCara),
        precio: Number(r.precioVigente).toFixed(2),
        estado: activo(r.activo),
      }),
      aCuerpo: (f) => ({
        tipoServicio: f['tipo'],
        color: f['color'],
        tamano: f['tamano'],
        dobleCara: f['doble'] === 'Sí',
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

