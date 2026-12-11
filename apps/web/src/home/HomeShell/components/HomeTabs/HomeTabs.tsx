import FileTextIcon from 'lucide-solid/icons/file-text';
import ListChecksIcon from 'lucide-solid/icons/list-checks';
import PresentationIcon from 'lucide-solid/icons/presentation';
import TagIcon from 'lucide-solid/icons/tag';
import {
  DECKS_PATH,
  type HomeTab,
  LABELS_PATH,
  TASKS_PATH,
} from '@/shared/router/router';
import Tabs, { type TabEntry } from '@/shared/ui/Tabs/Tabs';

type Props = {
  tab: HomeTab;
  /** Sin presentaciones que mostrar (y sin poder crearlas), el tab no aparece. */
  showDecks: boolean;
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
      { key: 'labels', label: 'Etiquetas', href: LABELS_PATH, icon: TagIcon },
    ];
    return props.showDecks ? all : all.filter((entry) => entry.key !== 'decks');
  };

  return <Tabs label="Secciones" roomy tabs={tabs()} current={props.tab} />;
}
