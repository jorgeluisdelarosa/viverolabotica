'use client';

import { useEffect, useRef, type ReactNode } from 'react';

import { ZONA_HORARIA, CUPO_POR_TURNO } from './config';
import { ACTORES, condicion, NOMBRE_CONDICION, porcentaje, type Condicion, type ComandoEntrada, type Perfil, type TipoComando } from './engine';

export const btn = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-md border-2 border-tinta bg-hoja px-4 py-2 text-sm font-semibold text-white shadow-[3px_3px_0_0_#2A2A24] transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none';
export const btnSec = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-md border-2 border-tinta bg-papel px-4 py-2 text-sm font-semibold text-tinta shadow-[3px_3px_0_0_#2A2A24] transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none';
export const btnPeligro = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-md border-2 border-tinta bg-tierra px-4 py-2 text-sm font-semibold text-white shadow-[3px_3px_0_0_#2A2A24] transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50';
export const campo = 'min-h-11 w-full rounded-md border-2 border-tinta/70 bg-white px-3 py-2 text-base text-tinta placeholder:text-tinta/50';
export const marco = 'rounded-lg border-2 border-tinta bg-white p-4 shadow-[4px_4px_0_0_#2A2A24] sm:p-5';

export function Titulo({ children, sub, accion }: { children: ReactNode; sub?: ReactNode; accion?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-3xl font-bold leading-tight text-hoja">{children}</h1>
        {sub ? <p className="mt-1 text-sm text-tinta/75">{sub}</p> : null}
      </div>
      {accion}
    </div>
  );
}

const ESTILO_COND: Record<Condicion, string> = {
  regular: 'border-hoja bg-suave/50 text-hoja',
  riesgo: 'border-tierra bg-tierra/15 text-tierra',
  libre: 'border-tierra bg-tierra text-white',
  sin_datos: 'border-dashed border-tinta/60 bg-papel text-tinta/80',
};
export function Sello({ cond }: { cond: Condicion }) {
  return <span className={`inline-block whitespace-nowrap rounded border-2 px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${ESTILO_COND[cond]}`}>{NOMBRE_CONDICION[cond]}</span>;
}
export function CondicionDe({ dictadas, asistidas }: { dictadas: number; asistidas: number }) {
  return <Sello cond={condicion(dictadas, asistidas)} />;
}
export function Asistencia({ dictadas, asistidas }: { dictadas: number; asistidas: number }) {
  const p = porcentaje(dictadas, asistidas);
  return <span className="text-sm text-tinta/80">{p ? `${asistidas} de ${dictadas} · ${p}` : 'Sin datos'}</span>;
}
export function Etiqueta({ children }: { children: ReactNode }) {
  return <span className="inline-block rounded border-2 border-tinta bg-flor px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-tinta">{children}</span>;
}

export function BarraCupo({ ocupados, rotulo }: { ocupados: number; rotulo: string }) {
  const lleno = ocupados >= CUPO_POR_TURNO;
  return (
    <div role="img" aria-label={`${rotulo}: ${ocupados} de ${CUPO_POR_TURNO} lugares ocupados`}>
      <div className="flex h-6 gap-0.5 rounded border-2 border-tinta bg-tinta p-0.5">
        {Array.from({ length: CUPO_POR_TURNO }, (_, i) => (
          <div key={i} className={`flex-1 rounded-[2px] ${i < ocupados ? (lleno ? 'bg-hoja' : 'bg-flor') : 'bg-papel'}`} />
        ))}
      </div>
    </div>
  );
}

export function Aviso({ tono = 'info', children, titulo }: { tono?: 'info' | 'error' | 'ok' | 'alerta'; children: ReactNode; titulo?: string }) {
  const c = { info: 'border-tinta/60 bg-papel', error: 'border-tierra bg-tierra/10', ok: 'border-hoja bg-suave/40', alerta: 'border-flor bg-flor/25' }[tono];
  return (
    <div role={tono === 'error' ? 'alert' : 'status'} className={`rounded-md border-2 ${c} px-3 py-2 text-sm`}>
      {titulo ? <p className="font-display font-bold">{titulo}</p> : null}
      <div>{children}</div>
    </div>
  );
}

export function Confirmar({ titulo, texto, ok, onOk, onCancel, peligro }: { titulo: string; texto: ReactNode; ok: string; onOk: () => void; onCancel: () => void; peligro?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-tinta/60 p-4 sm:items-center">
      <div role="dialog" aria-modal="true" aria-labelledby="confirmar-t" className={`${marco} w-full max-w-md`}>
        <h2 id="confirmar-t" className="font-display text-xl font-bold">{titulo}</h2>
        <div className="mt-2 text-sm">{texto}</div>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" className={btnSec} onClick={onCancel} ref={ref}>Cancelar</button>
          <button type="button" className={peligro ? btnPeligro : btn} onClick={onOk}>{ok}</button>
        </div>
      </div>
    </div>
  );
}

export const fmtFechaHora = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { timeZone: ZONA_HORARIA, dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
export const fmtDia = (iso: string) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', dateStyle: 'medium' }).format(new Date(`${iso}T00:00:00Z`));
export const anioTxt = (a: number) => `${a}.º año`;

let contador = 0;
export const nuevoId = () => `op-${Date.now().toString(36)}-${(contador++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
export function armarComando(tipo: TipoComando, entidad: string, datos: Record<string, unknown>, perfil: Perfil, revisionEsperada: number, id: string): ComandoEntrada {
  return { id, tipo, entidad, datos, actor: ACTORES[perfil], revisionEsperada, instante: new Date().toISOString() };
}
