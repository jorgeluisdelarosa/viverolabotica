import { describe, expect, it } from 'vitest';

import { CLAVE_ALMACEN } from './config';
import {
  ACTORES, aCSV, aCSVPorCurso, conciliar, condicion, crearSemilla, ejecutar, ejecutarEnAlmacen, filtrarPadron, interpretarCopia, iniciar,
  lugaresLibres, ocupados, porcentaje, restaurarCopia, validarEstado, type Almacen, type ComandoEntrada, type Estado,
} from './engine';

const AHORA = new Date('2026-06-15T15:00:00Z'); // reloj fijo
const alta = { nombre: 'Nueva Persona', edad: 18, primariaCompleta: true, turno: 'Tarde', anio: 1, dictadas: 0, asistidas: 0, observaciones: '' };
let n = 0;
const cmd = (tipo: ComandoEntrada['tipo'], entidad: string, datos: Record<string, unknown>, s: Estado, perfil: keyof typeof ACTORES = 'operacion', id?: string): ComandoEntrada => ({
  id: id ?? `t-${++n}`, tipo, entidad, actor: ACTORES[perfil], instante: AHORA.toISOString(), revisionEsperada: s.revision, datos,
});
const memoria = (inicial?: string, fallos = 0): Almacen & { datos: Map<string, string>; escrituras: number } => {
  const m = { datos: new Map<string, string>(), escrituras: 0, fallos,
    getItem(k: string) { return this.datos.get(k) ?? null; },
    setItem(k: string, v: string) { if (this.fallos > 0) { this.fallos--; throw new Error('cuota'); } this.escrituras++; this.datos.set(k, v); } };
  if (inicial) m.datos.set(CLAVE_ALMACEN, inicial);
  return m;
};

describe('condición exacta', () => {
  it('50 de 67 queda En riesgo aunque el redondeo parezca 75 %', () => {
    expect(condicion(67, 50)).toBe('riesgo');
    expect(porcentaje(67, 50)).toBe('74,6 %');
  });
  it('3 de 4 queda Regular; límites 60 y 75', () => {
    expect(condicion(4, 3)).toBe('regular');
    expect(condicion(5, 3)).toBe('riesgo');
    expect(condicion(100, 59)).toBe('libre');
    expect(condicion(100, 74)).toBe('riesgo');
  });
  it('0 clases dictadas: Sin datos, sin porcentaje', () => {
    expect(condicion(0, 0)).toBe('sin_datos');
    expect(porcentaje(0, 0)).toBeNull();
  });
});

describe('semilla', () => {
  const s = crearSemilla(AHORA);
  it('es válida y cumple los resultados esperados', () => {
    expect(validarEstado(s).ok).toBe(true);
    expect(ocupados(s, 'Mañana', 1)).toBe(12);
    expect(lugaresLibres(s, 'Tarde', 1)).toBe(9);
    const c = (id: string) => { const a = s.alumnos.find((x) => x.id === id)!; return condicion(a.dictadas, a.asistidas); };
    expect([c('alu-011'), c('alu-015'), c('alu-017')]).toEqual(['riesgo', 'libre', 'riesgo']);
    expect(s.alumnos.find((a) => a.id === 'alu-018')!.fechaBaja).toBe('2026-05-16');
    expect(s.comandos.filter((x) => x.resultado === 'aplicado')).toHaveLength(5);
    expect(s.propuestas.map((p) => p.estado).sort()).toEqual(['pendiente', 'rechazada']);
    expect(conciliar(s).filter((f) => !f.ok)).toEqual([]);
  });
  it('no se resiembra sobre datos existentes, ni con lista vacía', () => {
    const vacio = memoria(JSON.stringify({ ...s, alumnos: [], eventos: [], comandos: [], propuestas: [] }));
    iniciar(vacio, AHORA);
    expect(vacio.escrituras).toBe(0);
    expect(JSON.parse(vacio.datos.get(CLAVE_ALMACEN)!).alumnos).toHaveLength(0);
  });
});

describe('cupo y validaciones', () => {
  const s = crearSemilla(AHORA);
  it('turno completo bloquea el alta; con baja se libera', () => {
    const r = ejecutar(s, cmd('alta_alumno', 'alumno', { ...alta, turno: 'Mañana' }, s));
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.codigo).toBe('CUPO_LLENO'); expect(r.mensaje).toContain('Turno completo'); }
    const baja = ejecutar(s, cmd('marcar_baja', 'alu-004', { fecha: '2026-06-15' }, s));
    expect(baja.ok).toBe(true);
    if (baja.ok) {
      expect(ocupados(baja.estado, 'Mañana', 1)).toBe(11);
      expect(ejecutar(baja.estado, cmd('alta_alumno', 'alumno', { ...alta, turno: 'Mañana' }, baja.estado)).ok).toBe(true);
    }
  });
  it('rechaza menores, sin primaria y asistidas > dictadas; acepta 18', () => {
    const malo = (d: object) => ejecutar(s, cmd('alta_alumno', 'alumno', { ...alta, ...d }, s));
    expect(malo({ edad: 17 }).ok).toBe(false);
    expect(malo({ primariaCompleta: false }).ok).toBe(false);
    expect(malo({ dictadas: 4, asistidas: 5 }).ok).toBe(false);
    expect(malo({ edad: 18 }).ok).toBe(true);
  });
  it('archivar libera el lugar y conserva el registro', () => {
    const r = ejecutar(s, cmd('archivar_alumno', 'alu-001', {}, s));
    expect(r.ok && ocupados(r.estado, 'Mañana', 1)).toBe(11);
    if (r.ok) {
      expect(r.estado.alumnos).toHaveLength(18);
      expect(filtrarPadron(r.estado, { q: '', turno: '', anio: '' })).toHaveLength(17);
    }
  });
  it('los filtros se combinan con el buscador (sin importar tildes)', () => {
    expect(filtrarPadron(s, { q: 'GOMEZ', turno: 'Mañana', anio: 1 }).map((a) => a.id)).toEqual(['alu-001']);
    expect(filtrarPadron(s, { q: 'gomez', turno: 'Tarde', anio: '' })).toEqual([]);
  });
  it('el CSV concilia con el filtro', () => {
    const f = filtrarPadron(s, { q: '', turno: 'Tarde', anio: 1 });
    expect(aCSV(f).split('\r\n')).toHaveLength(f.length + 1);
  });
});

describe('idempotencia y concurrencia', () => {
  const s = crearSemilla(AHORA);
  it('mismo id y datos: un solo efecto; mismo id con otros datos: rechazo', () => {
    const c = cmd('actualizar_asistencia', 'alu-001', { dictadas: 15, asistidas: 14 }, s, 'operacion', 'dup-1');
    const a = ejecutar(s, c);
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const b = ejecutar(a.estado, { ...c, revisionEsperada: a.estado.revision });
    expect(b.ok && b.repetido).toBe(true);
    expect(b.ok && b.estado).toBe(a.estado);
    expect(b.ok && b.evento.id).toBe(a.evento.id);
    const otro = ejecutar(a.estado, { ...c, datos: { dictadas: 15, asistidas: 3 } });
    expect(!otro.ok && otro.codigo).toBe('ID_REUTILIZADO');
  });
  it('revisión vieja: conflicto sin escritura', () => {
    const al = memoria(JSON.stringify(s));
    const c = { ...cmd('actualizar_asistencia', 'alu-002', { dictadas: 15, asistidas: 14 }, s), revisionEsperada: s.revision - 1 };
    const r = ejecutarEnAlmacen(al, c);
    expect(!r.ok && r.codigo).toBe('CONFLICTO');
    expect(al.escrituras).toBe(0);
  });
});

describe('persistencia', () => {
  it('si falla el guardado: estado intacto y reintentar guarda una sola operación', () => {
    const s = crearSemilla(AHORA);
    const al = memoria(JSON.stringify(s), 1);
    const c = cmd('actualizar_asistencia', 'alu-003', { dictadas: 15, asistidas: 15 }, s, 'operacion', 'reint-1');
    const a = ejecutarEnAlmacen(al, c);
    expect(!a.ok && a.codigo).toBe('PERSISTENCIA');
    expect(JSON.parse(al.datos.get(CLAVE_ALMACEN)!).revision).toBe(5);
    expect(ejecutarEnAlmacen(al, c).ok).toBe(true);
    expect(ejecutarEnAlmacen(al, c).ok).toBe(true); // repetido: no vuelve a escribir
    const g = JSON.parse(al.datos.get(CLAVE_ALMACEN)!) as Estado;
    expect(g.revision).toBe(6);
    expect(g.comandos.filter((x) => x.id === 'reint-1')).toHaveLength(1);
    expect(al.escrituras).toBe(1);
  });
  const v1 = { schemaVersion: 1, alumnos: crearSemilla(AHORA).alumnos.map(({ id, nombre, edad, primariaCompleta, turno, anio, dictadas, asistidas }) => ({ id, nombre, edad, primariaCompleta, turno, anio, dictadas, asistidas })) };
  it('migra v1 a v2 conservando ids y cantidades', () => {
    const r = interpretarCopia(JSON.stringify(v1));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.estado.revision).toBe(1);
    expect(r.estado.eventos).toEqual([]);
    expect(r.estado.comandos).toEqual([]);
    expect(r.estado.alumnos.map((a) => [a.id, a.asistidas])).toEqual(v1.alumnos.map((a) => [a.id, a.asistidas]));
    expect(ocupados(r.estado, 'Mañana', 1)).toBe(12);
  });
  it('copias inválidas se rechazan sin tocar lo guardado', () => {
    const s = crearSemilla(AHORA);
    const al = memoria(JSON.stringify(s));
    const antes = al.datos.get(CLAVE_ALMACEN);
    const textos = [
      JSON.stringify(v1).slice(0, 200), // truncada
      JSON.stringify({ ...s, schemaVersion: 9 }), // desconocida
      JSON.stringify({ ...s, alumnos: [...s.alumnos, s.alumnos[0]] }), // ids repetidos
      JSON.stringify({ ...s, propuestas: [{ ...s.propuestas[0], alumnoId: 'alu-999' }] }), // referencia inexistente
    ];
    for (const t of textos) expect(restaurarCopia(al, 'operacion', t).ok).toBe(false);
    expect(al.datos.get(CLAVE_ALMACEN)).toBe(antes);
    expect(restaurarCopia(al, 'auditor', JSON.stringify(s)).ok).toBe(false);
  });
});

describe('perfiles y propuestas (sin pasar por la interfaz)', () => {
  const s = crearSemilla(AHORA);
  it('el Auditor no cambia nada; el Revisor no hace altas ni Operación decide', () => {
    for (const p of ['auditor', 'revisor'] as const) expect(ejecutar(s, cmd('alta_alumno', 'alumno', alta, s, p))).toMatchObject({ ok: false, codigo: 'PERMISO' });
    expect(ejecutar(s, cmd('aprobar_propuesta', 'prop-002', {}, s, 'operacion'))).toMatchObject({ ok: false, codigo: 'PERMISO' });
    expect(ejecutar(s, cmd('marcar_baja', 'alu-001', { fecha: '2026-06-15' }, s, 'auditor'))).toMatchObject({ ok: false, codigo: 'PERMISO' });
  });
  it('proponer no mueve recursos; aprobar crea un ajuste vinculado', () => {
    const p = ejecutar(s, cmd('proponer_correccion', 'alu-002', { cambios: { asistidas: 14 }, motivo: 'Error de carga' }, s));
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.estado.alumnos).toEqual(s.alumnos);
    const id = p.estado.propuestas.at(-1)!.id;
    const ap = ejecutar(p.estado, cmd('aprobar_propuesta', id, {}, p.estado, 'revisor'));
    expect(ap.ok).toBe(true);
    if (!ap.ok) return;
    expect(ap.evento.tipo).toBe('ajuste');
    expect(ap.evento.vinculadoA?.alumnoId).toBe('alu-002');
    expect(ap.evento.antes?.asistidas).toBe(13);
    expect(ap.estado.alumnos.find((a) => a.id === 'alu-002')!.asistidas).toBe(14);
    expect(ap.estado.eventos).toHaveLength(s.eventos.length + 2);
  });
  it('el creador no puede aprobar su propia propuesta', () => {
    const propia: Estado = { ...s, propuestas: s.propuestas.map((p) => (p.id === 'prop-002' ? { ...p, creador: 'revisor-demo' } : p)) };
    expect(ejecutar(propia, cmd('aprobar_propuesta', 'prop-002', {}, propia, 'revisor'))).toMatchObject({ ok: false, codigo: 'PERMISO' });
    expect(ejecutar(s, cmd('aprobar_propuesta', 'prop-002', {}, s, 'revisor')).ok).toBe(true);
  });
});

describe('CSV por curso', () => {
  it('agrega la columna curso y ordena por año y turno', () => {
    const s = crearSemilla(AHORA);
    const filas = aCSVPorCurso(s.alumnos).split('\r\n');
    expect(filas).toHaveLength(s.alumnos.length + 1);
    expect(filas[0].startsWith('curso,id,')).toBe(true);
    const cursos = filas.slice(1).map((f) => f.split(',')[0]);
    expect(cursos).toEqual([...cursos].sort((a, b) => a.localeCompare(b, 'es')).sort((a, b) => a.slice(0, 1).localeCompare(b.slice(0, 1))));
    expect(cursos[0]).toBe('1.º año - Mañana');
  });
});
