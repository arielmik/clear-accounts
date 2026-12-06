import { Platform, useWindowDimensions } from 'react-native';

/** Ancho máximo de la columna de contenido: más ancho, las filas se leen mal. */
export const CONTENT_MAX = 640;
/** Ancho máximo de las pantallas a dos columnas (Inicio en notebook). */
export const WIDE_MAX = 1080;
/** Ancho del panel de la lista en las vistas lista + detalle. */
export const LIST_PANE = 400;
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
    /** Barra lateral en lugar de la barra de abajo (notebook o más). */
    wide: web && width >= 1024,
    /** Dos columnas: lista + detalle, y el Inicio repartido (hay lugar para ambos). */
    split: web && width >= 1200,
  };
}
