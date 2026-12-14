import { COLUMN_HELP, type PlannedRow } from '../../lib/csv';
import type { Settings } from '../../lib/types';
import { IconDownload, IconUpload } from '../icons';
import { AdminLayout } from './layout';
import { words } from '../../lib/wording';
import { tr } from '../../lib/i18n';

export function ImportPage({ s, error }: { s: Settings; error?: string }) {
  const t = tr(s);
  const w = words(s);
  return (
    <AdminLayout
      s={s}
      title={t('Import {many}', w)}
      section="products"
      error={error}
      actions={<a class="btn btn-ghost" href="/admin/products">{t('Back to {many}', w)}</a>}
    >
      <div class="import-grid">
        <section class="panel">
          <h2>{t('Upload a spreadsheet')}</h2>
          <p class="muted">
            {t('Save your sheet as CSV (in Excel or Google Sheets: File, then Download or Save as, then CSV). You will see what changes before anything is saved.')}
          </p>
          <form method="post" enctype="multipart/form-data" class="form">
            <label class="dropzone">
              <input type="file" name="file" accept=".csv,text/csv" required />
              <span><IconUpload size={20} /> {t('Choose a CSV file')}</span>
              <small class="muted">{t('Up to 5 MB and 2,000 rows.')}</small>
            </label>
            <button class="btn btn-brand btn-lg" type="submit">{t('Check the file')}</button>
          </form>
          <h3 class="sub-h">{t('Start from')}</h3>
          <ul class="import-start">
            <li><a class="link" href="/admin/products/template.csv"><IconDownload size={16} /> {t('An empty template with two example rows')}</a></li>
            <li><a class="link" href="/admin/products/export.csv"><IconDownload size={16} /> {t('All your {many}', w)}</a>{t(', to edit and upload again')}</li>
          </ul>
        </section>
        <section class="panel">
          <h2>{t('Columns')}</h2>
          <p class="muted small">{t("Only the title is required. A column you leave out keeps each {one}'s current value, so a sheet with just slug and price updates prices only.", w)}</p>
          <dl class="colhelp">
            {COLUMN_HELP.map(([k, v]) => (
              <>
                <dt><code>{k}</code></dt>
                <dd>{t(v)}</dd>
              </>
            ))}
          </dl>
        </section>
      </div>
    </AdminLayout>
  );
}

export function ImportPreview({ s, token, fileName, plan, total }: { s: Settings; token: string; fileName: string; plan: PlannedRow[]; total: number }) {
  const creates = plan.filter((p) => p.action === 'create').length;
  const updates = plan.filter((p) => p.action === 'update').length;
  const errors = plan.filter((p) => p.action === 'error');
  const ok = creates + updates;
  const shown = plan.slice(0, 200);
  const t = tr(s);
  const w = words(s);
  const rows = (n: number) => (n === 1 ? t('1 row') : t('{n} rows', { n }));
  return (
    <AdminLayout s={s} title={t('Check the import')} section="products" actions={<a class="btn btn-ghost" href="/admin/import">{t('Choose another file')}</a>}>
      <section class="panel" data-import={token} data-import-total={total}>
        <p class="import-file"><strong>{fileName}</strong> <span class="muted">{rows(total)}</span></p>
        <ul class="import-counts">
          <li>{t.rich('{n} new', { n: <strong>{creates}</strong> })}</li>
          <li>{updates === 1 ? t.rich('{n} update', { n: <strong>1</strong> }) : t.rich('{n} updates', { n: <strong>{updates}</strong> })}</li>
          <li class={errors.length ? 'is-err' : ''}>{errors.length === 1 ? t.rich('{n} row with problems', { n: <strong>1</strong> }) : t.rich('{n} rows with problems', { n: <strong>{errors.length}</strong> })}{errors.length ? t(', skipped') : ''}</li>
        </ul>
        {ok > 0 ? (
          <div class="import-run" data-import-run>
            <button class="btn btn-brand btn-lg" type="button" data-import-start>{t('Import {count}', { count: w.count(ok) })}</button>
            <div class="progress" hidden data-import-progress>
              <div class="progress-track"><div class="progress-bar" data-import-bar style="width:0%"></div></div>
              <p class="muted small" role="status" aria-live="polite" data-import-status>{t('Starting…')}</p>
            </div>
            <noscript><p class="alert alert-err">{t('Importing needs JavaScript, because large files are saved in small steps. Turn it on and reload this page.')}</p></noscript>
          </div>
        ) : (
          <p class="alert alert-err">{t('Nothing in this file can be imported. Fix the rows below and upload it again.')}</p>
        )}
        <div class="import-result" hidden data-import-result></div>
      </section>

      <section class="panel panel-flush">
        <ul class="import-rows">
          {shown.map((p) => (
            <li class={`is-${p.action}`}>
              <span class="import-line">{t('Row {n}', { n: p.line })}</span>
              <span class="import-title">
                <strong>{p.title || t('No title')}</strong>
                {p.errors.length > 0 && <span class="import-err">{p.errors.join(' ')}</span>}
                {p.action !== 'error' && p.input && (
                  <span class="muted small">
                    {[
                      p.categoryName ? t('Category: {name}', { name: p.categoryName }) : null,
                      p.input.variants.length ? t('{n} options', { n: p.input.variants.length }) : null,
                      p.images ? (p.images.length === 1 ? t('1 photo') : t('{n} photos', { n: p.images.length })) : null,
                    ].filter(Boolean).join(', ')}
                  </span>
                )}
              </span>
              <span class={`badge ${p.action === 'create' ? 'badge-ok' : p.action === 'update' ? 'badge-brand' : 'badge-warn'}`}>
                {p.action === 'create' ? t('New') : p.action === 'update' ? t('Update') : t('Skipped')}
              </span>
            </li>
          ))}
        </ul>
        {plan.length > shown.length && <p class="muted small import-more">{t('And {n} more rows.', { n: plan.length - shown.length })}</p>}
      </section>
    </AdminLayout>
  );
}
