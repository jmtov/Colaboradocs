import { createSignal, onCleanup, onMount } from 'solid-js';

/** Si la página ya bajó más de `threshold` píxeles. */
export function useScrolledPast(threshold: number) {
  const [past, setPast] = createSignal(false);
  const read = () => setPast(window.scrollY > threshold);

  onMount(() => {
    read();
    window.addEventListener('scroll', read, { passive: true });
    onCleanup(() => window.removeEventListener('scroll', read));
  });

  return past;
}
