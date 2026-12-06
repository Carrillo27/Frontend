/** Reglas compartidas por los formularios; los límites se declaran en cada campo. */
export interface ReglasCampo {
  obligatorio?: boolean;
  tipo?: string;
  longitudMinima?: number;
  longitudMaxima?: number;
  bytesMaximos?: number;
  minimo?: number;
  maximo?: number;
  decimales?: number;
  patron?: string;
  mensajePatron?: string;
  opciones?: readonly string[];
  validar?: (valor: string) => string;
}

export const IMPORTE_MAXIMO = 9999999999.99;

export function validarValor(valor: unknown, reglas: ReglasCampo): string {
  const original = String(valor ?? '');
  const texto = original.trim();
  if (!texto) return reglas.obligatorio ? 'Campo obligatorio.' : '';
  if (reglas.longitudMinima != null && original.length < reglas.longitudMinima)
    return `Escribe al menos ${reglas.longitudMinima} caracteres.`;
  if (reglas.longitudMaxima != null && original.length > reglas.longitudMaxima)
    return `Escribe como máximo ${reglas.longitudMaxima} caracteres.`;
  if (reglas.bytesMaximos != null && new TextEncoder().encode(original).length > reglas.bytesMaximos)
    return 'La contraseña es demasiado larga; usa menos caracteres, especialmente acentos o símbolos.';
  if (reglas.patron && !new RegExp(`^(?:${reglas.patron})$`, 'u').test(texto))
    return reglas.mensajePatron ?? 'Revisa el formato de este campo.';
  if (reglas.tipo === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(texto))
    return 'Escribe un correo válido, por ejemplo nombre@dominio.com.';
  if (reglas.tipo === 'tel' && (!/^[0-9 -]+$/.test(texto) || texto.replace(/\D/g, '').length !== 10))
    return 'Escribe 10 dígitos; puedes separarlos con espacios o guiones.';
  if (reglas.tipo === 'date') {
    const fecha = new Date(texto + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(texto) || !Number.isFinite(fecha.getTime())
      || fecha.toISOString().slice(0, 10) !== texto || texto.startsWith('0000'))
      return 'Escribe una fecha válida.';
  }
  if (reglas.tipo === 'number') {
    const numero = Number(texto.replace(',', '.'));
    if (!/^-?\d+(?:[.,]\d+)?$/.test(texto) || !Number.isFinite(numero))
      return 'Escribe un número válido.';
    if (reglas.minimo != null && numero < reglas.minimo)
      return reglas.minimo === 0 ? 'No se permiten números negativos.'
        : `El valor mínimo es ${reglas.minimo}.`;
    if (reglas.maximo != null && numero > reglas.maximo)
      return `El valor máximo es ${reglas.maximo}.`;
    const decimales = texto.split(/[.,]/)[1]?.length ?? 0;
    if (reglas.decimales != null && decimales > reglas.decimales)
      return reglas.decimales === 0 ? 'Escribe un número entero, sin decimales.'
        : `Usa como máximo ${reglas.decimales} decimales.`;
  }
  if (reglas.opciones && !reglas.opciones.includes(texto))
    return reglas.opciones.length ? 'Selecciona una opción disponible.' : 'No hay opciones disponibles. Registra una antes de continuar.';
  return reglas.validar?.(texto) ?? '';
}
