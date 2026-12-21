import { fetchInvite } from '@colaboradocs/review-ui';
import { createResource, Match, Switch } from 'solid-js';
import Hero from '@/shared/ui/Hero/Hero';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import EventFacts from '../../../components/EventFacts/EventFacts';

/** Lo que abre un enlace personal: cuándo y dónde. */
export default function InviteView(props: { token: string }) {
  const [invite, { refetch }] = createResource(() => fetchInvite(props.token));

  return (
    <Switch>
      <Match when={invite.error}>
        <LoadFailure subject="la invitación" onRetry={() => void refetch()} />
      </Match>
      <Match when={invite() === null}>
        <Hero title="Este enlace ya no sirve" version="" eyebrow="Invitación" />
      </Match>
      <Match when={invite()}>
        {(event) => (
          <>
            <Hero
              title={event().name}
              version=""
              eyebrow="Tu invitación"
              lead={event().description || undefined}
            />
            <EventFacts event={event()} />
          </>
        )}
      </Match>
    </Switch>
  );
}
