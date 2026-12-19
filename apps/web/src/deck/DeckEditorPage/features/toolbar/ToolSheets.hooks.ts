import { useOverlay } from '@enrique/ui';
import SlideListSheet from './components/SlideListSheet/SlideListSheet';
import SlidePanelSheet from './components/SlidePanelSheet/SlidePanelSheet';

/** Qué hojas del editor están abiertas (una sola de cada una, la abra quien la abra). */
const opened = { slides: false, fields: false };

/**
 * Abre la lista de slides o los campos en su hoja. Si ya está abierta no abre otra: en pantalla ancha
 * la hoja no tiene velo y la vista previa de atrás sigue pulsable.
 */
export function useToolSheets() {
  const overlay = useOverlay();
  const show = (key: keyof typeof opened, sheet: typeof SlideListSheet) => {
    if (opened[key]) return;
    opened[key] = true;
    void overlay.sheet(sheet, {}).finally(() => {
      opened[key] = false;
    });
  };
  return {
    openSlides: () => show('slides', SlideListSheet),
    openFields: () => show('fields', SlidePanelSheet),
  };
}
