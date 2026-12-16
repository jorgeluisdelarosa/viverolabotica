import type { Metadata } from 'next';

import { Panel } from '@/escuela/pantallas-otras';

export const metadata: Metadata = { title: 'Panel' };

export default function Page() {
  return <Panel />;
}
