'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import {
  ANIOS, ETIQUETA_CAMPO, TURNOS, condicion, filtrarPadron, hoyISO, lugaresLibres, mensajeCupoLleno, numeroDe, porcentaje, type Alumno, type Anio, type DatosAlumno, type Turno,
} from './engine';
import { CUPO_POR_TURNO } from './config';
import { useEscuela } from './store';
import { Fallo, flash, useComando } from './usar-comando';
import { Asistencia, Aviso, CondicionDe, Confirmar, Etiqueta, Sello, Titulo, anioTxt, btn, btnSec, campo, fmtDia, marco } from './ui';

const Cargando = () => <p className="py-10 text-center">Cargando…</p>;

// ---------------- Lista ----------------
export function Padron() {
  const { estado, perfil, filtro, setFiltro } = useEscuela();
  if (!estado) return <Cargando />;
  const lista = filtrarPadron(estado, filtro);
  const hayFiltro = filtro.q || filtro.turno || filtro.anio;
  return (
    <>
      <Titulo sub="Buscá por nombre y combiná con turno y año." accion={perfil === 'operacion' ? <Link href="/padron/nuevo" className={btn}>+ Anotar alumno</Link> : null}>Padrón de alumnos</Titulo>
      <div className={`${marco} mb-4 grid gap-3 sm:grid-cols-[2fr_1fr_1fr]`}>
        <label className="text-sm font-semibold">Nombre
          <input type="search" className={`${campo} mt-1 font-normal`} placeholder="Ej.: Gómez" value={filtro.q} onChange={(e) => setFiltro({ ...filtro, q: e.target.value })} />
        </label>
        <label className="text-sm font-semibold">Turno
          <select className={`${campo} mt-1 font-normal`} value={filtro.turno} onChange={(e) => setFiltro({ ...filtro, turno: e.target.value as Turno | '' })}>
            <option value="">Todos</option>{TURNOS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Año
          <select className={`${campo} mt-1 font-normal`} value={filtro.anio} onChange={(e) => setFiltro({ ...filtro, anio: e.target.value ? (Number(e.target.value) as Anio) : '' })}>
            <option value="">Todos</option>{ANIOS.map((a) => <option key={a} value={a}>{anioTxt(a)}</option>)}
          </select>
        </label>
      </div>
      <p className="mb-2 flex items-center justify-between text-sm" aria-live="polite">
        <span>{lista.length} {lista.length === 1 ? 'alumno' : 'alumnos'}</span>
        {hayFiltro ? <button type="button" className="min-h-11 underline" onClick={() => setFiltro({ q: '', turno: '', anio: '' })}>Limpiar filtros</button> : null}
      </p>
      {lista.length === 0 ? (
        <Aviso>No hay alumnos con esos filtros. Probá con otro nombre o limpiá los filtros.</Aviso>
      ) : (
        <div className="space-y-6">
          {ANIOS.flatMap((an) => TURNOS.map((t) => ({ an, t, items: lista.filter((a) => a.anio === an && a.turno === t) }))).filter((g) => g.items.length > 0).map((g) => {
            const activos = g.items.filter((a) => a.estado === 'activo').length;
            return (
              <section key={`${g.an}-${g.t}`} aria-labelledby={`g-${g.an}-${g.t}`}>
                <h2 id={`g-${g.an}-${g.t}`} className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 border-b-2 border-hoja pb-1 font-display text-lg font-bold">
                  <span>{anioTxt(g.an)} · {g.t}</span>
                  <span className="text-sm font-semibold text-tinta/75">{activos} de {CUPO_POR_TURNO} activos · {g.items.length} {g.items.length === 1 ? 'alumno' : 'alumnos'} en la lista</span>
                </h2>
                <ul className="space-y-2">
                  {g.items.map((a) => (
            <li key={a.id}>
              <Link href={`/padron/${a.id}`} className="flex items-center justify-between gap-3 rounded-lg border-2 border-tinta bg-white px-3 py-2 hover:bg-flor/20">
                <span className="min-w-0">
                  <span className="block truncate font-display font-bold">{a.nombre}</span>
                  <span className="block text-xs text-tinta/75">Alumno {numeroDe(a.id)} · {a.turno} · {anioTxt(a.anio)}</span>
                  {a.estado === 'baja' ? <span className="mt-1 inline-block"><Etiqueta>Baja {a.fechaBaja ? fmtDia(a.fechaBaja) : ''}</Etiqueta></span> : null}
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1"><CondicionDe dictadas={a.dictadas} asistidas={a.asistidas} /><Asistencia dictadas={a.dictadas} asistidas={a.asistidas} /></span>
              </Link>
            </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

// ---------------- Formulario (alta, edición, propuesta) ----------------
interface Borrador { nombre: string; edad: string; primaria: boolean; turno: string; anio: string; dictadas: string; asistidas: string; observaciones: string }
const aBorrador = (a?: Alumno): Borrador => ({
  nombre: a?.nombre ?? '', edad: a ? String(a.edad) : '', primaria: a?.primariaCompleta ?? false, turno: a?.turno ?? 'Mañana', anio: String(a?.anio ?? 1),
  dictadas: a ? String(a.dictadas) : '0', asistidas: a ? String(a.asistidas) : '0', observaciones: a?.observaciones ?? '',
});
const num = (t: string) => (t.trim() === '' ? null : Number(t));
const aDatos = (b: Borrador) => ({ nombre: b.nombre, edad: num(b.edad), primariaCompleta: b.primaria, turno: b.turno, anio: Number(b.anio), dictadas: num(b.dictadas), asistidas: num(b.asistidas), observaciones: b.observaciones });

function F({ n, label, children, errorDe }: { n: keyof DatosAlumno; label: string; children: React.ReactNode; errorDe: (c: string) => string | undefined }) {
  return (
    <div>
      <label htmlFor={`f-${n}`} className="text-sm font-semibold">{label}</label>
      {children}
      {errorDe(n) ? <p id={`e-${n}`} className="mt-1 text-sm font-semibold text-tierra">{errorDe(n)}</p> : null}
    </div>
  );
}
function Campos({ b, set, errorDe }: { b: Borrador; set: (p: Partial<Borrador>) => void; errorDe: (c: string) => string | undefined }) {
  const inv = (n: string) => ({ id: `f-${n}`, 'aria-invalid': errorDe(n) ? true : undefined, 'aria-describedby': errorDe(n) ? `e-${n}` : undefined });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><F errorDe={errorDe} n="nombre" label="Nombre y apellido"><input className={`${campo} mt-1`} {...inv('nombre')} value={b.nombre} onChange={(e) => set({ nombre: e.target.value })} autoComplete="off" /></F></div>
      <F errorDe={errorDe} n="edad" label="Edad (años cumplidos)"><input className={`${campo} mt-1`} {...inv('edad')} inputMode="numeric" value={b.edad} onChange={(e) => set({ edad: e.target.value })} /></F>
      <F errorDe={errorDe} n="primariaCompleta" label="Primaria"><label className="mt-1 flex min-h-11 items-center gap-2 text-base"><input type="checkbox" className="size-5 accent-hoja" {...inv('primariaCompleta')} checked={b.primaria} onChange={(e) => set({ primaria: e.target.checked })} />Tiene la primaria completa</label></F>
      <F errorDe={errorDe} n="turno" label="Turno"><select className={`${campo} mt-1`} {...inv('turno')} value={b.turno} onChange={(e) => set({ turno: e.target.value })}>{TURNOS.map((t) => <option key={t}>{t}</option>)}</select></F>
      <F errorDe={errorDe} n="anio" label="Año"><select className={`${campo} mt-1`} {...inv('anio')} value={b.anio} onChange={(e) => set({ anio: e.target.value })}>{ANIOS.map((a) => <option key={a} value={a}>{anioTxt(a)}</option>)}</select></F>
      <F errorDe={errorDe} n="dictadas" label="Clases dictadas"><input className={`${campo} mt-1`} {...inv('dictadas')} inputMode="numeric" value={b.dictadas} onChange={(e) => set({ dictadas: e.target.value })} /></F>
      <F errorDe={errorDe} n="asistidas" label="Clases asistidas"><input className={`${campo} mt-1`} {...inv('asistidas')} inputMode="numeric" value={b.asistidas} onChange={(e) => set({ asistidas: e.target.value })} /></F>
      <div className="sm:col-span-2"><F errorDe={errorDe} n="observaciones" label="Observaciones (opcional)"><textarea className={`${campo} mt-1`} {...inv('observaciones')} rows={3} value={b.observaciones} onChange={(e) => set({ observaciones: e.target.value })} /></F></div>
    </div>
  );
}

export function FormAlumno({ id }: { id?: string }) {
  const { estado, perfil } = useEscuela();
  const router = useRouter();
  const alumno = id ? estado?.alumnos.find((a) => a.id === id) : undefined;
  const [b, setB] = useState<Borrador | null>(null);
  const cmd = useComando();
  useEffect(() => { if (estado && !b) setB(aBorrador(alumno)); }, [estado, alumno, b]);
  if (!estado || !b) return <Cargando />;
  if (id && (!alumno || alumno.archivado)) return <Aviso tono="error">No encontramos a ese alumno.</Aviso>;
  if (perfil !== 'operacion') return <Aviso>Con el perfil {perfil === 'revisor' ? 'Revisor' : 'Auditor'} no se cargan ni editan alumnos.</Aviso>;
  const turno = b.turno as Turno;
  const anio = Number(b.anio) as Anio;
  const cambiaCombo = !alumno || turno !== alumno.turno || anio !== alumno.anio;
  const lleno = cambiaCombo && (!alumno || alumno.estado === 'activo') && lugaresLibres(estado, turno, anio, alumno?.id) <= 0;
  const otro: Turno = turno === 'Mañana' ? 'Tarde' : 'Mañana';
  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    const r = alumno ? cmd.enviar('editar_alumno', alumno.id, aDatos(b)) : cmd.enviar('alta_alumno', 'alumno', aDatos(b));
    if (r?.ok) { flash.texto = alumno ? 'Cambios guardados.' : `Listo: ${b.nombre.trim()} quedó anotado en ${turno}, ${anioTxt(anio)}.`; router.push(`/padron/${r.evento.alumnoId}`); }
  };
  return (
    <>
      <Titulo sub={alumno ? `Alumno ${numeroDe(alumno.id)}` : 'Se rechaza a menores de 18 y sin primaria completa.'}>{alumno ? 'Editar alumno' : 'Anotar alumno'}</Titulo>
      <form onSubmit={guardar} className={`${marco} space-y-4`} noValidate>
        <Campos b={b} set={(p) => setB({ ...b, ...p })} errorDe={cmd.errorDe} />
        {lleno ? (
          <Aviso tono="alerta" titulo="Turno completo">
            {mensajeCupoLleno(turno, anio)} {lugaresLibres(estado, otro, anio) > 0 ? `En ${otro} de ${anioTxt(anio)} quedan ${lugaresLibres(estado, otro, anio)} lugares: los contenidos son los mismos.` : ''}
          </Aviso>
        ) : null}
        <Fallo fallo={cmd.fallo} actualizar={cmd.actualizar} />
        <div className="flex flex-wrap gap-2">
          <button className={btn} type="submit">{alumno ? 'Guardar cambios' : 'Anotar alumno'}</button>
          <Link href={alumno ? `/padron/${alumno.id}` : '/padron'} className={btnSec}>Cancelar</Link>
        </div>
      </form>
    </>
  );
}

// ---------------- Ficha ----------------
export function Ficha({ id }: { id: string }) {
  const { estado, perfil } = useEscuela();
  const router = useRouter();
  const alumno = estado?.alumnos.find((a) => a.id === id);
  const [msg, setMsg] = useState('');
  const [dic, setDic] = useState<string | null>(null);
  const [asi, setAsi] = useState<string | null>(null);
  const [fecha, setFecha] = useState(hoyISO(new Date()));
  const [conf, setConf] = useState(false);
  const [proponer, setProponer] = useState<Borrador | null>(null);
  const [motivo, setMotivo] = useState('');
  const cAs = useComando();
  const cBaja = useComando();
  const cArch = useComando();
  const cProp = useComando();
  useEffect(() => { if (flash.texto) { setMsg(flash.texto); flash.texto = ''; } }, []);
  if (!estado) return <Cargando />;
  if (!alumno || alumno.archivado) return <Aviso tono="error">Este alumno no está en el padrón (puede estar archivado). <Link className="underline" href="/padron">Volver al padrón</Link></Aviso>;
  const op = perfil === 'operacion';
  const activo = alumno.estado === 'activo';
  const cond = condicion(alumno.dictadas, alumno.asistidas);
  const pct = porcentaje(alumno.dictadas, alumno.asistidas);
  const cociente = alumno.dictadas > 0 ? `${alumno.asistidas} ÷ ${alumno.dictadas} = ${String(Math.floor((alumno.asistidas * 10000) / alumno.dictadas) / 10000).replace('.', ',')}…` : null;
  const dictadasVal = dic ?? String(alumno.dictadas);
  const asistidasVal = asi ?? String(alumno.asistidas);
  const props = estado.propuestas.filter((p) => p.alumnoId === alumno.id);

  const guardarAsistencia = (e: React.FormEvent) => {
    e.preventDefault();
    const r = cAs.enviar('actualizar_asistencia', alumno.id, { dictadas: num(dictadasVal), asistidas: num(asistidasVal) });
    if (r?.ok) { setMsg('Asistencia guardada. La condición se recalculó.'); setDic(null); setAsi(null); }
  };
  const darBaja = () => {
    const r = cBaja.enviar('marcar_baja', alumno.id, { fecha });
    if (r?.ok) setMsg(`Baja guardada con fecha ${fmtDia(fecha)}. El lugar quedó libre.`);
  };
  const archivar = () => {
    setConf(false);
    const r = cArch.enviar('archivar_alumno', alumno.id, {});
    if (r?.ok) { flash.texto = ''; router.push('/padron'); }
  };
  const enviarProp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!proponer) return;
    const d = aDatos(proponer) as Record<string, unknown>;
    const cambios = Object.fromEntries(Object.entries(d).filter(([k, v]) => v !== (alumno as unknown as Record<string, unknown>)[k]));
    const r = cProp.enviar('proponer_correccion', alumno.id, { cambios, motivo, versionPartida: alumno.version });
    if (r?.ok) { setMsg('Propuesta enviada. No cambia nada hasta que el Revisor la apruebe.'); setProponer(null); setMotivo(''); }
  };

  return (
    <>
      <Link href="/padron" className="mb-2 inline-flex min-h-11 items-center text-sm underline">← Padrón</Link>
      <Titulo sub={`Alumno ${numeroDe(alumno.id)} · ${alumno.turno} · ${anioTxt(alumno.anio)} · versión ${alumno.version}`}>{alumno.nombre}</Titulo>
      {msg ? <div className="mb-4"><Aviso tono="ok">{msg}</Aviso></div> : null}
      {!activo ? <div className="mb-4"><Aviso tono="alerta" titulo="Baja">Dado de baja el {alumno.fechaBaja ? fmtDia(alumno.fechaBaja) : '—'}. No cuenta para el cupo ni para los contadores de condición; la ficha se conserva.</Aviso></div> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <section className={marco} aria-labelledby="h-asis">
          <h2 id="h-asis" className="font-display text-xl font-bold">Asistencia</h2>
          <p className="mt-2 font-display text-4xl font-bold">{alumno.asistidas} <span className="text-xl font-normal">de {alumno.dictadas}</span></p>
          <div className="mt-2 flex flex-wrap items-center gap-2"><Sello cond={cond} />{pct ? <span className="font-semibold">{pct}</span> : <span>Sin clases dictadas todavía</span>}</div>
          {cociente ? <p className="mt-2 text-sm text-tinta/75">Cociente exacto: {cociente}</p> : null}
          <p className="mt-2 text-xs text-tinta/70">Regular desde 75 %; En riesgo desde 60 % y menos de 75 %; Libre por debajo de 60 %. No se redondea para clasificar.</p>
          {op && activo ? (
            <form onSubmit={guardarAsistencia} className="mt-4 space-y-3 border-t-2 border-dashed border-tinta/40 pt-4">
              <h3 className="font-semibold">Cargar o actualizar asistencia</h3>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-semibold">Dictadas<input className={`${campo} mt-1`} inputMode="numeric" value={dictadasVal} onChange={(e) => setDic(e.target.value)} aria-invalid={cAs.errorDe('dictadas') ? true : undefined} /></label>
                <label className="text-sm font-semibold">Asistidas<input className={`${campo} mt-1`} inputMode="numeric" value={asistidasVal} onChange={(e) => setAsi(e.target.value)} aria-invalid={cAs.errorDe('asistidas') ? true : undefined} /></label>
              </div>
              <Fallo fallo={cAs.fallo} actualizar={cAs.actualizar} />
              <button className={btn} type="submit">Guardar asistencia</button>
            </form>
          ) : null}
        </section>
        <section className={marco} aria-labelledby="h-datos">
          <h2 id="h-datos" className="font-display text-xl font-bold">Datos</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="font-semibold">Edad</dt><dd>{alumno.edad} años</dd>
            <dt className="font-semibold">Primaria</dt><dd>{alumno.primariaCompleta ? 'Completa' : 'Incompleta'}</dd>
            <dt className="font-semibold">Turno</dt><dd>{alumno.turno}</dd>
            <dt className="font-semibold">Año</dt><dd>{anioTxt(alumno.anio)}</dd>
            <dt className="font-semibold">Estado</dt><dd>{activo ? 'Activo' : 'Baja'}</dd>
            <dt className="font-semibold">Notas</dt><dd>{alumno.observaciones || '—'}</dd>
          </dl>
          <p className="mt-3 flex flex-wrap gap-2 text-sm">
            <Link href={`/historial?alumno=${alumno.id}`} className="min-h-11 py-2 underline">Ver historial de movimientos</Link>
          </p>
          {op ? (
            <div className="mt-3 flex flex-wrap gap-2 border-t-2 border-dashed border-tinta/40 pt-4">
              <Link href={`/padron/${alumno.id}/editar`} className={btnSec}>Editar datos</Link>
              <button type="button" className={btnSec} onClick={() => setProponer(proponer ? null : aBorrador(alumno))}>Proponer corrección</button>
              <button type="button" className={btnSec} onClick={() => setConf(true)}>Archivar</button>
            </div>
          ) : null}
          {op && activo ? (
            <div className="mt-4 space-y-2 border-t-2 border-dashed border-tinta/40 pt-4">
              <h3 className="font-semibold">Marcar Baja</h3>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-sm font-semibold">Fecha de baja<input type="date" className={`${campo} mt-1`} value={fecha} max={hoyISO(new Date())} onChange={(e) => setFecha(e.target.value)} /></label>
                <button type="button" id="boton-baja" className={btnSec} onClick={darBaja}>Marcar Baja</button>
              </div>
              <Fallo fallo={cBaja.fallo} actualizar={cBaja.actualizar} />
            </div>
          ) : null}
          <Fallo fallo={cArch.fallo} actualizar={cArch.actualizar} />
        </section>
      </div>
      {proponer ? (
        <form onSubmit={enviarProp} className={`${marco} mt-4 space-y-4`} noValidate>
          <h2 className="font-display text-xl font-bold">Proponer corrección</h2>
          <p className="text-sm">Cambiá solo lo que haya que corregir. Nada se modifica hasta que el Revisor la apruebe; si se aprueba, queda un ajuste vinculado a este registro.</p>
          <Campos b={proponer} set={(p) => setProponer({ ...proponer, ...p })} errorDe={cProp.errorDe} />
          <label className="block text-sm font-semibold">Motivo de la corrección
            <textarea className={`${campo} mt-1`} rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-invalid={cProp.errorDe('motivo') ? true : undefined} />
          </label>
          <Fallo fallo={cProp.fallo} actualizar={cProp.actualizar} />
          <div className="flex gap-2"><button className={btn} type="submit">Enviar propuesta</button><button type="button" className={btnSec} onClick={() => setProponer(null)}>Cancelar</button></div>
        </form>
      ) : null}
      {props.length ? (
        <section className={`${marco} mt-4`}>
          <h2 className="font-display text-xl font-bold">Propuestas de esta ficha</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {props.map((p) => <li key={p.id}><Link className="underline" href="/propuestas">{p.id}</Link>: {p.estado} — {p.motivo}</li>)}
          </ul>
        </section>
      ) : null}
      {conf ? (
        <Confirmar titulo="¿Archivar este alumno?" ok="Sí, archivar" peligro onCancel={() => setConf(false)} onOk={archivar}
          texto={<>{alumno.nombre} sale de las listas y de los contadores{activo ? ` y libera un lugar en ${alumno.turno} ${anioTxt(alumno.anio)}` : ''}. El historial se conserva y no se borra nada.</>} />
      ) : null}
    </>
  );
}
