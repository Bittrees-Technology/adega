import React,{useState} from 'react';
import {ActionForm,api,Paged} from './client.jsx';
import {useLocale} from './locale.jsx';
import {uuid} from '../shared/identifiers.mjs';
import {reportedPath} from '../shared/report-routes.mjs';

export function PublicReport() {
  const {t} = useLocale();
  const query = new URLSearchParams(location.search);
  const listing = query.get('listing');
  const vendor = query.get('vendor');
  const target = uuid(listing) ? reportedPath('listing', listing) : uuid(vendor) ? reportedPath('vendor', vendor) : '';
  return <section className="panel public-report">
    <h1>{t('Report a listing or seller')}</h1>
    <p>{t('Send a report to Kioski moderators. You can report without signing in.')}</p>
    <ActionForm button="Send report" complete="Report sent for review." onSubmit={async (data, form) => {
      await api('public-report', {data});
      form.elements.reason.value = '';
    }}>
      <label>{t('Listing or seller profile link')}
        <input type="url" name="url" maxLength={2048} defaultValue={target ? location.origin + target : ''} required/>
      </label>
      <label>{t('Reason')}<textarea name="reason" minLength={2} maxLength={500} rows={4} required/></label>
    </ActionForm>
  </section>;
}

export function PublicReportQueue() {
  const {t,locale} = useLocale();
  const [revision, setRevision] = useState(0);
  return <section className="subsection">
    <h2>{t('Public reports')}</h2>
    {revision > 0 && <p role="status">{t('Report review saved.')}</p>}
    <Paged route="public-reports" cursor="before" revision={revision} empty="No public reports awaiting review." render={items =>
      items.map(item => <article key={item.id} className="subsection public-report-review">
        <h3><a href={reportedPath(item.target_kind, item.target_id)} target="_blank" rel="noreferrer">
          {item.title || t(item.target_kind === 'listing' ? 'Reported listing' : 'Reported seller')}
        </a></h3>
        <p><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString(locale)}</time></p>
        {item.target_kind === 'listing' && <p>{t('Listing ID')} <code>{item.target_id}</code></p>}
        <p><strong>{t('Report reason')}</strong></p>
        <p className="description">{item.reason}</p>
        <ActionForm button="Save review" onSubmit={async ({outcome,reason}) => {
          await api('review-public-report', {data:{id:item.id,outcome,reason}});
          setRevision(value => value + 1);
        }}>
          <label>{t('Review outcome')}<select name="outcome" aria-label={t('Review outcome')} required defaultValue="">
            <option disabled value="">{t('Choose a report decision.')}</option>
            <option value="reviewed">{t('Mark reviewed')}</option>
            {item.can_hide && <option value="hide">{t('Hide listing')}</option>}
          </select></label>
          <label>{t('Review reason')}<textarea name="reason" minLength={2} maxLength={500} rows={2} required/></label>
        </ActionForm>
      </article>)}/>
  </section>;
}
