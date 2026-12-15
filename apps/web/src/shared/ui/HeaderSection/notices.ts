import { type Component, createSignal } from 'solid-js';

/**
 * Las barras de aviso (sin conexión, cambios sin guardar) son de `app/`, pero van dentro de cada encabezado
 * (`HeaderSection`), que es de `shared/`. `app/` registra aquí su componente y `shared/` lo dibuja, sin importarlo.
 */
const [slot, setSlot] = createSignal<Component | null>(null);
export const noticesSlot = slot;
/** `app/` pone aquí su barra de avisos (una vez, al cargar). */
export function registerNotices(component: Component) {
  setSlot(() => component);
}

// Cuántos `HeaderSection` hay en pantalla: sin ninguno, `app/` pone las barras fijas arriba por su cuenta.
const [sections, setSections] = createSignal(0);
export const hasHeaderSection = () => sections() > 0;
export const trackHeaderSection = {
  mount: () => setSections((count) => count + 1),
  unmount: () => setSections((count) => count - 1),
};
