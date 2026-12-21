import CalendarIcon from 'lucide-solid/icons/calendar-check';
import FileTextIcon from 'lucide-solid/icons/file-text';
import ListChecksIcon from 'lucide-solid/icons/list-checks';
import PresentationIcon from 'lucide-solid/icons/presentation';
import TagIcon from 'lucide-solid/icons/tag';
import {
  DECKS_PATH,
  EVENTS_PATH,
  type HomeTab,
  LABELS_PATH,
  TASKS_PATH,
} from '@/shared/router/router';
import Tabs, { type TabEntry } from '@/shared/ui/Tabs/Tabs';

type Props = {
  tab: HomeTab;
  /** Sin presentaciones que mostrar (y sin poder crearlas), el tab no aparece. */
  showDecks: boolean;
  /** Igual con los eventos: solo si marca alguno (o es admin). */
  showEvents?: boolean;
};

/** Los tabs de la home: son enlaces a rutas (`/`, `/presentaciones`, `/tareas`, `/etiquetas`). */
export default function HomeTabs(props: Props) {
  const tabs = (): TabEntry[] => {
    const all: TabEntry[] = [
      { key: 'documents', label: 'Documentos', href: '/', icon: FileTextIcon },
      {
        key: 'decks',
        label: 'Presentaciones',
        href: DECKS_PATH,
        icon: PresentationIcon,
      },
      { key: 'tasks', label: 'Tareas', href: TASKS_PATH, icon: ListChecksIcon },
      {
        key: 'events',
        label: 'Eventos',
        href: EVENTS_PATH,
        icon: CalendarIcon,
      },
      { key: 'labels', label: 'Etiquetas', href: LABELS_PATH, icon: TagIcon },
    ];
    const hidden = [
      props.showDecks ? null : 'decks',
      props.showEvents ? null : 'events',
    ];
    return all.filter((entry) => !hidden.includes(entry.key));
  };

  return <Tabs label="Secciones" roomy tabs={tabs()} current={props.tab} />;
}
