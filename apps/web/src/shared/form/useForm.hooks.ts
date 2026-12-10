import { createSignal } from 'solid-js';
import type { FieldErrors, SaveOutcome } from './form.types';

type Options<Values, Field extends string> = {
  /** Qué está mal en cada campo (puro, sin efectos). Sin claves, se puede guardar. */
  validate: (values: Values) => FieldErrors<Field>;
  /** Guarda; dice si salió bien o por qué no. */
  save: (values: Values) => Promise<SaveOutcome>;
  /** El orden de los campos: el cursor va al primero que tenga error. */
  fields: Field[];
  /** El mensaje cuando el guardado falla sin decir por qué. */
  fallbackMessage?: string;
};

/**
 * El comportamiento común de los formularios de entidad, sin saber dónde se muestran (una hoja o una pantalla):
 * validar por campo (el botón nunca se deshabilita), llevar el cursor al primer error, guardar sin duplicar clics y
 * mostrar el fallo del guardado aparte de los de campo. No cierra nada: `submit` dice si se guardó y quien lo aloja decide qué hacer.
 */
export function useForm<Values, Field extends string>(
  options: Options<Values, Field>,
) {
  const [errors, setErrors] = createSignal<FieldErrors<Field>>({});
  const [formError, setFormError] = createSignal('');
  const [saving, setSaving] = createSignal(false);
  const elements: Partial<Record<Field, HTMLElement>> = {};

  /** Escribir de nuevo en un campo quita su aviso. */
  function clear(field: Field) {
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  /** El `ref` del campo: sirve para llevarle el cursor si tiene error. */
  const ref = (field: Field) => (element: HTMLElement) => {
    elements[field] = element;
  };

  /** Valida y guarda. Resuelve `true` solo si se guardó. */
  async function submit(values: Values): Promise<boolean> {
    if (saving()) return false;
    const invalid = options.validate(values);
    setErrors(() => invalid);
    setFormError('');
    const first = options.fields.find((field) => invalid[field] !== undefined);
    if (first !== undefined) {
      elements[first]?.focus();
      return false;
    }
    setSaving(true);
    const outcome = await options.save(values);
    setSaving(false);
    if (!outcome.ok) {
      setFormError(
        outcome.message ?? options.fallbackMessage ?? 'No se pudo guardar.',
      );
    }
    return outcome.ok;
  }

  return { errors, formError, saving, clear, ref, submit };
}
