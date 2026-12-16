# Padrón de alumnos · Vivero La Botica (escuela de jardinería)

Herramienta interna para la coordinadora: alumnos, asistencia y cupos por turno. Todo se guarda **solo en el navegador** (localStorage), sin base de datos ni cuentas de usuario. Los datos son 100 % sintéticos.

## Cómo correrlo

1. `npm ci`
2. `npm run dev` y abrí <http://localhost:3100>.
3. Entrá con la clave y elegí un perfil de demo (Operación, Revisor o Auditor).

## Datos sintéticos

La semilla se arma en `src/escuela/engine.ts` (función `crearSemilla`): 18 alumnos, 6 comandos (5 aplicados y 1 rechazado), 5 eventos y 2 propuestas (una pendiente, una rechazada).
Se carga **solo en la primera visita**, cuando no existe la clave `vivero-la-botica:padron:v2`. Una lista vacía guardada no se vuelve a sembrar.
Para volver a empezar: Control y exportación → «Restaurar datos de ejemplo» (pide confirmación y solo toca esa clave).

## Cambiar la clave

Editá `CLAVE_DE_ENTRADA` en `src/escuela/config.ts` (hoy: `botica2027`). Es un acceso local de demostración: no verifica identidad ni da seguridad real. Ahí mismo están el cupo (12), la edad mínima (18) y la zona horaria.

## Reglas y código

- `src/escuela/engine.ts`: motor de reglas (cupo, condición exacta, comandos, idempotencia, revisión esperada, perfiles, migración v1→v2, conciliación). No depende de React.
- `src/escuela/store.tsx` y las pantallas: solo muestran y llaman al motor.

## Tests

`npx vitest run` (usa reloj fijo; cubre 50 de 67 = En riesgo, 3 de 4 = Regular, cupo, idempotencia, conflicto de revisión, fallo de guardado, migración, copias inválidas y permisos de perfiles).
