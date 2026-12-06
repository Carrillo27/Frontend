import { Catalogo } from '../../../components/catalogo/catalogo';
import { conexionRest, opcional, texto } from '../../../components/catalogo/conexion-rest';

export const equiposComputoDiseno: Catalogo = {
  eliminar: true,
  title: 'Administración',
  subtitle: 'Administra tus equipos de cómputo.',
  panel: 'Equipos de cómputo',
  modal: 'Nuevo equipo de cómputo',
  note: 'Gestiona el inventario de equipos de cómputo. Registra su código, modelo y fecha de adquisición.',
  fields: [
    {
      key: 'codigo',
      patron: '(?:[Pp][Cc] *)?[0-9]+', mensajePatron: 'Escribe el número del equipo, por ejemplo 1 o PC 01.', validar: (valor) => { const n = Number(valor.replace(/\D/g, '')); return n < 1 || n > 2147483647 ? 'El número de equipo debe estar entre 1 y 2147483647.' : ''; },
      label: 'Código / ID',
      kind: 'text',
      options: [],
    },
    {
      key: 'tipo',
      label: 'Tipo',
      kind: 'select',
      options: ['Computadora de escritorio', 'Laptop'],
    },
    {
      key: 'modelo',
      obligatorio: false, longitudMaxima: 80,
      label: 'Modelo / Tipo',
      kind: 'text',
      options: [],
    },
    {
      key: 'fecha',
      obligatorio: false,
      label: 'Fecha de adquisición',
      kind: 'date',
      options: [],
    },
  ],
  rows: [
    {
      codigo: 'PC 01',
      tipo: 'Computadora de escritorio',
      modelo: 'Dell OptiPlex',
      fecha: '2024-03-12',
    },
    {
      codigo: 'PC 02',
      tipo: 'Computadora de escritorio',
      modelo: 'HP ProDesk',
      fecha: '2024-03-12',
    },
    {
      codigo: 'PC 03',
      tipo: 'Computadora de escritorio',
      modelo: 'Acer Aspire',
      fecha: '2024-03-12',
    },
    {
      codigo: 'PC 04',
      tipo: 'Computadora de escritorio',
      modelo: 'Lenovo ThinkCentre',
      fecha: '2024-03-12',
    },
    {
      codigo: 'PC 05',
      tipo: 'Computadora de escritorio',
      modelo: 'Dell OptiPlex',
      fecha: '2024-03-12',
    },
    {
      codigo: 'PC 06',
      tipo: 'Computadora de escritorio',
      modelo: 'HP ProDesk',
      fecha: '2024-03-12',
    },
    {
      codigo: 'PC 07',
      tipo: 'Computadora de escritorio',
      modelo: 'Acer Aspire',
      fecha: '2024-03-12',
    },
    {
      codigo: 'PC 08',
      tipo: 'Computadora de escritorio',
      modelo: 'Lenovo ThinkCentre',
      fecha: '2024-03-12',
    },
  ],
  conexion: (api) =>
    conexionRest(api, {
      ruta: 'equipos',
      id: 'idEquipo',
      // Encendido = «Disponible» (o «En uso»); apagado = «Sin servicio». Solo los encendidos salen en Caja.
      cuerpoEstado: (activo) => ({ estado: activo ? 'Disponible' : 'Sin servicio' }),
      // La API guarda un número de equipo; la pantalla lo muestra como «PC 01».
      aFila: (r) => ({
        codigo: 'PC ' + String(r.numeroEquipo).padStart(2, '0'),
        tipo: texto(r.descripcion),
        modelo: texto(r.modelo),
        fecha: texto(r.fechaAdquisicion),
        estado: r.estadoActual === 'Sin servicio' ? 'Inactivo' : 'Activo',
      }),
      aCuerpo: (f) => ({
        numeroEquipo: Number((f['codigo'] ?? '').replace(/\D/g, '')),
        descripcion: f['tipo'],
        modelo: opcional(f['modelo']),
        fechaAdquisicion: opcional(f['fecha']),
      }),
    }),
};

