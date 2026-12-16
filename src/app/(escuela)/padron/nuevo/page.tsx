import type { Metadata } from 'next';

import { FormAlumno } from '@/escuela/pantallas-padron';

export const metadata: Metadata = { title: 'Anotar alumno' };

export default function Page() {
  return <FormAlumno />;
}
