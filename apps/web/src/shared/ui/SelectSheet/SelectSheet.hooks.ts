import type { ActionMenuItem } from '@colaboradocs/review-ui';
import EditIcon from 'lucide-solid/icons/pencil-line';
import DeleteIcon from 'lucide-solid/icons/trash';
import { createMemo, createSignal } from 'solid-js';
import type {
  SelectItem,
  SelectMode,
  SelectSheetProps,
} from './SelectSheet.types';
import { buildSections, SELECT_SEARCH_THRESHOLD } from './SelectSheet.utils';

/** Estado de la hoja de selección: la lista (que puede crecer con «agregar»), la búsqueda, lo elegido y cómo termina. */
export function useSelectSheet(props: SelectSheetProps) {
  const [added, setAdded] = createSignal<SelectItem[]>([]);
  const [query, setQuery] = createSignal('');
  const [selected, setSelected] = createSignal(props.selected);
  const [creating, setCreating] = createSignal(false);
  // Lo que se editó o borró desde la lista: se aplica sobre `props.items`, que no cambia mientras la hoja está abierta.
  const [edited, setEdited] = createSignal<Record<string, SelectItem>>({});
  const [removed, setRemoved] = createSignal<string[]>([]);

  const items = createMemo(() =>
    [...props.items, ...added()]
      .filter((item) => !removed().includes(item.id))
      .map((item) => edited()[item.id] ?? item),
  );
  const mode = (): SelectMode =>
    props.mode ?? (props.selection === 'single' ? 'tap' : 'confirm');
  const sections = createMemo(() =>
    buildSections(items(), props.groups ?? [], query()),
  );
  const full = () =>
    props.selection === 'multiple' &&
    props.max !== undefined &&
    selected().length >= props.max;

  /** Con `tap` en única, elegir cierra; con `tap` en múltiple, avisa en cada toque. */
  function commit(ids: string[]) {
    setSelected(ids);
    if (props.selection === 'single' && mode() === 'tap') props.close(ids);
    else if (props.selection === 'multiple' && mode() === 'tap') {
      props.onChange?.(ids);
    }
  }

  function choose(id: string | null) {
    commit(id === null ? [] : [id]);
  }

  function toggle(id: string) {
    commit(
      selected().includes(id)
        ? selected().filter((item) => item !== id)
        : [...selected(), id],
    );
  }

  async function create() {
    const run = props.create?.run;
    if (!run || creating()) return;
    setCreating(true);
    const item = await run();
    setCreating(false);
    if (!item) return;
    setAdded((list) => [...list, item]);
    // Lo recién creado queda elegido (si cabe).
    if (props.selection === 'single') choose(item.id);
    else if (!full()) toggle(item.id);
  }

  async function edit(id: string) {
    const run = props.manage?.edit;
    if (!run) return;
    const item = await run(id);
    if (item) setEdited((all) => ({ ...all, [id]: item }));
  }

  async function remove(id: string) {
    const run = props.manage?.remove;
    if (!run) return;
    if (!(await run(id))) return;
    setRemoved((all) => [...all, id]);
    setSelected((ids) => ids.filter((item) => item !== id));
  }

  /** El menú de opciones de una fila (sin acciones que ofrecer, no hay menú). */
  function actions(item: SelectItem): ActionMenuItem[] | undefined {
    const manage = props.manage;
    if (!manage) return undefined;
    const list: ActionMenuItem[] = [
      ...(manage.edit
        ? [
            {
              label: 'Editar',
              icon: EditIcon,
              onSelect: () => void edit(item.id),
            },
          ]
        : []),
      ...(manage.remove
        ? [
            {
              label: 'Eliminar',
              icon: DeleteIcon,
              danger: true,
              onSelect: () => void remove(item.id),
            },
          ]
        : []),
    ];
    return list.length > 0 ? list : undefined;
  }

  return {
    actions,
    edit: (id: string) => void edit(id),
    remove: (id: string) => void remove(id),
    items,
    mode,
    sections,
    query,
    setQuery,
    selected,
    full,
    searchable: () =>
      items().length > (props.searchAbove ?? SELECT_SEARCH_THRESHOLD),
    isSelected: (id: string) => selected().includes(id),
    choose,
    toggle,
    create: () => void create(),
    clear: () => setSelected([]),
    confirm: () =>
      props.close(selected().filter((id) => !removed().includes(id))),
  };
}
