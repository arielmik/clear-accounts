import { Platform, useWindowDimensions } from 'react-native';

/** Ancho máximo de la columna de contenido: más ancho, las filas se leen mal. */
export const CONTENT_MAX = 640;
/** Ancho de los formularios que se abren como diálogo en pantallas grandes. */
export const DIALOG_MAX = 560;

/**
 * Cómo se acomoda la app según el ancho de la ventana.
 * Los cambios de estructura (diálogos, barra lateral, dos paneles) son solo para web:
 * en el celular la app queda exactamente igual.
 */
export function useLayout() {
  const { width } = useWindowDimensions();
  const web = Platform.OS === 'web';
  return {
    width,
    /** Formularios como diálogo centrado (tablet o notebook). */
    dialogs: web && width >= 768,
    /** Barra lateral y vistas de dos paneles (notebook o más). */
    wide: web && width >= 1024,
  };
}
