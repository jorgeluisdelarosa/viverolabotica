import type { Metadata } from 'next';

import { Propuestas } from '@/escuela/pantallas-otras';

export const metadata: Metadata = { title: 'Propuestas' };

export default function Page() {
  return <Propuestas />;
}
