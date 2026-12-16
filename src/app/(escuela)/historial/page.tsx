import type { Metadata } from 'next';

import { Historial } from '@/escuela/pantallas-otras';

export const metadata: Metadata = { title: 'Historial' };

export default function Page() {
  return <Historial />;
}
