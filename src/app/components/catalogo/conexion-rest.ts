import { Api } from '../../services/api';
import { Conexion } from './catalogo';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface OpcionesRest {
  /** Ruta base de la API: POST crea, PUT {ruta}/{id} edita, PUT {ruta}/{id}/estado cambia el estado. */
  ruta: string;
  /** Ruta de la lista cuando es distinta de `ruta`. */
  rutaLista?: string;
  /** Nombre del identificador en el JSON de la API. */
  id: string;
  aFila(registro: any): Record<string, string>;
  aCuerpo(fila: Record<string, string>, origen?: any): unknown;
  /** Nombre del campo booleano que cambia PUT {ruta}/{id}/estado. Sin él no hay interruptor. */
  campoEstado?: string;
  /** Cuerpo de PUT {ruta}/{id}/estado cuando no es un simple booleano (por ejemplo, equipos). */
  cuerpoEstado?(activo: boolean): unknown;
  opciones?: Conexion['opciones'];
}

export function conexionRest(api: Api, o: OpcionesRest): Conexion {
  const cambiarEstado =
    o.campoEstado || o.cuerpoEstado
      ? async (registro: { id: number }, activo: boolean) => {
          await api.put(
            `${o.ruta}/${registro.id}/estado`,
            o.cuerpoEstado ? o.cuerpoEstado(activo) : { [o.campoEstado!]: activo },
          );
        }
      : undefined;

  return {
    async listar() {
      const registros = await api.get<any[]>(o.rutaLista ?? o.ruta);
      return registros.map((r) => ({ id: r[o.id], fila: o.aFila(r), origen: r }));
    },
    async guardar(fila, registro) {
      const cuerpo = o.aCuerpo(fila, registro?.origen);
      if (registro) await api.put(`${o.ruta}/${registro.id}`, cuerpo);
      else await api.post(o.ruta, cuerpo);
    },
    estado: cambiarEstado,
    // Los catálogos conservan el registro para no romper ventas e historial;
    // eliminar equivale a ponerlo inactivo mediante el endpoint común.
    eliminar: cambiarEstado ? async (registro) => cambiarEstado(registro, false) : undefined,
    opciones: o.opciones,
  };
}

export const activo = (valor: boolean) => (valor ? 'Activo' : 'Inactivo');
export const siNo = (valor: boolean) => (valor ? 'Sí' : 'No');
export const texto = (valor: unknown) => (valor == null ? '' : String(valor));
/** Solo letras latinas (incluye acentos) separadas por espacios. */
export const patronNombre = '[A-Za-zÀ-ÖØ-öø-ÿ]+(?:[ ]+[A-Za-zÀ-ÖØ-öø-ÿ]+)*';
/** Texto vacío -> null, para los campos opcionales de la API. */
export const opcional = (valor: string | undefined) => (valor?.trim() ? valor.trim() : null);
export const numero = (valor: string | undefined) => Number(valor);

