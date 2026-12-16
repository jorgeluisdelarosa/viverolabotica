'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { NOMBRE_PERFIL, type Perfil } from './engine';
import { useEscuela } from './store';
import { Aviso, btn, Confirmar, marco } from './ui';
import { useState } from 'react';

const ENLACES: { href: string; texto: string; perfiles: Perfil[] }[] = [
  { href: '/panel', texto: 'Panel', perfiles: ['operacion', 'revisor'] },
  { href: '/padron', texto: 'Padrón', perfiles: ['operacion', 'revisor'] },
  { href: '/propuestas', texto: 'Propuestas', perfiles: ['operacion', 'revisor'] },
  { href: '/historial', texto: 'Historial', perfiles: ['operacion', 'revisor', 'auditor'] },
  { href: '/control', texto: 'Control', perfiles: ['operacion', 'revisor', 'auditor'] },
];

export function Cascara({ children }: { children: ReactNode }) {
  const { estatus, perfil, salir, errores, semilla } = useEscuela();
  const ruta = usePathname();
  const router = useRouter();
  const [confirma, setConfirma] = useState(false);
  const permitido = perfil ? ENLACES.filter((e) => e.perfiles.includes(perfil)) : [];
  const actual = ENLACES.find((e) => ruta === e.href || ruta.startsWith(`${e.href}/`));

  useEffect(() => {
    if (estatus === 'cargando') return;
    if (!perfil) router.replace('/');
    else if (actual && !actual.perfiles.includes(perfil)) router.replace(permitido[0]?.href ?? '/');
  }, [estatus, perfil, actual, permitido, router]);

  if (estatus === 'cargando' || !perfil) return <p className="p-8 text-center font-display text-lg">Abriendo el cuaderno…</p>;

  return (
    <div className="min-h-dvh pb-20 md:pb-8">
      <header className="border-b-4 border-double border-tinta bg-hoja text-papel">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="font-display text-lg font-bold leading-none">Vivero La Botica</p>
            <p className="text-xs uppercase tracking-widest text-suave">Escuela de jardinería</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded border-2 border-papel/70 px-2 py-1 text-xs font-bold uppercase">Perfil: {NOMBRE_PERFIL[perfil]}</span>
            <button type="button" onClick={() => { salir(); router.replace('/'); }} className="min-h-11 rounded px-2 text-sm underline">Salir</button>
          </div>
        </div>
        <nav aria-label="Secciones" className="mx-auto hidden max-w-5xl gap-1 px-4 md:flex">
          {permitido.map((e) => (
            <Link key={e.href} href={e.href} aria-current={actual?.href === e.href ? 'page' : undefined}
              className={`rounded-t-md border-2 border-b-0 px-4 py-2 text-sm font-semibold ${actual?.href === e.href ? 'border-tinta bg-papel text-hoja' : 'border-transparent hover:bg-papel/15'}`}>
              {e.texto}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        {estatus === 'invalido' ? (
          <div className={`${marco} space-y-3`}>
            <h1 className="font-display text-2xl font-bold text-tierra">Los datos guardados no se pueden usar</h1>
            <Aviso tono="error">
              <ul className="list-disc pl-5">{errores.map((e) => <li key={e}>{e}</li>)}</ul>
            </Aviso>
            <p className="text-sm">No se restauró nada por tu cuenta ni se borró nada. Podés volver a los datos de ejemplo (pisa lo guardado de esta app).</p>
            {perfil === 'operacion' ? (
              <button className={btn} type="button" onClick={() => setConfirma(true)}>Restaurar datos de ejemplo</button>
            ) : (
              <p className="text-sm font-semibold">Entrá con el perfil Operación para restaurar.</p>
            )}
          </div>
        ) : (
          children
        )}
      </main>
      <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-40 flex border-t-2 border-tinta bg-papel md:hidden">
        {permitido.map((e) => (
          <Link key={e.href} href={e.href} aria-current={actual?.href === e.href ? 'page' : undefined}
            className={`flex min-h-14 flex-1 items-center justify-center px-1 text-center text-[13px] font-semibold ${actual?.href === e.href ? 'bg-hoja text-papel' : 'text-tinta'}`}>
            {e.texto}
          </Link>
        ))}
      </nav>
      {confirma ? (
        <Confirmar titulo="¿Restaurar los datos de ejemplo?" texto="Se reemplaza todo lo guardado de esta app (alumnos, historial y propuestas) por los datos de ejemplo." ok="Sí, restaurar" peligro
          onCancel={() => setConfirma(false)} onOk={() => { semilla(); setConfirma(false); }} />
      ) : null}
    </div>
  );
}
