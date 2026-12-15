import { SelectRow, type SelectRowProps } from '@enrique/ui';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import { SHEET_CHROME } from '@/shared/ui/SelectSheet/SelectSheet.constants';

type Props = SelectRowProps & {
  /** «Tareas», «Documentos»…: sobre el título de la hoja. */
  kicker?: string;
};

/** `SelectRow` de la lib, con la hoja como las demás de la app. */
export default function ItemSelectField(props: Props) {
  return (
    <SelectRow
      {...props}
      sheet={{
        ...props.sheet,
        ...SHEET_CHROME,
        subtitle: props.kicker,
        manage: props.sheet?.manage && {
          ...props.sheet.manage,
          menuIcon: EllipsisVerticalIcon,
        },
      }}
    />
  );
}
