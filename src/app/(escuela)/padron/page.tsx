import type { Metadata } from 'next';

import { Padron } from '@/escuela/pantallas-padron';

export const metadata: Metadata = { title: 'Padrón' };

export default function Page() {
  return <Padron />;
}
