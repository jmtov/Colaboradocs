import type { SelectItem } from '@enrique/ui';
import ColumnsIcon from 'lucide-solid/icons/columns-3';
import MinusIcon from 'lucide-solid/icons/minus';
import PlusIcon from 'lucide-solid/icons/plus';
import RowsIcon from 'lucide-solid/icons/rows-3';
import HeadingIcon from 'lucide-solid/icons/table-properties';
import TrashIcon from 'lucide-solid/icons/trash';
import type { TableAction } from '@/document/editor/media.commands';

/** Lo que se ofrece cuando el cursor está dentro de una tabla. */
export const TABLE_OPTIONS: (SelectItem & { id: TableAction })[] = [
  {
    id: 'addRow',
    title: 'Agregar fila',
    description: 'Debajo de la fila del cursor.',
    icon: PlusIcon,
  },
  {
    id: 'addColumn',
    title: 'Agregar columna',
    description: 'A la derecha de la columna del cursor.',
    icon: ColumnsIcon,
  },
  {
    id: 'deleteRow',
    title: 'Quitar fila',
    description: 'La fila del cursor.',
    icon: MinusIcon,
  },
  {
    id: 'deleteColumn',
    title: 'Quitar columna',
    description: 'La columna del cursor.',
    icon: RowsIcon,
  },
  {
    id: 'toggleHeader',
    title: 'Encabezado',
    description: 'Poner o quitar la primera fila como encabezado.',
    icon: HeadingIcon,
  },
  {
    id: 'deleteTable',
    title: 'Quitar la tabla',
    description: 'Borra la tabla entera.',
    icon: TrashIcon,
  },
];
