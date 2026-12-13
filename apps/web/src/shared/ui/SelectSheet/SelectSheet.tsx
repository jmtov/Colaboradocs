import {
  SelectSheet as LibSelectSheet,
  type SelectSheetProps,
} from '@enrique/ui';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import { SHEET_CHROME } from './SelectSheet.constants';

/** La hoja de selección de la lib, con lo que llevan todas las hojas de la app. */
export default function SelectSheet(props: SelectSheetProps) {
  return (
    <LibSelectSheet
      {...props}
      {...SHEET_CHROME}
      manage={
        props.manage && { ...props.manage, menuIcon: EllipsisVerticalIcon }
      }
    />
  );
}
