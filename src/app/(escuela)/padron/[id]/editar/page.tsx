import type { Metadata } from 'next';

import { FormAlumno } from '@/escuela/pantallas-padron';

export const metadata: Metadata = { title: 'Editar alumno' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FormAlumno id={id} />;
}
