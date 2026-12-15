import type { DocumentKind } from '@colaboradocs/review-core';
import { FieldInput, FieldRow, Group } from '@enrique/ui';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import { useDocumentForm } from './DocumentForm.hooks';
import { kindItems } from './DocumentForm.utils';

type Props = {
  /** Ya se creó el borrador: quien aloja el formulario decide qué hacer (cerrar la hoja…); después se abre el editor. */
  onSaved: () => void;
  /** Sin esto, no hay botón de cancelar (el formulario va dentro de otra hoja con su propio cierre). */
  onCancel?: () => void;
  /** Una etiqueta con la que nace el documento (al publicarlo; hace falta `label:content` en ella o ser admin). */
  labelId?: string;
};

/** «Crear desde cero»: título, id y tipo; se abre el editor con un borrador de una sección. No sabe dónde se muestra. */
export default function DocumentForm(props: Props) {
  const document = useDocumentForm({
    onSaved: props.onSaved,
    labelId: props.labelId,
  });

  return (
    <>
      <Group
        title="Crear documento"
        hint="Se abre el editor con una sección para empezar. Nadie lo ve hasta que lo publiques."
      >
        <FieldRow label="Título" error={document.form.errors().title}>
          <FieldInput
            ref={document.form.ref('title')}
            value={document.title()}
            maxLength={200}
            aria-invalid={document.form.errors().title ? 'true' : undefined}
            onInput={(event) => {
              document.setTitle(event.currentTarget.value);
              document.form.clear('title');
            }}
          />
        </FieldRow>
        <FieldRow label="Id (va en la URL: /d/…)" error={document.idError()}>
          <FieldInput
            ref={document.form.ref('id')}
            value={document.id()}
            maxLength={64}
            aria-invalid={document.idError() ? 'true' : undefined}
            onInput={(event) => {
              document.setId(event.currentTarget.value);
              document.form.clear('id');
            }}
          />
        </FieldRow>
        <ItemSelectField
          label="Tipo"
          kicker="Documentos"
          placeholder="Documento"
          selection="single"
          items={kindItems()}
          value={[document.type()]}
          onChange={(ids) =>
            document.setType((ids[0] as DocumentKind | undefined) ?? 'other')
          }
        />
      </Group>
      <FormError message={document.form.formError()} />
      <FormActions
        submitLabel={document.form.saving() ? 'Creando…' : 'Crear'}
        onSubmit={() => void document.submit()}
        onCancel={props.onCancel}
      />
    </>
  );
}
