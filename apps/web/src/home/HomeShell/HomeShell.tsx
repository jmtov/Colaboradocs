import IslandBar from '@/shared/ui/IslandBar/IslandBar';
import PresenceDock from '@/shared/ui/PresenceDock/PresenceDock';
import UserMenu from '@/shared/ui/UserMenu/UserMenu';
import HomeTabs from './components/HomeTabs/HomeTabs';
import styles from './HomeShell.module.css';
import type { HomeShellProps } from './HomeShell.types';

/** El marco de la home: la barra con la cuenta, el título del espacio y los tabs; cada tab pone su contenido debajo. */
export default function HomeShell(props: HomeShellProps) {
  return (
    <>
      <IslandBar
        titleAfterScroll
        title={<span class={styles.barName}>{props.name}</span>}
        status={props.offline ? 'Sin conexión' : ''}
        actions={<UserMenu />}
      />
      <main class={styles.page}>
        <section class={`${styles.inner} ${styles.intro}`}>
          <h1 class={styles.title}>{props.name}</h1>
        </section>
        {props.pinned}
        <HomeTabs
          tab={props.tab}
          showDecks={
            props.alwaysShowDecks || props.hasDecks || props.tab === 'decks'
          }
          showEvents={props.showEvents || props.tab === 'events'}
        />
        <div class={`${styles.inner} ${styles.content}`}>{props.children}</div>
      </main>
      <PresenceDock />
    </>
  );
}
