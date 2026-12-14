/**
 * Modelo de Claude para leer planillas y multas: el mejor equilibrio entre
 * velocidad, precio y aciertos.
 *
 * Comparación con 11 planillas reales escritas a mano (diciembre de 2026):
 * - Sonnet 5.5 (esfuerzo medio): 85 de 87 datos bien (los 2 errores quedaron
 *   marcados como dudosos), ~5 s y ~USD 0,02 por lectura.
 * - Opus 5.5 (esfuerzo medio): 87 de 87, ~8 s y ~USD 0,046.
 * - Haiku 5.5 (esfuerzo alto): 81 de 87, ~14 s y ~USD 0,002.
 */
export const MODELO_LECTURA = "claude-sonnet-5-5";
