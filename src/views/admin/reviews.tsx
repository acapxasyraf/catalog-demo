import type { Settings } from '../../lib/types';
import { tr } from '../../lib/i18n';
import { AdminLayout } from './layout';

export function ReviewsAdminPage({ s }: { s: Settings }) {
  const t = tr(s);
  return (
    <AdminLayout s={s} title={t('Reviews')} section="reviews">
      <p class="muted lead">{t('What buyers say about your store.')}</p>
    </AdminLayout>
  );
}
