import {
  MAX_DOCUMENT_EDITORS,
  type ResourceAccess,
  type ResourceType,
} from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { Group, type SheetLayerProps } from '@enrique/ui';
import { createSignal } from 'solid-js';
import { labelItems } from '@/label/label.utils';
import { usePersonAvatar } from '@/person/person.hooks';
import { personItems } from '@/person/person.utils';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';

type Props = SheetLayerProps<true> & {
  type: ResourceType;
  id: string;
  access: ResourceAccess;
};

/** El rótulo de cada tipo. */
const KICKERS: Record<ResourceType, string> = {
  document: 'Documentos',
  deck: 'Presentaciones',
  event: 'Eventos',
};

/** Elegir quién puede editar un documento o una presentación: personas y etiquetas (quienes tienen `label:content` en ellas). Admins y quien lo creó siempre pueden. */
export default function EditorsSheet(props: Props) {
  const review = useReview();
  const avatarOf = usePersonAvatar();
  const [people, setPeople] = createSignal(
    props.access.editors.people.map((person) => person.id),
  );
  const [labels, setLabels] = createSignal(props.access.editors.labelIds);
  const [problem, setProblem] = createSignal('');
  const [saving, setSaving] = createSignal(false);

  async function save() {
    if (saving()) return;
    setSaving(true);
    setProblem('');
    const result = await review.setEditors(
      props.type,
      props.id,
      people(),
      labels(),
    );
    setSaving(false);
    if (result.ok) props.close(true);
    else setProblem(result.message);
  }

  return (
    <FormSheet
      open={props.open}
      kicker={KICKERS[props.type]}
      title="Quién puede editar"
      onClose={props.onClose}
    >
      <Group
        title="Edición"
        hint={`Siempre pueden editar los admins${props.access.createdBy ? ` y ${props.access.createdBy.name}, quien lo creó` : ''}. Todo cambio queda en el historial. Hasta ${MAX_DOCUMENT_EDITORS} entre personas y etiquetas.`}
      >
        <ItemSelectField
          label="Personas"
          kicker="Editores"
          placeholder="Nadie más"
          selection="multiple"
          items={personItems(
            review.tasks.people(),
            review.session()?.reviewer.id ?? '',
            undefined,
            avatarOf,
          )}
          value={people()}
          onChange={setPeople}
          sheet={{ searchLabel: 'Buscar personas' }}
        />
        <ItemSelectField
          label="Etiquetas"
          kicker="Editores"
          placeholder="Ninguna"
          selection="multiple"
          items={labelItems(review.labels.labels())}
          value={labels()}
          onChange={setLabels}
          sheet={{ searchLabel: 'Buscar etiquetas' }}
        />
      </Group>
      <FormError message={problem()} />
      <FormActions
        submitLabel="Guardar"
        onSubmit={() => void save()}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
