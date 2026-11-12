import React, {useState} from 'react';
import {ActionForm, api, Paged, path, price} from './client.jsx';
import {useLocale} from './locale.jsx';

export function FlagListing({listing, onFlagged}) {
  const {t} = useLocale();
  return <details className="subsection">
    <summary>{t('Flag listing')}</summary>
    <p>{t('A flag hides this listing until a moderator reviews it.')}</p>
    <ActionForm button="Flag for review" onSubmit={async ({reason}) => {
      await api('flag-listing', {data:{id:listing, reason}});
      onFlagged();
    }}>
      <label>{t('Reason')}<textarea name="reason" minLength={2} maxLength={500} rows={3} required /></label>
    </ActionForm>
  </details>;
}

export function ListingReports() {
  const {locale, t} = useLocale();
  const [revision, setRevision] = useState(0);
  const [reviewed, setReviewed] = useState(false);
  return <section className="subsection">
    <h2>{t('Flagged listings')}</h2>
    {reviewed && <p role="status">{t('Listing review saved.')}</p>}
    <Paged route="listing-reports" revision={revision} empty="No listings awaiting review." render={items =>
      items.map(item => <article key={item.id} className="subsection">
        <h3>{item.title}</h3>
        <p><strong>{price(item, locale)}</strong></p>
        <p className="description">{item.description}</p>
        {item.photos.length > 0 && <div className="listing-actions">
          {item.photos.map((photo, index) => {
            const query = {id:photo.id, report:item.id};
            const label = t('Review photo {number}').replace('{number}', String(index + 1));
            return <a key={photo.id} href={'/api/' + path('review-listing-photo', query)}
              target="_blank" rel="noreferrer">{label}</a>;
          })}
        </div>}
        <p><strong>{t('Report reason')}</strong></p>
        <p className="description">{item.reason}</p>
        <ActionForm button="Save review" onSubmit={async ({decision,reason}) => {
          await api('review-listing-report', {data:{id:item.id, version:item.version, hidden:decision==='hide', reason}});
          setReviewed(true);
          setRevision(value => value + 1);
        }}>
          <label>{t('Visibility')}<select name="decision" required defaultValue="">
            <option value="" disabled>{t('Choose a visibility action.')}</option>
            <option value="restore">{t('Clear flag')}</option>
            <option value="hide">{t('Keep hidden')}</option>
          </select></label>
          <label>{t('Review reason')}<textarea name="reason" minLength={2} maxLength={500} rows={2} required /></label>
        </ActionForm>
      </article>)}/>
  </section>;
}
