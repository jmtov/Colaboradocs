import type { CatalogLabel } from '@colaboradocs/review-core';
import { labelPath } from '@/shared/router/router';
import Card from '../Card/Card';

type Props = {
  label: CatalogLabel;
  /** El grupo de la etiqueta («Ciclo», «Eje»); sin grupo, «Etiqueta». */
  group?: string;
};

/** La tarjeta de una etiqueta: su grupo, su nombre y su descripción; abre su página. */
export default function LabelCard(props: Props) {
  return (
    <Card
      href={labelPath(props.label.id)}
      meta={props.group ?? 'Etiqueta'}
      title={props.label.name}
      description={props.label.description}
    />
  );
}
