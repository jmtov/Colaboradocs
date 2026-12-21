import { Match, Switch } from 'solid-js';
import InviteView from './components/InviteView/InviteView';
import SignupView from './components/SignupView/SignupView';
import styles from './PublicPage.module.css';
import type { PublicRoute } from './public.utils';

/** Lo que ve quien no tiene PIN: nada de la app, solo su inscripción o su invitación. */
export default function PublicPage(props: { route: PublicRoute }) {
  return (
    <main class={styles.page}>
      <Switch>
        <Match when={props.route.kind === 'signup' && props.route}>
          {(route) => <SignupView eventId={route().eventId} />}
        </Match>
        <Match when={props.route.kind === 'invite' && props.route}>
          {(route) => <InviteView token={route().token} />}
        </Match>
      </Switch>
    </main>
  );
}
