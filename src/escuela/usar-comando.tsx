'use client';

import { useEffect, useRef, useState } from 'react';

import type { ErrorCampo, Rechazo, Resultado, TipoComando } from './engine';
import { useEscuela } from './store';
import { Aviso, armarComando, btnSec, nuevoId } from './ui';

/** Un mensaje de éxito que sobrevive a la navegación entre pantallas. */
export const flash = { texto: '' };

/** Id de operación y revisión esperada de un borrador: se conservan para reintentar y cambian solo tras un éxito. */
export function useComando() {
  const { estado, perfil, ejecutar, recargar } = useEscuela();
  const rev = useRef(estado?.revision ?? 0);
  const id = useRef(nuevoId());
  const [fallo, setFallo] = useState<Rechazo | null>(null);
  const [esperando, setEsperando] = useState(false);
  useEffect(() => {
    if (esperando && estado) { rev.current = estado.revision; setEsperando(false); setFallo(null); }
  }, [estado, esperando]);
  return {
    fallo,
    enviar(tipo: TipoComando, entidad: string, datos: Record<string, unknown>): Resultado | null {
      if (!perfil) return null;
      const r = ejecutar(armarComando(tipo, entidad, datos, perfil, rev.current, id.current));
      if (r.ok) { id.current = nuevoId(); rev.current = r.estado.revision; setFallo(null); } else setFallo(r);
      return r;
    },
    actualizar() { setEsperando(true); recargar(); },
    limpiar() { setFallo(null); },
    errorDe: (campo: string) => fallo?.errores?.find((e: ErrorCampo) => e.campo === campo)?.mensaje,
  };
}

export function Fallo({ fallo, actualizar }: { fallo: Rechazo | null; actualizar: () => void }) {
  if (!fallo) return null;
  return (
    <Aviso tono="error" titulo={fallo.codigo === 'CUPO_LLENO' ? 'Turno completo' : fallo.codigo === 'CONFLICTO' ? 'Los datos cambiaron' : 'No se guardó nada'}>
      <p>{fallo.mensaje}</p>
      {fallo.errores?.length ? <ul className="mt-1 list-disc pl-5">{fallo.errores.map((e) => <li key={e.campo + e.mensaje}>{e.mensaje}</li>)}</ul> : null}
      {fallo.codigo === 'CONFLICTO' ? <button type="button" className={`${btnSec} mt-2`} onClick={actualizar}>Actualizar y revisar</button> : null}
      <p className="mt-1 text-xs">Lo que escribiste sigue en el formulario.</p>
    </Aviso>
  );
}
