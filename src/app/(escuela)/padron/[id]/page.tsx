import type { Metadata } from 'next';

import { Ficha } from '@/escuela/pantallas-padron';

export const metadata: Metadata = { title: 'Ficha de alumno' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Ficha id={id} />;
}
