import type { AccessToolbar as AccessToolbarComponent } from '@colaboradocs/review-ui';
import ListFilter from '@/shared/ui/ListFilter/ListFilter';

/** La barra de Personas: el mismo buscador de las listas de la home, con «Agregar persona» al final. */
const AccessToolbar: AccessToolbarComponent = (props) => (
  <ListFilter
    summary={props.summary}
    placeholder="Buscar personas"
    query={props.query}
    onQuery={props.onQuery}
  >
    {props.children}
  </ListFilter>
);

export default AccessToolbar;
