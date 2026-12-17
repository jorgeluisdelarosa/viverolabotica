'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { CLAVE_ALMACEN, CLAVE_SESION } from './config';
import {
  cargar, ejecutarEnAlmacen, iniciar, restaurarCopia, restaurarSemilla, type Almacen, type ComandoEntrada, type Estado, type Filtro, type Perfil, type Resultado,
} from './engine';

type Estatus = 'cargando' | 'listo' | 'invalido';
interface Ctx {
  estatus: Estatus;
  estado: Estado | null;
  errores: string[];
  perfil: Perfil | null;
  entrar: (p: Perfil) => void;
  salir: () => void;
  ejecutar: (c: ComandoEntrada) => Resultado;
  recargar: () => void;
  semilla: () => Resultado | { ok: true; estado: Estado };
  copia: (texto: string) => ReturnType<typeof restaurarCopia>;
  filtro: Filtro;
  setFiltro: (f: Filtro) => void;
}
const Contexto = createContext<Ctx | null>(null);
export const useEscuela = () => {
  const c = useContext(Contexto);
  if (!c) throw new Error('Falta el proveedor');
  return c;
};
const almacen = (): Almacen => window.localStorage;

export function Proveedor({ children }: { children: ReactNode }) {
  const [estatus, setEstatus] = useState<Estatus>('cargando');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [errores, setErrores] = useState<string[]>([]);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [filtro, setFiltro] = useState<Filtro>({ q: '', turno: '', anio: '' });
  const listo = useRef(false);

  const aplicar = useCallback((c: ReturnType<typeof cargar> | { estado: 'ok'; datos: Estado }) => {
    if (c.estado === 'ok') { setEstado(c.datos); setErrores([]); setEstatus('listo'); }
    else if (c.estado === 'invalido') { setEstado(null); setErrores(c.errores); setEstatus('invalido'); }
  }, []);
  const recargar = useCallback(() => {
    try { aplicar(cargar(almacen())); } catch { aplicar({ estado: 'invalido', errores: ['El navegador no permite guardar datos.'] }); }
  }, [aplicar]);

  useEffect(() => {
    const alCambiar = (e: StorageEvent) => { if (e.key === CLAVE_ALMACEN) recargar(); };
    window.addEventListener('storage', alCambiar);
    if (listo.current) return () => window.removeEventListener('storage', alCambiar);
    listo.current = true;
    const p = window.sessionStorage.getItem(CLAVE_SESION);
    if (p === 'operacion' || p === 'revisor' || p === 'auditor') setPerfil(p);
    try {
      const r = iniciar(almacen(), new Date());
      if ('ok' in r) { setErrores([r.mensaje]); setEstatus('invalido'); } else aplicar(r);
    } catch { setErrores(['El navegador no permite guardar datos.']); setEstatus('invalido'); }
    return () => window.removeEventListener('storage', alCambiar);
  }, [aplicar, recargar]);

  const valor = useMemo<Ctx>(() => ({
    estatus, estado, errores, perfil, filtro, setFiltro, recargar,
    entrar: (p) => { window.sessionStorage.setItem(CLAVE_SESION, p); setPerfil(p); },
    salir: () => { window.sessionStorage.removeItem(CLAVE_SESION); setPerfil(null); },
    ejecutar: (c) => { const r = ejecutarEnAlmacen(almacen(), c); if (r.ok) setEstado(r.estado); return r; },
    semilla: () => { const r = restaurarSemilla(almacen(), perfil ?? 'auditor', new Date()); if (r.ok) { setEstado(r.estado); setErrores([]); setEstatus('listo'); } return r; },
    copia: (t) => { const r = restaurarCopia(almacen(), perfil ?? 'auditor', t); if (r.ok) { setEstado(r.estado); setErrores([]); setEstatus('listo'); } return r; },
  }), [estatus, estado, errores, perfil, filtro, recargar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
