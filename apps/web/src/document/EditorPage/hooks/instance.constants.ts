import ColumnsIcon from 'lucide-solid/icons/columns-3';
import MinusIcon from 'lucide-solid/icons/minus';
import PlusIcon from 'lucide-solid/icons/plus';
import RowsIcon from 'lucide-solid/icons/rows-3';
import HeadingIcon from 'lucide-solid/icons/table-properties';
import TrashIcon from 'lucide-solid/icons/trash';
import type { TableAction } from '@/document/editor/media.commands';
import type { Option } from '../components/EditorToolbar/components/OptionSheet/OptionSheet.types';

/** Lo que se ofrece cuando el cursor está dentro de una tabla. */
export const TABLE_OPTIONS: (Option<TableAction> & { id: TableAction })[] = [
  {
    id: 'addRow',
    label: 'Agregar fila',
    description: 'Debajo de la fila del cursor.',
    icon: PlusIcon,
  },
  {
    id: 'addColumn',
    label: 'Agregar columna',
    description: 'A la derecha de la columna del cursor.',
    icon: ColumnsIcon,
  },
  {
    id: 'deleteRow',
    label: 'Quitar fila',
    description: 'La fila del cursor.',
    icon: MinusIcon,
  },
  {
    id: 'deleteColumn',
    label: 'Quitar columna',
    description: 'La columna del cursor.',
    icon: RowsIcon,
  },
  {
    id: 'toggleHeader',
    label: 'Encabezado',
    description: 'Poner o quitar la primera fila como encabezado.',
    icon: HeadingIcon,
  },
  {
    id: 'deleteTable',
    label: 'Quitar la tabla',
    description: 'Borra la tabla entera.',
    icon: TrashIcon,
  },
];
