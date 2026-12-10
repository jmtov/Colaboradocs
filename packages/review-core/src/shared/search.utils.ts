/** El texto sin acentos y en minúsculas: para comparar sin distinguirlos. */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es');
}

/** ¿El texto lleva todas las palabras de la búsqueda, sin distinguir mayúsculas ni acentos? Una búsqueda vacía lo acepta todo. */
export function matchesSearch(text: string, query: string): boolean {
  const folded = foldText(text);
  return foldText(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => folded.includes(word));
}
