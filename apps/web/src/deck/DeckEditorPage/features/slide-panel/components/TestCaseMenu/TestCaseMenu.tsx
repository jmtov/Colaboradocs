import { TEST_CASES } from '@colaboradocs/deck-core';
import type { MenuGroup } from '@enrique/ui';
import { Menu } from '@enrique/ui';
import TypeIcon from 'lucide-solid/icons/a-large-small';
import { deckStore } from '@/deck/DeckEditorPage/features/deck/deck.store';

/** «Probar con otros textos»: un menú con los casos; solo cambia la vista previa, no el deck. */
export default function TestCaseMenu() {
  const groups = (): MenuGroup[] => [
    {
      label: 'Probar con otros textos',
      items: [
        {
          label: 'Tal como está',
          description: 'El contenido escrito.',
          checked: deckStore.testCase() === null,
          onSelect: () => deckStore.setTestCase(null),
        },
        ...TEST_CASES.map((c) => ({
          label: c.label,
          description: c.help,
          checked: deckStore.testCase() === c.id,
          onSelect: () => deckStore.setTestCase(c.id),
        })),
      ],
    },
  ];
  return (
    <Menu
      label={'Probar con otros textos (solo en la vista previa)'}
      trigger={{ icon: TypeIcon, size: 'sm' }}
      groups={groups()}
    />
  );
}
