import {
  FieldInput,
  FieldRow,
  Group,
  Sheet,
  type SheetLayerProps,
} from '@enrique/ui';
import { deckStore } from '@/deck/DeckEditorPage/features/deck/deck.store';
import { useCloseOnLeave } from '@/deck/DeckEditorPage/features/ui/closeOnLeave.hooks';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';

/** La configuración general de la presentación: el título, el tema y la variante. Los cambios se aplican al momento y se ven en la vista previa. */
export default function DeckSettingsSheet(props: SheetLayerProps) {
  useCloseOnLeave(() => props.onClose());
  const variants = () => Object.entries(deckStore.theme()?.variants ?? {});

  return (
    <Sheet
      open={props.open}
      title="Configuración"
      subtitle="Presentación"
      autofocus={false}
      closeButton
      onClose={props.onClose}
    >
      <Group
        title="Título"
        hint="Es el nombre que se ve en la lista y arriba. Cambia al publicar; la dirección (/p/…) no cambia."
      >
        <FieldRow label="Título">
          <FieldInput
            value={deckStore.deck.title}
            maxLength={200}
            onInput={(event) =>
              deckStore.set(['title'], event.currentTarget.value, 'title')
            }
          />
        </FieldRow>
      </Group>
      <Group
        title="Aspecto"
        hint="El tema es la organización; la variante, el evento. Los cambios se ven al momento y se pueden deshacer."
      >
        <ItemSelectField
          label="Tema"
          kicker="Presentación"
          placeholder="—"
          selection="single"
          items={deckStore.themes().map((theme) => ({
            id: theme.id,
            title: theme.name,
          }))}
          value={[deckStore.deck.theme]}
          onChange={(ids) => {
            if (ids[0]) deckStore.setTheme(ids[0]);
          }}
        />
        <ItemSelectField
          label="Variante"
          kicker="Presentación"
          placeholder="Sin variante"
          selection="single"
          items={variants().map(([id, variant]) => ({
            id,
            title: variant.name,
          }))}
          value={deckStore.deck.variant ? [deckStore.deck.variant] : []}
          onChange={(ids) => deckStore.setVariant(ids[0])}
          sheet={{ noneLabel: 'Sin variante' }}
        />
      </Group>
    </Sheet>
  );
}
