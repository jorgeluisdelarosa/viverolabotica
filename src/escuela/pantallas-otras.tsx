'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { CLAVE_DE_ENTRADA, CUPO_POR_TURNO } from './config';
import {
  ANIOS, ETIQUETA_CAMPO, NOMBRE_CONDICION, NOMBRE_PERFIL, TURNOS, aCSV, aCSVPorCurso, cambiosDeCondicion, condicion, conciliar, estaActivo, exportarCopia, filtrarPadron,
  interpretarCopia, lugaresLibres, numeroDe, ocupados, resumenCondiciones, type DatosAlumno, type Perfil, type Propuesta,
} from './engine';
import { useEscuela } from './store';
import { Fallo, useComando } from './usar-comando';
import { Asistencia, Aviso, BarraCupo, Confirmar, Etiqueta, Sello, Titulo, anioTxt, btn, btnSec, campo, fmtFechaHora, marco } from './ui';

const Cargando = () => <p className="py-10 text-center">Cargando…</p>;

// ---------------- Entrada ----------------
const PERFILES: { id: Perfil; txt: string }[] = [
  { id: 'operacion', txt: 'Altas, asistencia, bajas, archivo; propone correcciones.' },
  { id: 'revisor', txt: 'Aprueba o rechaza las propuestas.' },
  { id: 'auditor', txt: 'Solo consulta historial y conciliación.' },
];
export function Entrada() {
  const { perfil, entrar, estatus } = useEscuela();
  const router = useRouter();
  const [clave, setClave] = useState('');
  const [p, setP] = useState<Perfil>('operacion');
  const [error, setError] = useState('');
  const destino = (x: Perfil) => (x === 'auditor' ? '/historial' : '/panel');
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (clave !== CLAVE_DE_ENTRADA) { setError('La clave no es correcta. Revisá que no tenga espacios de más.'); return; }
    entrar(p);
    router.push(destino(p));
  };
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="grid gap-6 md:grid-cols-[1.1fr_1fr] md:items-start">
        <section className="rounded-lg border-4 border-double border-tinta bg-hoja p-6 text-papel shadow-[6px_6px_0_0_#2A2A24]">
          <span className="inline-block -rotate-2 rounded border-2 border-tinta bg-flor px-3 py-1 text-xs font-bold uppercase tracking-widest text-tinta">Uso interno</span>
          <h1 className="mt-4 font-display text-4xl font-extrabold leading-tight sm:text-5xl">Vivero La Botica</h1>
          <p className="mt-1 font-display text-xl text-suave">Escuela de jardinería · Inscripción de alumnos</p>
          <p className="mt-4 text-base">Alumnos, asistencia y cupos por turno en un solo cuaderno. Mirá cuántos lugares quedan y quién está por quedar libre.</p>
          <ul className="mt-4 flex flex-wrap gap-2 text-xs font-bold uppercase">
            <li className="rounded border-2 border-papel/70 px-2 py-1">12 lugares por turno</li><li className="rounded border-2 border-papel/70 px-2 py-1">2 años</li><li className="rounded border-2 border-papel/70 px-2 py-1">Mañana y Tarde</li>
          </ul>
        </section>
        <form onSubmit={enviar} className={`${marco} space-y-4`}>
          <h2 className="font-display text-2xl font-bold">Entrá al cuaderno</h2>
          <label className="block text-sm font-semibold">Clave de entrada
            <input type="password" className={`${campo} mt-1`} value={clave} onChange={(e) => { setClave(e.target.value); setError(''); }} autoComplete="off" aria-invalid={error ? true : undefined} aria-describedby="aviso-clave" />
          </label>
          <div>
            <label htmlFor="perfil" className="text-sm font-semibold">Perfil de demostración</label>
            <select id="perfil" className={`${campo} mt-1`} value={p} onChange={(e) => setP(e.target.value as Perfil)}>
              {PERFILES.map((x) => <option key={x.id} value={x.id}>{NOMBRE_PERFIL[x.id]}</option>)}
            </select>
            <p className="mt-1 text-sm">{PERFILES.find((x) => x.id === p)?.txt}</p>
          </div>
          <div id="aviso-clave"><Aviso tono="alerta" titulo="Acceso local de demostración">Esta clave es un acceso local de demostración, no verifica identidad ni da seguridad real. Los perfiles son solo una convención de la demo.</Aviso></div>
          {error ? <Aviso tono="error">{error}</Aviso> : null}
          <button className={`${btn} w-full`} type="submit">Entrar</button>
          {perfil && estatus === 'listo' ? <p className="text-sm">Ya entraste como {NOMBRE_PERFIL[perfil]}. <Link className="underline" href={destino(perfil)}>Seguir</Link></p> : null}
        </form>
      </div>
    </main>
  );
}

// ---------------- Panel ----------------
export function Panel() {
  const { estado, perfil } = useEscuela();
  if (!estado) return <Cargando />;
  const combos = TURNOS.flatMap((t) => ANIOS.map((a) => ({ t, a, n: ocupados(estado, t, a) })));
  const completos = combos.filter((c) => c.n >= CUPO_POR_TURNO);
  const cond = resumenCondiciones(estado);
  const activos = estado.alumnos.filter(estaActivo).length;
  const seguimiento = estado.alumnos.filter(estaActivo).filter((a) => ['riesgo', 'libre'].includes(condicion(a.dictadas, a.asistidas)));
  const cambios = cambiosDeCondicion(estado);
  return (
    <>
      <Titulo sub="Lugares por turno y año, y a quién mirar de cerca." accion={perfil === 'operacion' ? <Link href="/padron/nuevo" className={btn}>+ Anotar alumno</Link> : null}>Panel</Titulo>
      {completos.map((c) => {
        const otro = TURNOS.find((t) => t !== c.t)!;
        const l = lugaresLibres(estado, otro, c.a);
        return <div key={`${c.t}${c.a}`} className="mb-3"><Aviso tono="alerta" titulo="Turno completo">{c.t} de {anioTxt(c.a)} está completo ({c.n} de {CUPO_POR_TURNO}). {l > 0 ? `En ${otro} de ${anioTxt(c.a)} quedan ${l} lugares con los mismos contenidos.` : `${otro} de ${anioTxt(c.a)} también está completo.`}</Aviso></div>;
      })}
      <section aria-labelledby="h-cupos" className="grid gap-4 sm:grid-cols-2">
        <h2 id="h-cupos" className="sr-only">Cupos</h2>
        {combos.map((c) => (
          <div key={`${c.t}${c.a}`} className={marco}>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-lg font-bold">{c.t} · {anioTxt(c.a)}</h3>
              {c.n >= CUPO_POR_TURNO ? <Etiqueta>Completo</Etiqueta> : null}
            </div>
            <p className="my-2 font-display text-3xl font-bold">{c.n} <span className="text-lg font-normal">de {CUPO_POR_TURNO}</span></p>
            <BarraCupo ocupados={c.n} rotulo={`${c.t} ${anioTxt(c.a)}`} />
            <p className="mt-2 text-xs text-tinta/75">{(['regular', 'riesgo', 'libre', 'sin_datos'] as const).map((k) => ({ k, n: estado.alumnos.filter((a) => estaActivo(a) && a.turno === c.t && a.anio === c.a && condicion(a.dictadas, a.asistidas) === k).length })).filter((x) => x.n > 0).map((x) => `${x.n} ${NOMBRE_CONDICION[x.k]}`).join(' · ') || 'Sin alumnos activos'}</p>
            <p className="mt-2 text-sm">{CUPO_POR_TURNO - c.n === 0 ? 'Sin lugares' : `${CUPO_POR_TURNO - c.n} ${CUPO_POR_TURNO - c.n === 1 ? 'lugar libre' : 'lugares libres'}`}</p>
          </div>
        ))}
      </section>
      <section className={`${marco} mt-4`} aria-labelledby="h-cond">
        <h2 id="h-cond" className="font-display text-xl font-bold">Condición de los {activos} alumnos activos</h2>
        {activos === 0 ? <p className="mt-2">Sin datos</p> : (
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(['regular', 'riesgo', 'libre', 'sin_datos'] as const).map((k) => (
              <li key={k} className="rounded-md border-2 border-tinta/60 p-2"><span className="block font-display text-2xl font-bold">{cond[k]}</span><Sello cond={k} /></li>
            ))}
          </ul>
        )}
      </section>
      <section className={`${marco} mt-4`} aria-labelledby="h-seg">
        <h2 id="h-seg" className="font-display text-xl font-bold">Para hablar con ellos</h2>
        <p className="text-sm text-tinta/75">Alumnos activos por debajo del 75 % de asistencia o que cambiaron de condición.</p>
        {seguimiento.length === 0 && cambios.length === 0 ? <p className="mt-3">No hay alumnos para seguimiento.</p> : (
          <ul className="mt-3 space-y-2">
            {seguimiento.map((a) => {
              const cam = cambios.find((c) => c.alumno.id === a.id);
              return (
                <li key={a.id}>
                  <Link href={`/padron/${a.id}`} className="flex items-center justify-between gap-3 rounded-md border-2 border-tinta/60 px-3 py-2 hover:bg-flor/20">
                    <span><span className="block font-bold">{a.nombre}</span><span className="block text-xs">Alumno {numeroDe(a.id)} · {a.turno} · {anioTxt(a.anio)}{cam ? ` · pasó de ${NOMBRE_CONDICION[cam.de]} a ${NOMBRE_CONDICION[cam.a]}` : ''}</span></span>
                    <span className="flex flex-col items-end gap-1"><Sello cond={condicion(a.dictadas, a.asistidas)} /><Asistencia dictadas={a.dictadas} asistidas={a.asistidas} /></span>
                  </Link>
                </li>
              );
            })}
            {cambios.filter((c) => !seguimiento.some((a) => a.id === c.alumno.id)).map((c) => (
              <li key={c.alumno.id}><Link href={`/padron/${c.alumno.id}`} className="block rounded-md border-2 border-tinta/60 px-3 py-2 underline">{c.alumno.nombre}: pasó de {NOMBRE_CONDICION[c.de]} a {NOMBRE_CONDICION[c.a]}</Link></li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

// ---------------- Historial ----------------
export function Historial() {
  const { estado } = useEscuela();
  const params = useSearchParams();
  const [alumno, setAlumno] = useState(params.get('alumno') ?? '');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [tope, setTope] = useState(30);
  if (!estado) return <Cargando />;
  const dia = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso));
  const filas = [...estado.eventos].reverse().filter((e) => (!alumno || e.alumnoId === alumno) && (!desde || dia(e.instante) >= desde) && (!hasta || dia(e.instante) <= hasta));
  const rechazados = estado.comandos.filter((c) => c.resultado === 'rechazado');
  return (
    <>
      <Titulo sub="Todo lo que se hizo, en orden. No se puede borrar nada.">Historial de movimientos</Titulo>
      <div className={`${marco} mb-4 grid gap-3 sm:grid-cols-3`}>
        <label className="text-sm font-semibold">Registro
          <select className={`${campo} mt-1 font-normal`} value={alumno} onChange={(e) => { setAlumno(e.target.value); setTope(30); }}>
            <option value="">Todos</option>{estado.alumnos.map((a) => <option key={a.id} value={a.id}>{a.nombre} (Alumno {numeroDe(a.id)})</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Desde<input type="date" className={`${campo} mt-1 font-normal`} value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
        <label className="text-sm font-semibold">Hasta<input type="date" className={`${campo} mt-1 font-normal`} value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
      </div>
      <p className="mb-2 text-sm" aria-live="polite">{filas.length} {filas.length === 1 ? 'movimiento' : 'movimientos'}</p>
      {filas.length === 0 ? <Aviso>No hay movimientos con ese filtro.</Aviso> : (
        <ul className="space-y-2">
          {filas.slice(0, tope).map((e) => {
            const a = estado.alumnos.find((x) => x.id === e.alumnoId);
            return (
              <li key={e.id} className="rounded-lg border-2 border-tinta bg-white p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-display font-bold">{e.tipo.replace('_', ' ')} · {a?.nombre ?? e.alumnoId}</p>
                  <span className="text-xs">{fmtFechaHora(e.instante)}</span>
                </div>
                <p className="mt-1">{e.efecto.texto}</p>
                {e.motivo ? <p className="mt-1">Motivo: {e.motivo}</p> : null}
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs sm:grid-cols-4">
                  <div><dt className="font-semibold">Evento</dt><dd>{e.id}</dd></div>
                  <div><dt className="font-semibold">Comando</dt><dd>{e.comandoId}</dd></div>
                  <div><dt className="font-semibold">Perfil</dt><dd>{NOMBRE_PERFIL[e.perfil]}</dd></div>
                  <div><dt className="font-semibold">Versión</dt><dd>{e.versionAnterior === null ? '—' : e.versionAnterior} → {e.versionNueva === null ? '—' : e.versionNueva}</dd></div>
                </dl>
                {e.vinculadoA ? <p className="mt-1 text-xs">Ajuste vinculado a la ficha {e.vinculadoA.alumnoId}{e.vinculadoA.eventoId ? ` (evento ${e.vinculadoA.eventoId})` : ''} y a la propuesta {e.vinculadoA.propuestaId}.</p> : null}
              </li>
            );
          })}
        </ul>
      )}
      {filas.length > tope ? <button type="button" className={`${btnSec} mt-3`} onClick={() => setTope(tope + 30)}>Mostrar más</button> : null}
      {rechazados.length ? (
        <details className={`${marco} mt-4`}>
          <summary className="min-h-11 cursor-pointer font-display font-bold">Comandos rechazados ({rechazados.length})</summary>
          <ul className="mt-2 space-y-2 text-sm">{rechazados.map((c) => <li key={c.id}><b>{c.id}</b> · {c.tipo.replace('_', ' ')} · {fmtFechaHora(c.instante)} · {NOMBRE_PERFIL[c.actor.perfil]}<br />{c.motivoRechazo}</li>)}</ul>
        </details>
      ) : null}
    </>
  );
}

// ---------------- Propuestas ----------------
const valor = (k: keyof DatosAlumno, v: unknown) => (k === 'primariaCompleta' ? (v ? 'Sí' : 'No') : k === 'anio' ? anioTxt(Number(v)) : String(v === '' ? '—' : v));
function TarjetaPropuesta({ p }: { p: Propuesta }) {
  const { estado, perfil } = useEscuela();
  const cmd = useComando();
  const [motivo, setMotivo] = useState('');
  const [rechazar, setRechazar] = useState(false);
  const [aprobar, setAprobar] = useState(false);
  const al = estado!.alumnos.find((a) => a.id === p.alumnoId);
  const vieja = al && al.version !== p.versionPartida;
  const pend = p.estado === 'pendiente';
  return (
    <li className="rounded-lg border-2 border-tinta bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-lg font-bold">{p.id} · <Link className="underline" href={`/padron/${p.alumnoId}`}>{al?.nombre ?? p.alumnoId}</Link></p>
        <Etiqueta>{p.estado}</Etiqueta>
      </div>
      <p className="mt-1 text-sm">Creada por <b>{p.creador}</b> el {fmtFechaHora(p.creadaEn)} · parte de la versión {p.versionPartida}{al ? ` (hoy: ${al.version})` : ''}</p>
      <p className="mt-1 text-sm">Motivo: {p.motivo}</p>
      <ul className="mt-2 text-sm">
        {(Object.keys(p.cambios) as (keyof DatosAlumno)[]).map((k) => <li key={k}>{ETIQUETA_CAMPO[k]}: {al ? valor(k, al[k]) : '—'} → <b>{valor(k, p.cambios[k])}</b></li>)}
      </ul>
      {!pend ? <p className="mt-2 text-sm">{p.estado === 'aprobada' ? 'Aprobada' : 'Rechazada'} por <b>{p.decisor}</b>{p.decididaEn ? ` el ${fmtFechaHora(p.decididaEn)}` : ''}{p.motivoDecision ? `: ${p.motivoDecision}` : ''}.</p> : null}
      {pend && vieja ? <div className="mt-2"><Aviso tono="alerta">La ficha cambió después de esta propuesta: no se puede aprobar, solo rechazar.</Aviso></div> : null}
      {pend && perfil === 'revisor' ? (
        <div className="mt-3 space-y-2">
          {rechazar ? (
            <label className="block text-sm font-semibold">Motivo del rechazo<textarea className={`${campo} mt-1`} rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
          ) : null}
          <Fallo fallo={cmd.fallo} actualizar={cmd.actualizar} />
          <div className="flex flex-wrap gap-2">
            <button className={btn} type="button" disabled={!!vieja} onClick={() => setAprobar(true)}>Aprobar</button>
            {rechazar ? <button className={btnSec} type="button" onClick={() => cmd.enviar('rechazar_propuesta', p.id, { motivo })}>Confirmar rechazo</button> : <button className={btnSec} type="button" onClick={() => setRechazar(true)}>Rechazar</button>}
          </div>
        </div>
      ) : pend ? <p className="mt-2 text-sm">Esperando la decisión del Revisor. No cambia nada hasta que la apruebe.</p> : null}
      {aprobar ? <Confirmar titulo="¿Aprobar la corrección?" texto="Se aplica el cambio a la ficha y queda un ajuste vinculado en el historial." ok="Sí, aprobar" onCancel={() => setAprobar(false)} onOk={() => { setAprobar(false); cmd.enviar('aprobar_propuesta', p.id, {}); }} /> : null}
    </li>
  );
}
export function Propuestas() {
  const { estado } = useEscuela();
  if (!estado) return <Cargando />;
  const lista = [...estado.propuestas].reverse();
  const pend = lista.filter((p) => p.estado === 'pendiente');
  const resto = lista.filter((p) => p.estado !== 'pendiente');
  return (
    <>
      <Titulo sub="Una propuesta no mueve nada hasta que la aprueba el Revisor, y quien la crea no puede aprobarla.">Bandeja de propuestas</Titulo>
      <h2 className="mb-2 font-display text-xl font-bold">Pendientes ({pend.length})</h2>
      {pend.length ? <ul className="space-y-3">{pend.map((p) => <TarjetaPropuesta key={p.id} p={p} />)}</ul> : <Aviso>No hay propuestas pendientes.</Aviso>}
      <h2 className="mb-2 mt-6 font-display text-xl font-bold">Decididas ({resto.length})</h2>
      {resto.length ? <ul className="space-y-3">{resto.map((p) => <TarjetaPropuesta key={p.id} p={p} />)}</ul> : <Aviso>Todavía no hay propuestas decididas.</Aviso>}
    </>
  );
}

// ---------------- Control y exportación ----------------
function descargar(nombre: string, texto: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = document.createElement('a');
  a.href = url; a.download = nombre; a.click();
  URL.revokeObjectURL(url);
}
export function Control() {
  const { estado, perfil, filtro, semilla, copia } = useEscuela();
  const [texto, setTexto] = useState('');
  const [prev, setPrev] = useState<ReturnType<typeof interpretarCopia> | null>(null);
  const [conf, setConf] = useState<'copia' | 'semilla' | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => { setPrev(texto ? interpretarCopia(texto) : null); }, [texto]);
  if (!estado) return <Cargando />;
  const filas = conciliar(estado);
  const dif = filas.filter((f) => !f.ok);
  const lista = filtrarPadron(estado, filtro);
  const op = perfil === 'operacion';
  const leer = async (f: File | undefined) => { if (f) setTexto(await f.text()); };
  return (
    <>
      <Titulo sub="Conciliación de contadores contra los registros, y copias de seguridad.">Control y exportación</Titulo>
      {msg ? <div className="mb-4"><Aviso tono={msg.ok ? 'ok' : 'error'}>{msg.t}</Aviso></div> : null}
      <section className={marco} aria-labelledby="h-conc">
        <h2 id="h-conc" className="font-display text-xl font-bold">Conciliación</h2>
        <p className="mt-1">{dif.length === 0 ? <Etiqueta>Todo concilia</Etiqueta> : <Aviso tono="error">Hay {dif.length} {dif.length === 1 ? 'diferencia' : 'diferencias'}: se muestran abajo, no se ocultan.</Aviso>}</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b-2 border-tinta"><th className="py-1 pr-2">Control</th><th className="px-2">Esperado</th><th className="px-2">Obtenido</th></tr></thead>
            <tbody>
              {filas.map((f, i) => (
                <tr key={i} className={`border-b border-tinta/20 ${f.ok ? '' : 'bg-tierra/10 font-semibold'}`}>
                  <td className="py-1 pr-2"><span className="font-bold">{f.ok ? '✓ Coincide: ' : '✗ Diferencia: '}</span>{f.control}</td><td className="px-2">{f.esperado}</td><td className="px-2">{f.obtenido}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className={`${marco} mt-4 space-y-3`} aria-labelledby="h-exp">
        <h2 id="h-exp" className="font-display text-xl font-bold">Exportar</h2>
        <p className="text-sm">Filtro vigente del padrón: {filtro.q ? `nombre “${filtro.q}”` : 'sin búsqueda'} · {filtro.turno || 'todos los turnos'} · {filtro.anio ? anioTxt(filtro.anio) : 'todos los años'} → {lista.length} {lista.length === 1 ? 'alumno' : 'alumnos'}.</p>
        <div className="flex flex-wrap gap-2">
          <button className={btnSec} type="button" onClick={() => descargar('padron.csv', `﻿${aCSV(lista)}`, 'text/csv;charset=utf-8')}>Descargar CSV del filtro</button>
          <button className={btnSec} type="button" onClick={() => descargar('padron-por-curso.csv', `﻿${aCSVPorCurso(estado.alumnos)}`, 'text/csv;charset=utf-8')}>Descargar padrón por curso (CSV)</button>
          <button className={btnSec} type="button" onClick={() => descargar('copia-padron.json', exportarCopia(estado, new Date()), 'application/json')}>Descargar copia JSON</button>
        </div>
      </section>
      <section className={`${marco} mt-4 space-y-3`} aria-labelledby="h-rest">
        <h2 id="h-rest" className="font-display text-xl font-bold">Restaurar</h2>
        {!op ? <Aviso>Solo el perfil Operación puede restaurar copias o datos de ejemplo.</Aviso> : (
          <>
            <label className="block text-sm font-semibold">Copia JSON (se valida antes de usarla)
              <input type="file" accept="application/json,.json" className={`${campo} mt-1`} onChange={(e) => leer(e.target.files?.[0])} />
            </label>
            {prev ? (prev.ok
              ? <Aviso tono="ok">Copia válida: {prev.estado.alumnos.length} alumnos, {prev.estado.eventos.length} eventos{prev.migrado ? ' (formato anterior, se migra)' : ''}.</Aviso>
              : <Aviso tono="error" titulo="Copia rechazada">{prev.errores.join(' ')}</Aviso>) : null}
            <div className="flex flex-wrap gap-2">
              <button className={btn} type="button" disabled={!prev?.ok} onClick={() => setConf('copia')}>Restaurar esta copia</button>
              <button className={btnSec} type="button" onClick={() => setConf('semilla')}>Restaurar datos de ejemplo</button>
            </div>
          </>
        )}
      </section>
      {conf ? (
        <Confirmar titulo={conf === 'copia' ? '¿Restaurar la copia?' : '¿Restaurar los datos de ejemplo?'} ok="Sí, restaurar" peligro onCancel={() => setConf(null)}
          texto="Reemplaza todo lo guardado de esta app (alumnos, historial y propuestas). No toca nada más del navegador."
          onOk={() => {
            const r = conf === 'copia' ? copia(texto) : semilla();
            setConf(null);
            setMsg(r.ok ? { ok: true, t: 'Datos restaurados.' } : { ok: false, t: r.mensaje });
            if (r.ok) setTexto('');
          }} />
      ) : null}
    </>
  );
}
