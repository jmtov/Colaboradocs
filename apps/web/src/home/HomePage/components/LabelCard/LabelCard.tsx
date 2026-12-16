import type { CatalogLabel } from '@colaboradocs/review-core';
import LabelBadge from '@/label/components/LabelBadge/LabelBadge';
import { labelPath } from '@/shared/router/router';
import Card from '../Card/Card';
import LabelMenu from './LabelMenu';

type Props = {
  label: CatalogLabel;
  /** Editar y eliminar, solo para admins. */
  onEdit?: () => void;
  onRemove?: () => void;
};

/** La tarjeta de una etiqueta: su icono sobre el nombre y su descripción; abre su página. El grupo ya lo dice la sección donde está. */
export default function LabelCard(props: Props) {
  return (
    <Card
      href={labelPath(props.label.id)}
      title={props.label.name}
      description={props.label.description}
      accent={props.label.color}
      menu={
        <LabelMenu
          id={props.label.id}
          name={props.label.name}
          onEdit={props.onEdit}
          onRemove={props.onRemove}
        />
      }
      mark={
        props.label.icon ? (
          <LabelBadge icon={props.label.icon} color={props.label.color} />
        ) : undefined
      }
    />
  );
}
