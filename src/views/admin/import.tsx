import { COLUMN_HELP, type PlannedRow } from '../../lib/csv';
import type { Settings } from '../../lib/types';
import { IconDownload, IconUpload } from '../icons';
import { AdminLayout } from './layout';
import { words } from '../../lib/wording';

export function ImportPage({ s, error }: { s: Settings; error?: string }) {
  return (
    <AdminLayout
      s={s}
      title={`Import ${words(s).many}`}
      section="products"
      error={error}
      actions={<a class="btn btn-ghost" href="/admin/products">Back to products</a>}
    >
      <div class="import-grid">
        <section class="panel">
          <h2>Upload a spreadsheet</h2>
          <p class="muted">
            Save your sheet as CSV (in Excel or Google Sheets: File, then Download or Save as, then CSV). You will see what changes before anything is saved.
          </p>
          <form method="post" enctype="multipart/form-data" class="form">
            <label class="dropzone">
              <input type="file" name="file" accept=".csv,text/csv" required />
              <span><IconUpload size={20} /> Choose a CSV file</span>
              <small class="muted">Up to 5 MB and 2,000 rows.</small>
            </label>
            <button class="btn btn-brand btn-lg" type="submit">Check the file</button>
          </form>
          <h3 class="sub-h">Start from</h3>
          <ul class="import-start">
            <li><a class="link" href="/admin/products/template.csv"><IconDownload size={16} /> An empty template with two example rows</a></li>
            <li><a class="link" href="/admin/products/export.csv"><IconDownload size={16} /> All your products</a>, to edit and upload again</li>
          </ul>
        </section>
        <section class="panel">
          <h2>Columns</h2>
          <p class="muted small">Only the title is required. A column you leave out keeps each {words(s).one}'s current value, so a sheet with just slug and price updates prices only.</p>
          <dl class="colhelp">
            {COLUMN_HELP.map(([k, v]) => (
              <>
                <dt><code>{k}</code></dt>
                <dd>{v}</dd>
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
  return (
    <AdminLayout s={s} title="Check the import" section="products" actions={<a class="btn btn-ghost" href="/admin/import">Choose another file</a>}>
      <section class="panel" data-import={token} data-import-total={total}>
        <p class="import-file"><strong>{fileName}</strong> <span class="muted">{total} {total === 1 ? 'row' : 'rows'}</span></p>
        <ul class="import-counts">
          <li><strong>{creates}</strong> new {creates === 1 ? 'product' : 'products'}</li>
          <li><strong>{updates}</strong> {updates === 1 ? 'update' : 'updates'}</li>
          <li class={errors.length ? 'is-err' : ''}><strong>{errors.length}</strong> {errors.length === 1 ? 'row' : 'rows'} with problems{errors.length ? ', skipped' : ''}</li>
        </ul>
        {ok > 0 ? (
          <div class="import-run" data-import-run>
            <button class="btn btn-brand btn-lg" type="button" data-import-start>Import {ok} {ok === 1 ? 'product' : 'products'}</button>
            <div class="progress" hidden data-import-progress>
              <div class="progress-track"><div class="progress-bar" data-import-bar style="width:0%"></div></div>
              <p class="muted small" role="status" aria-live="polite" data-import-status>Starting…</p>
            </div>
            <noscript><p class="alert alert-err">Importing needs JavaScript, because large files are saved in small steps. Turn it on and reload this page.</p></noscript>
          </div>
        ) : (
          <p class="alert alert-err">Nothing in this file can be imported. Fix the rows below and upload it again.</p>
        )}
        <div class="import-result" hidden data-import-result></div>
      </section>

      <section class="panel panel-flush">
        <ul class="import-rows">
          {shown.map((p) => (
            <li class={`is-${p.action}`}>
              <span class="import-line">Row {p.line}</span>
              <span class="import-title">
                <strong>{p.title || 'No title'}</strong>
                {p.errors.length > 0 && <span class="import-err">{p.errors.join(' ')}</span>}
                {p.action !== 'error' && p.input && (
                  <span class="muted small">
                    {[
                      p.categoryName ? `Category: ${p.categoryName}` : null,
                      p.input.variants.length ? `${p.input.variants.length} options` : null,
                      p.images ? `${p.images.length} ${p.images.length === 1 ? 'photo' : 'photos'}` : null,
                    ].filter(Boolean).join(', ')}
                  </span>
                )}
              </span>
              <span class={`badge ${p.action === 'create' ? 'badge-ok' : p.action === 'update' ? 'badge-brand' : 'badge-warn'}`}>
                {p.action === 'create' ? 'New' : p.action === 'update' ? 'Update' : 'Skipped'}
              </span>
            </li>
          ))}
        </ul>
        {plan.length > shown.length && <p class="muted small import-more">And {plan.length - shown.length} more rows.</p>}
      </section>
    </AdminLayout>
  );
}
