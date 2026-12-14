import type { Settings } from '../../lib/types';
import { tr } from '../../lib/i18n';
import { IconStar, IconWhatsapp } from '../icons';
import { AdminLayout } from './layout';

/** "Ask for a review" button. Shown wherever the owner or a salesperson meets a buyer, while reviews are on. */
export function AskReview({ s, product, enquiry, back }: { s: Settings; product?: number | null; enquiry?: number | null; back?: string }) {
  if (!s.admin?.reviewsAsk) return null;
  const t = tr(s);
  return (
    <form method="post" action="/admin/reviews/link" class="inline ask-review">
      {product ? <input type="hidden" name="product" value={String(product)} /> : null}
      {enquiry ? <input type="hidden" name="enquiry" value={String(enquiry)} /> : null}
      {back ? <input type="hidden" name="back" value={back} /> : null}
      <button class="btn btn-sm btn-ghost" type="submit" data-ask-review><IconStar size={16} /> {t('Ask for a review')}</button>
    </form>
  );
}

/** A new review link, shown once. */
export function ReviewLinkPage({ s, url, product, member, back }: { s: Settings; url: string; product: string | null; member: string | null; back: string }) {
  const t = tr(s);
  const sales = !!s.admin?.sales;
  const message = t('Thank you for buying from {store}! Would you tell us how it went? {link}', { store: s.storeName, link: url });
  return (
    <AdminLayout s={s} title={t('Ask for a review')} section={sales ? 'dashboard' : 'reviews'}>
      <section class="panel panel-highlight" data-review-link>
        <h2>{t('Send this link to the buyer')}</h2>
        <p class="muted small">
          {product ? t('For {title}.', { title: product }) + ' ' : ''}
          {member ? t('Credited to {name}.', { name: member }) + ' ' : ''}
          {t('It works once, for 60 days. It is shown only now: copy it or send it before you leave this page.')}
        </p>
        <div class="copy-row">
          <input readonly value={url} data-copy-source aria-label={t('Link')} />
          <button type="button" class="btn btn-outline" data-copy data-done={t('Copied')}>{t('Copy')}</button>
        </div>
        <a class="btn btn-brand" target="_blank" rel="noopener" data-wa-send href={`https://wa.me/?text=${encodeURIComponent(message)}`}>
          <IconWhatsapp /> {t('Send on WhatsApp')}
        </a>
        {back && <p><a href={back}>{t('Back')}</a></p>}
      </section>
    </AdminLayout>
  );
}

export function ReviewsAdminPage({ s }: { s: Settings }) {
  const t = tr(s);
  return (
    <AdminLayout s={s} title={t('Reviews')} section="reviews">
      <p class="muted lead">{t('What buyers say about your store.')}</p>
      <AskReview s={s} back="/admin/reviews" />
    </AdminLayout>
  );
}
