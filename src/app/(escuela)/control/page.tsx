import type { Metadata } from 'next';

import { Control } from '@/escuela/pantallas-otras';

export const metadata: Metadata = { title: 'Control y exportación' };

export default function Page() {
  return <Control />;
}
