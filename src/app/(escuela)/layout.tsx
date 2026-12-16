import type { ReactNode } from 'react';

import { Cascara } from '@/escuela/cascara';

export default function Layout({ children }: { children: ReactNode }) {
  return <Cascara>{children}</Cascara>;
}
