// Motor de reglas del padrón: sin React, sin acceso directo al navegador. Todo lo que cambia datos pasa por `ejecutar`.
import { CLASES_POR_ANIO, CLAVE_ALMACEN, CUPO_POR_TURNO, EDAD_MINIMA, ZONA_HORARIA } from './config';

export const SCHEMA_VERSION = 2;
export const TURNOS = ['Mañana', 'Tarde'] as const;
export const ANIOS = [1, 2] as const;
export type Turno = (typeof TURNOS)[number];
export type Anio = (typeof ANIOS)[number];
export type Perfil = 'operacion' | 'revisor' | 'auditor';
export type Condicion = 'regular' | 'riesgo' | 'libre' | 'sin_datos';

export interface Actor {
  perfil: Perfil;
  id: string;
}
export const ACTORES: Record<Perfil, Actor> = {
  operacion: { perfil: 'operacion', id: 'operacion-demo' },
  revisor: { perfil: 'revisor', id: 'revisor-demo' },
  auditor: { perfil: 'auditor', id: 'auditor-demo' },
};
export const NOMBRE_PERFIL: Record<Perfil, string> = { operacion: 'Operación', revisor: 'Revisor', auditor: 'Auditor' };

// Dato editable (datos personales y de cursada)
export interface DatosAlumno {
  nombre: string;
  edad: number;
  primariaCompleta: boolean;
  turno: Turno;
  anio: Anio;
  dictadas: number;
  asistidas: number;
  observaciones: string;
}
export interface Alumno extends DatosAlumno {
  id: string;
  estado: 'activo' | 'baja';
  fechaBaja: string | null;
  archivado: boolean;
  fechaArchivo: string | null;
  version: number;
}

export type TipoComando =
  | 'alta_alumno'
  | 'editar_alumno'
  | 'actualizar_asistencia'
  | 'marcar_baja'
  | 'archivar_alumno'
  | 'proponer_correccion'
  | 'aprobar_propuesta'
  | 'rechazar_propuesta';

export const PERMISOS: Record<Perfil, TipoComando[]> = {
  operacion: ['alta_alumno', 'editar_alumno', 'actualizar_asistencia', 'marcar_baja', 'archivar_alumno', 'proponer_correccion'],
  revisor: ['aprobar_propuesta', 'rechazar_propuesta'],
  auditor: [],
};

export interface ComandoEntrada {
  id: string;
  tipo: TipoComando;
  entidad: string;
  actor: Actor;
  instante: string;
  revisionEsperada: number;
  datos: Record<string, unknown>;
}
export interface Comando extends ComandoEntrada {
  resultado: 'aplicado' | 'rechazado';
  eventoId: string | null;
  motivoRechazo?: string;
}

export interface EfectoCupo {
  turno: Turno;
  anio: Anio;
  ocupados: number; // +1 ocupa un lugar, -1 libera uno
}
export interface Evento {
  id: string;
  comandoId: string;
  tipo: 'alta' | 'edicion' | 'asistencia' | 'baja' | 'archivo' | 'propuesta_creada' | 'propuesta_rechazada' | 'ajuste';
  entidadTipo: 'alumno' | 'propuesta';
  entidadId: string;
  alumnoId: string;
  instante: string;
  perfil: Perfil;
  actorId: string;
  motivo: string | null;
  versionAnterior: number | null;
  versionNueva: number | null;
  antes: Alumno | null;
  despues: Alumno | null;
  efecto: { texto: string; cupos: EfectoCupo[] };
  revision: number;
  vinculadoA: { alumnoId: string; eventoId: string | null; propuestaId: string } | null;
}
export interface Propuesta {
  id: string;
  alumnoId: string;
  versionPartida: number;
  cambios: Partial<DatosAlumno>;
  motivo: string;
  creador: string;
  creadaEn: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada';
  decisor: string | null;
  decididaEn: string | null;
  motivoDecision: string | null;
  comandoId: string;
  eventoDecisionId: string | null;
}
export interface Estado {
  schemaVersion: 2;
  revision: number;
  alumnos: Alumno[];
  eventos: Evento[];
  comandos: Comando[];
  propuestas: Propuesta[];
}

// ---------- Cálculos derivados ----------
/** Cociente exacto con enteros: nunca se redondea para clasificar. */
export function condicion(dictadas: number, asistidas: number): Condicion {
  if (dictadas <= 0) return 'sin_datos';
  if (asistidas * 4 >= dictadas * 3) return 'regular'; // asistidas/dictadas >= 3/4
  if (asistidas * 5 >= dictadas * 3) return 'riesgo'; // >= 3/5
  return 'libre';
}
export const NOMBRE_CONDICION: Record<Condicion, string> = {
  regular: 'Regular',
  riesgo: 'En riesgo',
  libre: 'Libre',
  sin_datos: 'Sin datos',
};
/** Porcentaje truncado a 1 decimal (74,6 % nunca se muestra como 75 %). null si no hay clases dictadas. */
export function porcentaje(dictadas: number, asistidas: number): string | null {
  if (dictadas <= 0) return null;
  const decimas = Math.floor((asistidas * 1000) / dictadas);
  return `${Math.floor(decimas / 10)},${decimas % 10} %`;
}
export const estaActivo = (a: Alumno) => a.estado === 'activo' && !a.archivado;
export const ocupados = (s: Estado, turno: Turno, anio: Anio, excluirId?: string) =>
  s.alumnos.filter((a) => estaActivo(a) && a.turno === turno && a.anio === anio && a.id !== excluirId).length;
export const lugaresLibres = (s: Estado, turno: Turno, anio: Anio, excluirId?: string) =>
  CUPO_POR_TURNO - ocupados(s, turno, anio, excluirId);
export const numeroDe = (id: string) => Number(id.split('-')[1]) || 0;

export interface Filtro {
  q: string;
  turno: Turno | '';
  anio: Anio | '';
}
export const plegar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export function filtrarPadron(s: Estado, f: Filtro): Alumno[] {
  const q = plegar(f.q);
  return s.alumnos
    .filter((a) => !a.archivado)
    .filter((a) => !f.turno || a.turno === f.turno)
    .filter((a) => !f.anio || a.anio === f.anio)
    .filter((a) => !q || plegar(a.nombre).includes(q) || plegar(`alumno ${numeroDe(a.id)}`).includes(q))
    .sort((x, y) => numeroDe(x.id) - numeroDe(y.id));
}
export function resumenCondiciones(s: Estado): Record<Condicion, number> {
  const r: Record<Condicion, number> = { regular: 0, riesgo: 0, libre: 0, sin_datos: 0 };
  for (const a of s.alumnos) if (estaActivo(a)) r[condicion(a.dictadas, a.asistidas)]++;
  return r;
}
/** Alumnos activos cuyo último movimiento de asistencia o ajuste les cambió la condición. */
export function cambiosDeCondicion(s: Estado) {
  const salida: { alumno: Alumno; de: Condicion; a: Condicion; evento: Evento }[] = [];
  for (const al of s.alumnos.filter(estaActivo)) {
    const ev = [...s.eventos]
      .reverse()
      .find((e) => e.alumnoId === al.id && e.antes && e.despues && ['asistencia', 'ajuste', 'edicion'].includes(e.tipo));
    if (!ev?.antes || !ev.despues) continue;
    const de = condicion(ev.antes.dictadas, ev.antes.asistidas);
    const a = condicion(ev.despues.dictadas, ev.despues.asistidas);
    if (de !== a) salida.push({ alumno: al, de, a, evento: ev });
  }
  return salida;
}

// ---------- Fechas (reloj siempre recibido de afuera) ----------
export function hoyISO(ahora: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_HORARIA }).format(ahora);
}
export function restarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}
const fechaValida = (t: unknown): t is string => {
  if (typeof t !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const d = new Date(`${t}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
};

// ---------- Validaciones ----------
export interface ErrorCampo {
  campo: string;
  mensaje: string;
}
const entero = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

export function validarAsistencia(dictadas: unknown, asistidas: unknown): ErrorCampo[] {
  const e: ErrorCampo[] = [];
  if (!entero(dictadas) || dictadas < 0) e.push({ campo: 'dictadas', mensaje: 'Escribí las clases dictadas como un número entero (0 o más).' });
  else if (dictadas > CLASES_POR_ANIO) e.push({ campo: 'dictadas', mensaje: `El año tiene ${CLASES_POR_ANIO} clases: no puede haber más de ${CLASES_POR_ANIO} dictadas.` });
  if (!entero(asistidas) || asistidas < 0) e.push({ campo: 'asistidas', mensaje: 'Escribí las clases asistidas como un número entero (0 o más).' });
  if (!e.length && (asistidas as number) > (dictadas as number))
    e.push({ campo: 'asistidas', mensaje: `No puede haber más clases asistidas (${asistidas}) que dictadas (${dictadas}). Corregí uno de los dos números.` });
  return e;
}
export function validarDatosAlumno(d: Partial<Record<keyof DatosAlumno, unknown>>): ErrorCampo[] {
  const e: ErrorCampo[] = [];
  if (typeof d.nombre !== 'string' || d.nombre.trim().length < 2 || d.nombre.length > 80)
    e.push({ campo: 'nombre', mensaje: 'Escribí el nombre completo (entre 2 y 80 letras).' });
  if (!entero(d.edad) || d.edad > 110) e.push({ campo: 'edad', mensaje: 'Escribí la edad en años, con un número entero.' });
  else if (d.edad < EDAD_MINIMA)
    e.push({ campo: 'edad', mensaje: `No se puede inscribir a alguien menor de ${EDAD_MINIMA} años (tiene ${d.edad}). Con ${EDAD_MINIMA} cumplidos sí se puede.` });
  if (d.primariaCompleta !== true)
    e.push({ campo: 'primariaCompleta', mensaje: 'Para inscribirse hace falta tener la primaria completa. Marcá la casilla solo si la tiene.' });
  if (!TURNOS.includes(d.turno as Turno)) e.push({ campo: 'turno', mensaje: 'Elegí el turno: Mañana o Tarde.' });
  if (!ANIOS.includes(d.anio as Anio)) e.push({ campo: 'anio', mensaje: 'Elegí el año: 1.º o 2.º.' });
  e.push(...validarAsistencia(d.dictadas, d.asistidas));
  if (typeof d.observaciones !== 'string' || d.observaciones.length > 300)
    e.push({ campo: 'observaciones', mensaje: 'Las observaciones pueden tener hasta 300 letras.' });
  return e;
}
const CAMPOS: (keyof DatosAlumno)[] = ['nombre', 'edad', 'primariaCompleta', 'turno', 'anio', 'dictadas', 'asistidas', 'observaciones'];
export const ETIQUETA_CAMPO: Record<keyof DatosAlumno, string> = {
  nombre: 'Nombre',
  edad: 'Edad',
  primariaCompleta: 'Primaria completa',
  turno: 'Turno',
  anio: 'Año',
  dictadas: 'Clases dictadas',
  asistidas: 'Clases asistidas',
  observaciones: 'Observaciones',
};
const extraerDatos = (a: Alumno | Record<string, unknown>): DatosAlumno =>
  Object.fromEntries(CAMPOS.map((c) => [c, (a as Record<string, unknown>)[c]])) as unknown as DatosAlumno;
const limpiar = (d: DatosAlumno): DatosAlumno => ({ ...d, nombre: d.nombre.trim(), observaciones: d.observaciones.trim() });
export const mensajeCupoLleno = (turno: Turno, anio: Anio) =>
  `Turno completo: ${turno} de ${anio}.º año ya tiene ${CUPO_POR_TURNO} de ${CUPO_POR_TURNO} alumnos activos. Se libera un lugar con una baja o un archivo; mientras tanto, mirá el otro turno.`;

// ---------- Ejecución de comandos ----------
export type Codigo =
  | 'VALIDACION'
  | 'CUPO_LLENO'
  | 'PERMISO'
  | 'CONFLICTO'
  | 'ID_REUTILIZADO'
  | 'NO_ENCONTRADO'
  | 'ESTADO_INVALIDO'
  | 'PERSISTENCIA'
  | 'ALMACEN_INVALIDO';
export interface Rechazo {
  ok: false;
  codigo: Codigo;
  mensaje: string;
  errores?: ErrorCampo[];
}
export interface Exito {
  ok: true;
  estado: Estado;
  evento: Evento;
  repetido: boolean;
}
export type Resultado = Exito | Rechazo;

const rechazo = (codigo: Codigo, mensaje: string, errores?: ErrorCampo[]): Rechazo => ({ ok: false, codigo, mensaje, errores });
const pad = (n: number) => String(n).padStart(3, '0');
export const siguienteId = (prefijo: string, ids: string[]) => `${prefijo}-${pad(Math.max(0, ...ids.map(numeroDe)) + 1)}`;

function estable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(estable).join(',')}]`;
  if (v && typeof v === 'object')
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${estable((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}
const huella = (c: ComandoEntrada) => estable({ tipo: c.tipo, entidad: c.entidad, actor: c.actor.id, datos: c.datos });

type BaseEv = Pick<Evento, 'entidadTipo' | 'entidadId' | 'alumnoId' | 'motivo' | 'vinculadoA'>;
type Borrador = { alumnos?: Alumno[]; propuestas?: Propuesta[]; evento: Omit<Evento, 'id' | 'comandoId' | 'instante' | 'perfil' | 'actorId' | 'revision'> };
const sinPropuesta = 'Sin cambios en cantidades ni estados: la propuesta no mueve nada hasta ser aprobada.';

export function ejecutar(estado: Estado, c: ComandoEntrada): Resultado {
  // 1. Idempotencia
  const previo = estado.comandos.find((x) => x.id === c.id);
  if (previo) {
    if (huella(previo) !== huella(c)) return rechazo('ID_REUTILIZADO', `El identificador de operación ${c.id} ya se usó con otros datos. No se cambió nada.`);
    const ev = estado.eventos.find((e) => e.id === previo.eventoId);
    if (previo.resultado === 'aplicado' && ev) return { ok: true, estado, evento: ev, repetido: true };
    return rechazo('VALIDACION', previo.motivoRechazo ?? 'Esta operación ya había sido rechazada.');
  }
  // 2. Permisos (en el motor, no solo en los botones)
  if (!PERMISOS[c.actor.perfil]?.includes(c.tipo))
    return rechazo('PERMISO', `El perfil ${NOMBRE_PERFIL[c.actor.perfil] ?? c.actor.perfil} no puede hacer esta operación.`);
  // 3. Concurrencia optimista
  if (c.revisionEsperada !== estado.revision)
    return rechazo('CONFLICTO', `Los datos cambiaron mientras trabajabas (esperabas la revisión ${c.revisionEsperada}, la vigente es la ${estado.revision}). Actualizá los datos, revisalos y confirmá de nuevo.`);

  const ahora = c.instante;
  const hoy = hoyISO(new Date(ahora));
  const r = manejar(estado, c, hoy);
  if ('ok' in r) return r;

  const revision = estado.revision + 1;
  const evento: Evento = {
    ...r.evento,
    id: siguienteId('evt', estado.eventos.map((e) => e.id)),
    comandoId: c.id,
    instante: ahora,
    perfil: c.actor.perfil,
    actorId: c.actor.id,
    revision,
  };
  const comando: Comando = { ...c, resultado: 'aplicado', eventoId: evento.id };
  const nuevo: Estado = {
    ...estado,
    revision,
    alumnos: r.alumnos ?? estado.alumnos,
    propuestas: r.propuestas ?? estado.propuestas,
    eventos: [...estado.eventos, evento],
    comandos: [...estado.comandos, comando],
  };
  return { ok: true, estado: nuevo, evento, repetido: false };
}

function manejar(s: Estado, c: ComandoEntrada, hoy: string): Borrador | Rechazo {
  const d = c.datos ?? {};
  const alumno = s.alumnos.find((a) => a.id === c.entidad);
  const reemplazar = (nuevo: Alumno) => s.alumnos.map((a) => (a.id === nuevo.id ? nuevo : a));
  const base: BaseEv = { entidadTipo: 'alumno', entidadId: c.entidad, alumnoId: c.entidad, motivo: null, vinculadoA: null };

  switch (c.tipo) {
    case 'alta_alumno': {
      const datos = extraerDatos(d);
      const errores = validarDatosAlumno(datos);
      if (errores.length) return rechazo('VALIDACION', 'No se pudo anotar al alumno: revisá los datos marcados.', errores);
      if (lugaresLibres(s, datos.turno, datos.anio) <= 0) return rechazo('CUPO_LLENO', mensajeCupoLleno(datos.turno, datos.anio));
      const nuevo: Alumno = { ...limpiar(datos), id: siguienteId('alu', s.alumnos.map((a) => a.id)), estado: 'activo', fechaBaja: null, archivado: false, fechaArchivo: null, version: 1 };
      return {
        alumnos: [...s.alumnos, nuevo],
        evento: { ...base, entidadId: nuevo.id, alumnoId: nuevo.id, tipo: 'alta', versionAnterior: null, versionNueva: 1, antes: null, despues: nuevo,
          efecto: { texto: `Alta en ${nuevo.turno} ${nuevo.anio}.º año: ocupa un lugar (quedan ${lugaresLibres(s, nuevo.turno, nuevo.anio) - 1}).`, cupos: [{ turno: nuevo.turno, anio: nuevo.anio, ocupados: 1 }] } },
      };
    }
    case 'editar_alumno': {
      if (!alumno) return rechazo('NO_ENCONTRADO', 'No encontramos a ese alumno.');
      if (alumno.archivado) return rechazo('ESTADO_INVALIDO', 'El alumno está archivado: no se puede editar.');
      const datos = extraerDatos(d);
      const errores = validarDatosAlumno(datos);
      if (errores.length) return rechazo('VALIDACION', 'No se pudo guardar: revisá los datos marcados.', errores);
      const limpio = limpiar(datos);
      if (CAMPOS.every((k) => limpio[k] === alumno[k])) return rechazo('VALIDACION', 'No hay cambios para guardar.');
      return cambiarAlumno(s, alumno, limpio, base, 'edicion', 'Datos editados.', reemplazar);
    }
    case 'actualizar_asistencia': {
      if (!alumno) return rechazo('NO_ENCONTRADO', 'No encontramos a ese alumno.');
      if (!estaActivo(alumno)) return rechazo('ESTADO_INVALIDO', 'Solo se carga asistencia a alumnos activos.');
      const errores = validarAsistencia(d.dictadas, d.asistidas);
      if (errores.length) return rechazo('VALIDACION', errores[0].mensaje, errores);
      const nuevo = { ...alumno, dictadas: d.dictadas as number, asistidas: d.asistidas as number, version: alumno.version + 1 };
      const cond = condicion(nuevo.dictadas, nuevo.asistidas);
      const pct = porcentaje(nuevo.dictadas, nuevo.asistidas);
      return {
        alumnos: reemplazar(nuevo),
        evento: { ...base, tipo: 'asistencia', versionAnterior: alumno.version, versionNueva: nuevo.version, antes: alumno, despues: nuevo,
          efecto: { texto: `Asistencia ${nuevo.asistidas} de ${nuevo.dictadas}: ${NOMBRE_CONDICION[cond]}${pct ? ` (${pct})` : ''}.`, cupos: [] } },
      };
    }
    case 'marcar_baja': {
      if (!alumno) return rechazo('NO_ENCONTRADO', 'No encontramos a ese alumno.');
      if (alumno.archivado || alumno.estado !== 'activo') return rechazo('ESTADO_INVALIDO', 'Solo se puede dar de baja a un alumno activo.');
      if (!fechaValida(d.fecha)) return rechazo('VALIDACION', 'Elegí una fecha de baja válida.', [{ campo: 'fecha', mensaje: 'Elegí una fecha de baja válida.' }]);
      if (d.fecha > hoy) return rechazo('VALIDACION', 'La fecha de baja no puede ser futura.', [{ campo: 'fecha', mensaje: 'La fecha de baja no puede ser futura.' }]);
      const nuevo: Alumno = { ...alumno, estado: 'baja', fechaBaja: d.fecha, version: alumno.version + 1 };
      return {
        alumnos: reemplazar(nuevo),
        evento: { ...base, tipo: 'baja', versionAnterior: alumno.version, versionNueva: nuevo.version, antes: alumno, despues: nuevo,
          efecto: { texto: `Baja el ${d.fecha}: libera un lugar en ${alumno.turno} ${alumno.anio}.º año y sale de los contadores de condición.`, cupos: [{ turno: alumno.turno, anio: alumno.anio, ocupados: -1 }] } },
      };
    }
    case 'archivar_alumno': {
      if (!alumno) return rechazo('NO_ENCONTRADO', 'No encontramos a ese alumno.');
      if (alumno.archivado) return rechazo('ESTADO_INVALIDO', 'El alumno ya está archivado.');
      const nuevo: Alumno = { ...alumno, archivado: true, fechaArchivo: hoy, version: alumno.version + 1 };
      const libera = estaActivo(alumno);
      return {
        alumnos: reemplazar(nuevo),
        evento: { ...base, tipo: 'archivo', versionAnterior: alumno.version, versionNueva: nuevo.version, antes: alumno, despues: nuevo,
          efecto: { texto: libera ? `Archivado: libera un lugar en ${alumno.turno} ${alumno.anio}.º año. El historial se conserva.` : 'Archivado: sale de las listas. El historial se conserva.',
            cupos: libera ? [{ turno: alumno.turno, anio: alumno.anio, ocupados: -1 }] : [] } },
      };
    }
    case 'proponer_correccion': {
      if (!alumno) return rechazo('NO_ENCONTRADO', 'No encontramos a ese alumno.');
      if (alumno.archivado) return rechazo('ESTADO_INVALIDO', 'El alumno está archivado: no admite correcciones.');
      if (d.versionPartida !== undefined && d.versionPartida !== alumno.version)
        return rechazo('CONFLICTO', 'La ficha cambió desde que la abriste. Actualizá, revisá y volvé a proponer.');
      const motivo = typeof d.motivo === 'string' ? d.motivo.trim() : '';
      if (motivo.length < 5) return rechazo('VALIDACION', 'Contá el motivo de la corrección (al menos 5 letras).', [{ campo: 'motivo', mensaje: 'Contá el motivo de la corrección (al menos 5 letras).' }]);
      const pedidos = (d.cambios && typeof d.cambios === 'object' ? d.cambios : {}) as Record<string, unknown>;
      const cambios: Partial<DatosAlumno> = {};
      for (const k of CAMPOS) if (k in pedidos && pedidos[k] !== alumno[k]) (cambios as Record<string, unknown>)[k] = pedidos[k];
      if (!Object.keys(cambios).length) return rechazo('VALIDACION', 'Cambiá al menos un dato para proponer una corrección.');
      const errores = validarDatosAlumno({ ...extraerDatos(alumno), ...cambios });
      if (errores.length) return rechazo('VALIDACION', 'La corrección propuesta no es válida.', errores);
      const prop: Propuesta = { id: siguienteId('prop', s.propuestas.map((p) => p.id)), alumnoId: alumno.id, versionPartida: alumno.version, cambios, motivo,
        creador: c.actor.id, creadaEn: c.instante, estado: 'pendiente', decisor: null, decididaEn: null, motivoDecision: null, comandoId: c.id, eventoDecisionId: null };
      return {
        propuestas: [...s.propuestas, prop],
        evento: { entidadTipo: 'propuesta', entidadId: prop.id, alumnoId: alumno.id, tipo: 'propuesta_creada', motivo, vinculadoA: null,
          versionAnterior: null, versionNueva: null, antes: null, despues: null, efecto: { texto: sinPropuesta, cupos: [] } },
      };
    }
    case 'aprobar_propuesta':
    case 'rechazar_propuesta': {
      const prop = s.propuestas.find((p) => p.id === c.entidad);
      if (!prop) return rechazo('NO_ENCONTRADO', 'No encontramos esa propuesta.');
      if (prop.estado !== 'pendiente') return rechazo('ESTADO_INVALIDO', 'Esa propuesta ya fue decidida.');
      if (prop.creador === c.actor.id) return rechazo('PERMISO', 'Quien creó la propuesta no puede decidir sobre ella: tiene que hacerlo otra persona.');
      const motivoDec = typeof d.motivo === 'string' ? d.motivo.trim() : '';
      const dec = { decisor: c.actor.id, decididaEn: c.instante, motivoDecision: motivoDec || null };
      const nuevaProp = (estado: 'aprobada' | 'rechazada', evId: string): Propuesta[] => s.propuestas.map((p) => (p.id === prop.id ? { ...p, ...dec, estado, eventoDecisionId: evId } : p));
      const evId = siguienteId('evt', s.eventos.map((e) => e.id));
      if (c.tipo === 'rechazar_propuesta') {
        if (motivoDec.length < 5) return rechazo('VALIDACION', 'Escribí por qué se rechaza (al menos 5 letras).', [{ campo: 'motivo', mensaje: 'Escribí por qué se rechaza (al menos 5 letras).' }]);
        return { propuestas: nuevaProp('rechazada', evId),
          evento: { entidadTipo: 'propuesta', entidadId: prop.id, alumnoId: prop.alumnoId, tipo: 'propuesta_rechazada', motivo: motivoDec, vinculadoA: null,
            versionAnterior: null, versionNueva: null, antes: null, despues: null, efecto: { texto: sinPropuesta, cupos: [] } } };
      }
      const al = s.alumnos.find((a) => a.id === prop.alumnoId);
      if (!al || al.archivado) return rechazo('ESTADO_INVALIDO', 'El alumno ya no está disponible para corregir.');
      if (al.version !== prop.versionPartida)
        return rechazo('CONFLICTO', `La ficha cambió después de la propuesta (partía de la versión ${prop.versionPartida}, hoy es la ${al.version}). Rechazala y pedí una nueva.`);
      const merged = limpiar({ ...extraerDatos(al), ...prop.cambios });
      const errores = validarDatosAlumno(merged);
      if (errores.length) return rechazo('VALIDACION', 'La corrección ya no es válida.', errores);
      const r = cambiarAlumno(s, al, merged, { ...base, entidadId: prop.id, alumnoId: al.id, motivo: prop.motivo }, 'ajuste', 'Ajuste aprobado.', (n) => s.alumnos.map((a) => (a.id === n.id ? n : a)));
      if ('ok' in r) return r;
      const previoEv = [...s.eventos].reverse().find((e) => e.alumnoId === al.id && e.entidadTipo === 'alumno');
      r.evento.entidadTipo = 'propuesta';
      r.evento.vinculadoA = { alumnoId: al.id, eventoId: previoEv?.id ?? null, propuestaId: prop.id };
      return { ...r, propuestas: nuevaProp('aprobada', evId) };
    }
  }
}

function cambiarAlumno(s: Estado, alumno: Alumno, datos: DatosAlumno, base: BaseEv,
  tipo: 'edicion' | 'ajuste', texto: string, reemplazar: (n: Alumno) => Alumno[]): Borrador | Rechazo {
  const cambiaCombo = datos.turno !== alumno.turno || datos.anio !== alumno.anio;
  const cupos: EfectoCupo[] = [];
  if (cambiaCombo && estaActivo(alumno)) {
    if (lugaresLibres(s, datos.turno, datos.anio, alumno.id) <= 0) return rechazo('CUPO_LLENO', mensajeCupoLleno(datos.turno, datos.anio));
    cupos.push({ turno: alumno.turno, anio: alumno.anio, ocupados: -1 }, { turno: datos.turno, anio: datos.anio, ocupados: 1 });
  }
  const nuevo: Alumno = { ...alumno, ...datos, version: alumno.version + 1 };
  const cambios = CAMPOS.filter((k) => alumno[k] !== nuevo[k]).map((k) => ETIQUETA_CAMPO[k].toLowerCase());
  return {
    alumnos: reemplazar(nuevo),
    evento: { ...base, tipo, versionAnterior: alumno.version, versionNueva: nuevo.version, antes: alumno, despues: nuevo,
      efecto: { texto: `${texto} Cambió: ${cambios.join(', ')}.${cupos.length ? ` Pasa a ${datos.turno} ${datos.anio}.º año.` : ''}`, cupos } },
  };
}

// ---------- Estado inicial (semilla) ----------
const NOMBRES = ['Marta Gómez', 'Julián Ferreyra', 'Lucía Benítez', 'Rodrigo Sosa', 'Carolina Ledesma', 'Esteban Ríos', 'Noelia Acuña', 'Gabriel Molina', 'Silvana Pereyra', 'Tomás Villalba', 'Beatriz Cardozo', 'Hernán Duarte', 'Paula Quiroga', 'Matías Herrera', 'Valeria Núñez', 'Oscar Maidana', 'Graciela Roldán', 'Facundo Ibarra'];
const EDADES = [34, 27, 45, 52, 38, 61, 29, 41, 23, 36, 58, 31, 47, 64, 19, 33, 55, 26];
const OBS: Record<number, string> = { 4: 'Trae herramientas propias.', 11: 'Avisó que trabaja los miércoles; hablar con la coordinadora.', 15: 'Faltó varias semanas por salud.', 17: 'Cuida a un familiar y llega tarde.', 18: 'Se mudó de ciudad.' };

export function crearSemilla(ahora: Date): Estado {
  const hoy = hoyISO(ahora);
  const asistidas = [14, 13, 13, 12, 14, 11, 12, 13, 14, 12, 10, 11, 13, 12, 7, 13, 9, 5];
  const alumnos: Alumno[] = NOMBRES.map((nombre, i) => {
    const n = i + 1;
    const turno: Turno = n <= 12 || n === 16 || n === 17 ? 'Mañana' : 'Tarde';
    const anio: Anio = n <= 15 ? 1 : 2;
    return { id: `alu-${pad(n)}`, nombre, edad: EDADES[i], primariaCompleta: true, turno: n === 18 ? 'Tarde' : turno, anio, dictadas: 14, asistidas: asistidas[i],
      observaciones: OBS[n] ?? '', estado: 'activo', fechaBaja: null, archivado: false, fechaArchivo: null, version: 1 };
  });
  const por = (id: string) => alumnos.find((a) => a.id === id)!;
  const inst = (dias: number) => new Date(ahora.getTime() - dias * 86400000).toISOString();
  const op = ACTORES.operacion;
  const rv = ACTORES.revisor;

  // Antecedentes: alumno 18 con baja, asistencia del 15 y dos propuestas
  const a18 = por('alu-018');
  const a18Antes: Alumno = { ...a18 };
  a18.estado = 'baja';
  a18.fechaBaja = restarDias(hoy, 30);
  a18.version = 2;
  const a15 = por('alu-015');
  const a15Antes: Alumno = { ...a15, dictadas: 12, asistidas: 8 };
  a15.version = 2;

  const ev = (n: number, cmd: string, p: Partial<Evento> & Pick<Evento, 'tipo' | 'entidadId' | 'alumnoId' | 'efecto' | 'instante' | 'perfil' | 'actorId'>): Evento => ({
    id: `evt-${pad(n)}`, comandoId: cmd, entidadTipo: 'alumno', motivo: null, versionAnterior: null, versionNueva: null, antes: null, despues: null, revision: n, vinculadoA: null, ...p });
  const cm = (n: number, tipo: TipoComando, entidad: string, actor: Actor, dias: number, datos: Record<string, unknown>, extra: Partial<Comando> = {}): Comando =>
    ({ id: `cmd-${pad(n)}`, tipo, entidad, actor, instante: inst(dias), revisionEsperada: n - 1, datos, resultado: 'aplicado', eventoId: `evt-${pad(n)}`, ...extra });

  const comandos: Comando[] = [
    cm(1, 'marcar_baja', 'alu-018', op, 30, { fecha: a18.fechaBaja }),
    cm(2, 'actualizar_asistencia', 'alu-015', op, 12, { dictadas: 14, asistidas: 7 }),
    cm(3, 'proponer_correccion', 'alu-006', op, 9, { cambios: { asistidas: 12 }, motivo: 'Faltó el 3 de mayo pero había avisado con certificado.' }),
    cm(4, 'proponer_correccion', 'alu-017', op, 8.5, { cambios: { asistidas: 10 }, motivo: 'Una clase quedó cargada como ausente por error.' }),
    cm(5, 'rechazar_propuesta', 'prop-001', rv, 8, { motivo: 'El certificado no corresponde a esa fecha.' }),
    { id: 'cmd-006', tipo: 'alta_alumno', entidad: 'alumno', actor: op, instante: inst(2), revisionEsperada: 5, datos: { nombre: 'Persona de prueba', edad: 30, primariaCompleta: true, turno: 'Mañana', anio: 1, dictadas: 0, asistidas: 0, observaciones: '' },
      resultado: 'rechazado', eventoId: null, motivoRechazo: mensajeCupoLleno('Mañana', 1) },
  ];
  const eventos: Evento[] = [
    ev(1, 'cmd-001', { tipo: 'baja', entidadId: 'alu-018', alumnoId: 'alu-018', instante: inst(30), perfil: 'operacion', actorId: op.id, versionAnterior: 1, versionNueva: 2, antes: a18Antes, despues: { ...a18 },
      efecto: { texto: `Baja el ${a18.fechaBaja}: libera un lugar en Tarde 2.º año y sale de los contadores de condición.`, cupos: [{ turno: 'Tarde', anio: 2, ocupados: -1 }] } }),
    ev(2, 'cmd-002', { tipo: 'asistencia', entidadId: 'alu-015', alumnoId: 'alu-015', instante: inst(12), perfil: 'operacion', actorId: op.id, versionAnterior: 1, versionNueva: 2, antes: a15Antes, despues: { ...a15 },
      efecto: { texto: 'Asistencia 7 de 14: Libre (50,0 %).', cupos: [] } }),
    ev(3, 'cmd-003', { tipo: 'propuesta_creada', entidadTipo: 'propuesta', entidadId: 'prop-001', alumnoId: 'alu-006', instante: inst(9), perfil: 'operacion', actorId: op.id,
      motivo: 'Faltó el 3 de mayo pero había avisado con certificado.', efecto: { texto: sinPropuesta, cupos: [] } }),
    ev(4, 'cmd-004', { tipo: 'propuesta_creada', entidadTipo: 'propuesta', entidadId: 'prop-002', alumnoId: 'alu-017', instante: inst(8.5), perfil: 'operacion', actorId: op.id,
      motivo: 'Una clase quedó cargada como ausente por error.', efecto: { texto: sinPropuesta, cupos: [] } }),
    ev(5, 'cmd-005', { tipo: 'propuesta_rechazada', entidadTipo: 'propuesta', entidadId: 'prop-001', alumnoId: 'alu-006', instante: inst(8), perfil: 'revisor', actorId: rv.id,
      motivo: 'El certificado no corresponde a esa fecha.', efecto: { texto: sinPropuesta, cupos: [] } }),
  ];
  const propuestas: Propuesta[] = [
    { id: 'prop-001', alumnoId: 'alu-006', versionPartida: 1, cambios: { asistidas: 12 }, motivo: 'Faltó el 3 de mayo pero había avisado con certificado.', creador: op.id, creadaEn: inst(9),
      estado: 'rechazada', decisor: rv.id, decididaEn: inst(8), motivoDecision: 'El certificado no corresponde a esa fecha.', comandoId: 'cmd-003', eventoDecisionId: 'evt-005' },
    { id: 'prop-002', alumnoId: 'alu-017', versionPartida: 1, cambios: { asistidas: 10 }, motivo: 'Una clase quedó cargada como ausente por error.', creador: op.id, creadaEn: inst(8.5),
      estado: 'pendiente', decisor: null, decididaEn: null, motivoDecision: null, comandoId: 'cmd-004', eventoDecisionId: null },
  ];
  return { schemaVersion: 2, revision: 5, alumnos, eventos, comandos, propuestas };
}

// ---------- Migración y validación de copias ----------
export function validarEstado(x: unknown): { ok: true; estado: Estado } | { ok: false; errores: string[] } {
  const err: string[] = [];
  const o = x as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return { ok: false, errores: ['La copia no tiene el formato esperado.'] };
  if (o.schemaVersion !== 2) err.push(`Versión de formato desconocida: ${String(o.schemaVersion)}.`);
  if (!entero(o.revision) || o.revision < 0) err.push('Falta la revisión.');
  for (const k of ['alumnos', 'eventos', 'comandos', 'propuestas']) if (!Array.isArray(o[k])) err.push(`Falta la lista de ${k}.`);
  if (err.length) return { ok: false, errores: err };
  const e = o as unknown as Estado;
  const repetidos = (nombre: string, ids: unknown[]) => {
    if (ids.some((i) => typeof i !== 'string' || !i)) err.push(`Hay ${nombre} sin identificador.`);
    const vistos = new Set<unknown>();
    for (const i of ids) {
      if (vistos.has(i)) err.push(`Identificador repetido en ${nombre}: ${String(i)}.`);
      vistos.add(i);
    }
  };
  repetidos('alumnos', e.alumnos.map((a) => a?.id));
  repetidos('eventos', e.eventos.map((a) => a?.id));
  repetidos('comandos', e.comandos.map((a) => a?.id));
  repetidos('propuestas', e.propuestas.map((a) => a?.id));
  for (const a of e.alumnos) {
    if (!a || typeof a !== 'object') { err.push('Hay un alumno con formato inválido.'); continue; }
    if (validarDatosAlumno(a).length || !['activo', 'baja'].includes(a.estado) || typeof a.archivado !== 'boolean' || !entero(a.version))
      err.push(`El alumno ${a.id} tiene datos inválidos.`);
  }
  for (const t of TURNOS) for (const y of ANIOS)
    if (ocupados(e, t, y) > CUPO_POR_TURNO) err.push(`${t} ${y}.º año tiene más de ${CUPO_POR_TURNO} alumnos activos.`);
  const alu = new Set(e.alumnos.map((a) => a.id));
  const com = new Set(e.comandos.map((a) => a.id));
  const evs = new Set(e.eventos.map((a) => a.id));
  const props = new Set(e.propuestas.map((a) => a.id));
  for (const ev of e.eventos) {
    if (!com.has(ev.comandoId)) err.push(`El evento ${ev.id} apunta a un comando que no existe (${ev.comandoId}).`);
    if (!alu.has(ev.alumnoId)) err.push(`El evento ${ev.id} apunta a un alumno que no existe (${ev.alumnoId}).`);
    if (ev.entidadTipo === 'propuesta' && !props.has(ev.entidadId)) err.push(`El evento ${ev.id} apunta a una propuesta que no existe (${ev.entidadId}).`);
  }
  for (const c of e.comandos) {
    if (c.resultado === 'aplicado' && (!c.eventoId || !evs.has(c.eventoId))) err.push(`El comando ${c.id} está aplicado pero su evento no existe.`);
    if (c.resultado === 'rechazado' && c.eventoId) err.push(`El comando rechazado ${c.id} no puede tener evento.`);
  }
  for (const p of e.propuestas) {
    if (!alu.has(p.alumnoId)) err.push(`La propuesta ${p.id} apunta a un alumno que no existe (${p.alumnoId}).`);
    if (!com.has(p.comandoId)) err.push(`La propuesta ${p.id} apunta a un comando que no existe (${p.comandoId}).`);
    if (p.eventoDecisionId && !evs.has(p.eventoDecisionId)) err.push(`La propuesta ${p.id} apunta a un evento que no existe.`);
  }
  return err.length ? { ok: false, errores: err.slice(0, 12) } : { ok: true, estado: e };
}

/** Convierte una copia v1 o v2 a v2 sin tocar nada: la validación completa va después. */
export function migrar(x: unknown): { ok: true; estado: unknown; migrado: boolean } | { ok: false; errores: string[] } {
  const o = x as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return { ok: false, errores: ['La copia no tiene el formato esperado.'] };
  if (o.schemaVersion === 2) return { ok: true, estado: o, migrado: false };
  if (o.schemaVersion === 1) {
    if (!Array.isArray(o.alumnos)) return { ok: false, errores: ['La copia v1 no tiene la lista de alumnos.'] };
    const alumnos = o.alumnos.map((a: Record<string, unknown>) => ({ estado: 'activo', fechaBaja: null, archivado: false, fechaArchivo: null, version: 1, observaciones: '', ...a }));
    return { ok: true, migrado: true, estado: { schemaVersion: 2, revision: 1, alumnos, eventos: [], comandos: [], propuestas: Array.isArray(o.propuestas) ? o.propuestas : [] } };
  }
  return { ok: false, errores: [`Versión de formato desconocida: ${String(o.schemaVersion)}.`] };
}
export function interpretarCopia(texto: string): { ok: true; estado: Estado; migrado: boolean } | { ok: false; errores: string[] } {
  let json: unknown;
  try { json = JSON.parse(texto); } catch { return { ok: false, errores: ['El archivo está incompleto o no es una copia válida (no se pudo leer).'] }; }
  const m = migrar(json);
  if (!m.ok) return m;
  const v = validarEstado(m.estado);
  return v.ok ? { ok: true, estado: v.estado, migrado: m.migrado } : v;
}

// ---------- Almacenamiento (adaptador inyectable) ----------
export interface Almacen {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
export type Carga = { estado: 'vacio' } | { estado: 'ok'; datos: Estado; migrado: boolean } | { estado: 'invalido'; errores: string[] };

export function cargar(al: Almacen): Carga {
  let raw: string | null;
  try { raw = al.getItem(CLAVE_ALMACEN); } catch { return { estado: 'invalido', errores: ['El navegador no deja leer los datos guardados.'] }; }
  if (raw === null) return { estado: 'vacio' };
  const r = interpretarCopia(raw);
  return r.ok ? { estado: 'ok', datos: r.estado, migrado: r.migrado } : { estado: 'invalido', errores: r.errores };
}
const guardar = (al: Almacen, e: Estado): Rechazo | null => {
  try { al.setItem(CLAVE_ALMACEN, JSON.stringify(e)); return null; }
  catch { return rechazo('PERSISTENCIA', 'No se pudo guardar en este navegador (¿sin espacio o en modo privado?). No se cambió nada y lo que escribiste sigue ahí: probá de nuevo.'); }
};

/** Ejecuta un comando contra lo guardado y persiste UNA vez antes de devolver éxito. */
export function ejecutarEnAlmacen(al: Almacen, c: ComandoEntrada): Resultado {
  const carga = cargar(al);
  if (carga.estado !== 'ok') return rechazo('ALMACEN_INVALIDO', 'Los datos guardados no se pueden usar. Restaurá una copia o los datos de ejemplo.');
  const r = ejecutar(carga.datos, c);
  if (!r.ok || r.repetido) return r;
  return guardar(al, r.estado) ?? r;
}
/** Primera visita: siembra solo si la clave no existe. Migra si hace falta. */
export function iniciar(al: Almacen, ahora: Date): Carga | Rechazo {
  const c = cargar(al);
  if (c.estado === 'vacio') {
    const s = crearSemilla(ahora);
    return guardar(al, s) ?? { estado: 'ok', datos: s, migrado: false };
  }
  if (c.estado === 'ok' && c.migrado) guardar(al, c.datos);
  return c;
}
export function restaurarSemilla(al: Almacen, perfil: Perfil, ahora: Date): Resultado | { ok: true; estado: Estado } {
  if (perfil !== 'operacion') return rechazo('PERMISO', 'Solo el perfil Operación puede restaurar datos.');
  const s = crearSemilla(ahora);
  return guardar(al, s) ?? { ok: true, estado: s };
}
export function restaurarCopia(al: Almacen, perfil: Perfil, texto: string): { ok: true; estado: Estado } | Rechazo {
  if (perfil !== 'operacion') return rechazo('PERMISO', 'Solo el perfil Operación puede restaurar copias.');
  const r = interpretarCopia(texto);
  if (!r.ok) return rechazo('VALIDACION', `Copia rechazada, no se cambió nada: ${r.errores.join(' ')}`);
  return guardar(al, r.estado) ?? { ok: true, estado: r.estado };
}
export function exportarCopia(e: Estado, ahora: Date): string {
  return JSON.stringify({ formato: 'vivero-la-botica/padron', ...e, exportadoEn: ahora.toISOString() }, null, 2);
}

// ---------- CSV y conciliación ----------
const celda = (v: string | number) => {
  let t = String(v);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[",\n;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
export function aCSV(alumnos: Alumno[]): string {
  const cab = ['id', 'nombre', 'edad', 'turno', 'anio', 'estado', 'fecha_baja', 'clases_dictadas', 'clases_asistidas', 'porcentaje', 'condicion'];
  const filas = alumnos.map((a) => [a.id, a.nombre, a.edad, a.turno, a.anio, a.estado, a.fechaBaja ?? '', a.dictadas, a.asistidas, porcentaje(a.dictadas, a.asistidas) ?? 'Sin datos', NOMBRE_CONDICION[condicion(a.dictadas, a.asistidas)]]);
  return [cab, ...filas].map((f) => f.map(celda).join(',')).join('\r\n');
}

export function aCSVPorCurso(alumnos: Alumno[]): string {
  const orden = (a: Alumno) => ANIOS.indexOf(a.anio) * 10 + TURNOS.indexOf(a.turno);
  const ord = [...alumnos].sort((x, y) => orden(x) - orden(y) || numeroDe(x.id) - numeroDe(y.id));
  const filas = aCSV(ord).split('\r\n');
  const cursos = ord.map((a) => `${a.anio}.º año - ${a.turno}`);
  return [`curso,${filas[0]}`, ...filas.slice(1).map((f, i) => `${celda(cursos[i])},${f}`)].join('\r\n');
}

export interface ControlFila {
  control: string;
  esperado: string;
  obtenido: string;
  ok: boolean;
}
export function conciliar(s: Estado): ControlFila[] {
  const filas: ControlFila[] = [];
  const f = (control: string, esperado: string | number, obtenido: string | number) => filas.push({ control, esperado: String(esperado), obtenido: String(obtenido), ok: String(esperado) === String(obtenido) });
  // Estado reconstruido desde eventos: último "después" de cada alumno; sin eventos, el propio registro.
  const reconstruido = s.alumnos.map((a) => [...s.eventos].reverse().find((e) => e.alumnoId === a.id && e.despues)?.despues ?? a);
  for (const a of s.alumnos) {
    const r = reconstruido.find((x) => x.id === a.id)!;
    const igual = estable(a) === estable(r);
    if (!igual) f(`Ficha de ${a.nombre} (${a.id}) contra su último evento`, estable(r).slice(0, 80) + '…', estable(a).slice(0, 80) + '…');
  }
  f('Fichas que coinciden con su historial', s.alumnos.length, reconstruido.filter((r, i) => estable(r) === estable(s.alumnos[i])).length);
  for (const t of TURNOS) for (const y of ANIOS) {
    const reg = ocupados(s, t, y);
    const rec = reconstruido.filter((a) => estaActivo(a) && a.turno === t && a.anio === y).length;
    f(`Cupo ${t} ${y}.º año: ocupados (registros) contra ocupados (historial)`, reg, rec);
    f(`Cupo ${t} ${y}.º año: ocupados + lugares libres`, CUPO_POR_TURNO, reg + lugaresLibres(s, t, y));
  }
  const activos = s.alumnos.filter(estaActivo).length;
  const cond = resumenCondiciones(s);
  f('Alumnos activos contra suma de condiciones', activos, cond.regular + cond.riesgo + cond.libre + cond.sin_datos);
  f('Alumnos activos contra suma de cupos ocupados', activos, TURNOS.flatMap((t) => ANIOS.map((y) => ocupados(s, t, y))).reduce((x, y) => x + y, 0));
  f('Filas del CSV (padrón completo) contra alumnos no archivados', s.alumnos.filter((a) => !a.archivado).length, aCSV(filtrarPadron(s, { q: '', turno: '', anio: '' })).split('\r\n').length - 1);
  const aplicados = s.comandos.filter((c) => c.resultado === 'aplicado').length;
  f('Eventos contra comandos aplicados', aplicados, s.eventos.length);
  f('Comandos rechazados sin evento', 0, s.comandos.filter((c) => c.resultado === 'rechazado' && c.eventoId).length);
  f('Propuestas pendientes que ya movieron datos', 0, s.propuestas.filter((p) => p.estado === 'pendiente' && p.eventoDecisionId).length);
  return filas;
}
