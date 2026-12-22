import { Hono } from 'hono';
import { requireAdminAccess, requireReviewer } from './access/auth.middleware';
import { loginRoute } from './access/login.route';
import { meRoute } from './access/me.route';
import { reviewersRoute } from './access/reviewers.route';
import { commentRoute } from './comment/comment.route';
import { decksRoute } from './deck/deck.route';
import { deckShare } from './deck/deck.share';
import { documentAdminRoute } from './document/admin.route';
import { requireDocumentId } from './document/document.middleware';
import { documentRoute } from './document/document.route';
import { imageRoute } from './document/image.route';
import { eventRoute } from './event/event.route';
import { personRoute } from './event/person.route';
import { publicRoute } from './event/public.route';
import { notificationRoute } from './notification/notification.route';
import { liveRoute } from './review/live.route';
import { reviewRoute } from './review/review.route';
import { createShareRoute } from './share/share.route';
import type { AppEnv } from './shared/env.types';
import { labelsRoute } from './space/label.route';
import { pinsRoute } from './space/pin.route';
import { spaceRoute } from './space/space.route';
import { tasksRoute } from './task/task.route';
import { utcpRoute } from './utcp/utcp.route';

const app = new Hono<AppEnv>().basePath('/api');

// El guard de todo `/admin/*` va aquí, antes de montar cualquier ruta: así una ruta nueva en
// cualquier carpeta queda protegida sin acordarse de declararlo (niega por omisión).
app.use('/admin/*', requireReviewer, requireAdminAccess);
// Lo mismo para lo que cuelga de un documento: sesión y un id con forma válida.
app.use('/documents/:documentId/*', requireReviewer, requireDocumentId);

app.route('/', loginRoute);
app.route('/', documentRoute);
app.route('/', reviewRoute);
app.route('/', commentRoute);
app.route('/', liveRoute);
app.route('/', notificationRoute);
app.route('/', reviewersRoute);
app.route('/', meRoute);
app.route('/', documentAdminRoute);
app.route('/', imageRoute);
app.route('/', spaceRoute);
app.route('/', decksRoute);
app.route('/', tasksRoute);
app.route('/', eventRoute);
app.route('/', personRoute);
app.route('/', publicRoute);
app.route('/', createShareRoute({ deck: deckShare }));
app.route('/', labelsRoute);
app.route('/', pinsRoute);
app.route('/', utcpRoute);
app.notFound((c) => c.json({ error: 'not_found' }, 404));

export { LiveHub } from './shared/live.hub';
export default app;
