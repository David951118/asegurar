/**
 * Interruptores temporales de módulos.
 *
 * RNDC_EXPEDICION_HABILITADA
 *   Controla el acceso al módulo de Expedición de Remesas y Manifiestos
 *   (/rndc/expedicion) y a su pestaña de Configuración de credencial.
 *
 *   Habilitado desde 2026-12-16 para ADMIN y CLIENTE_ADMIN. Cada empresa
 *   necesita su propio usuario RNDC de rol Empresa de Transporte; el backend
 *   además exige que el vehículo tenga GPS activo en Cellvi.
 *
 *   Para ocultarlo: poner `false`, `npm run build` y desplegar.
 */
export const RNDC_EXPEDICION_HABILITADA = true;
