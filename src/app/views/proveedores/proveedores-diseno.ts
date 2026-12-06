import { Catalogo } from '../../components/catalogo/catalogo';
import { conexionRest, opcional, patronNombre, texto } from '../../components/catalogo/conexion-rest';

export const proveedoresDiseno: Catalogo = {
  title: 'Compras y Proveedores',
  subtitle: 'Administra tus proveedores y registra las compras del negocio.',
  panel: 'Proveedores registrados',
  modal: 'Agregar nuevo proveedor',
  note: 'Mantén actualizados los datos de contacto de tus proveedores.',
  eliminar: true,
  fields: [
    {
      key: 'empresa',
      longitudMaxima: 120,
      label: 'Nombre de la empresa',
      kind: 'text',
      options: [],
      ayuda: 'Cómo se llama el negocio o la marca que nos vende.',
      placeholder: 'Ej. Papelería Mayoreo del Sur',
    },
    {
      key: 'contacto',
      obligatorio: false, longitudMaxima: 100,
      label: 'Persona de contacto',
      kind: 'text',
      options: [],
      ayuda: 'Usa únicamente letras y espacios; se aceptan acentos.',
      placeholder: 'Ej. Juan Pérez López',
      patron: patronNombre,
    },
    {
      key: 'telefono',
      obligatorio: false, longitudMaxima: 30,
      label: 'Teléfono de contacto',
      kind: 'tel',
      options: [],
      ayuda: 'A 10 dígitos, solo números (se aceptan espacios y guiones).',
      placeholder: 'Ej. 951 123 4567',
    },
    {
      key: 'domicilio',
      obligatorio: false, longitudMaxima: 255,
      label: 'Domicilio',
      kind: 'text',
      options: [],
    },
    {
      key: 'correo',
      obligatorio: false, longitudMaxima: 120,
      label: 'Correo',
      kind: 'email',
      options: [],
    },
  ],
  rows: [
    {
      empresa: 'Papelería del Sol',
      contacto: 'Juan Pérez',
      telefono: '951 000 0000',
      domicilio: 'Av. Independencia 123, Centro',
      correo: 'juan@example.com',
    },
    {
      empresa: 'Cómputo Oaxaca',
      contacto: 'Ana Ruiz',
      telefono: '951 000 0001',
      domicilio: 'Oaxaca de Juárez',
      correo: 'ana@example.com',
    },
  ],
  conexion: (api) =>
    conexionRest(api, {
      ruta: 'proveedores',
      id: 'idProveedor',
      campoEstado: 'activo',
      aFila: (r) => ({
        empresa: texto(r.nombreEmpresa),
        // La pantalla maneja el contacto como un solo texto.
        contacto: [r.contactoNombres, r.contactoApellidoPaterno, r.contactoApellidoMaterno]
          .filter(Boolean)
          .join(' '),
        telefono: texto(r.telefono),
        domicilio: texto(r.direccion),
        correo: texto(r.correo),
      }),
      aCuerpo: (f) => ({
        nombreEmpresa: f['empresa'],
        contactoNombres: opcional(f['contacto']),
        contactoApellidoPaterno: null,
        contactoApellidoMaterno: null,
        telefono: opcional(f['telefono']),
        correo: opcional(f['correo']),
        direccion: opcional(f['domicilio']),
      }),
    }),
};

