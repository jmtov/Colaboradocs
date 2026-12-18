import { useReview } from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import {
  listNotices,
  type Notice,
  type NoticeView,
} from '../../notifications.utils';
import { useNoticeOpener } from '../../useNoticeOpener';

export function useNotificationsSheet(options: { close: () => void }) {
  const review = useReview();
  const openNotice = useNoticeOpener();
  const list = (view: NoticeView) =>
    listNotices(
      review.notifications.data()?.threads ?? [],
      review.notifications.data()?.changes ?? [],
      review.notifications.data()?.tasks ?? [],
      view,
    );
  const hasUnread = () => list('unread').length > 0;
  // Se abre en lo que haya: sin nada nuevo, en los pendientes.
  const [view, setView] = createSignal<NoticeView>(
    hasUnread() ? 'unread' : 'open',
  );

  return {
    view,
    setView,
    hasUnread,
    notices: () => list(view()),
    markAll: () => void review.notifications.markAll(),
    open({ source }: Notice) {
      options.close();
      openNotice(source);
    },
  };
}
