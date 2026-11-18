import {isPhotoCid} from '../shared/listing-media.mjs';
import {isMetadataFreeWebp} from './photo-webp.mjs';

const uploadUrl = 'https://ipfs-api.nftfactory.org/api/v0/add?' + new URLSearchParams({
  pin: 'true', 'cid-version': '1', 'wrap-with-directory': 'false', progress: 'false',
  'stream-channels': 'false'
});

async function pinResponse(response) {
  if (!response.ok || !response.body) return new Map();
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 16384) throw Error('Invalid pin response');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const records = Buffer.concat(chunks,length).toString().trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
  return new Map(records.filter(record => isPhotoCid(record.Hash)).map(record => [record.Name,record.Hash]));
}

export function createPhotoPinner(sql,env,fetcher) {
  const token = env.KIOSKI_IPFS_ADD_TOKEN;
  if (!token || !/^\S{32,}$/.test(token)) return null;
  return async (listing,seller,version) => {
    const pending = await sql`SELECT i.id,
      CASE WHEN i.thumbnail_cid IS NULL THEN encode(i.thumbnail_webp,'base64') END AS thumb,
      CASE WHEN i.detail_cid IS NULL THEN encode(i.detail_webp,'base64') END AS detail
      FROM kioski.listings l
      JOIN kioski.listing_images i ON i.listing_id=l.id AND i.state='ready'
      WHERE l.id=${listing} AND l.seller_id=${seller} AND l.version=${version}
        AND l.status='active' AND NOT l.moderated
        AND (i.thumbnail_cid IS NULL OR i.detail_cid IS NULL)
        AND EXISTS (SELECT FROM jsonb_array_elements(l.photos) p WHERE p->>'id'=i.id::text)`;
    const form = new FormData();
    for (const image of pending) {
      for (const size of ['thumb','detail']) {
        if (!image[size]) continue;
        const bytes = Buffer.from(image[size],'base64');
        if (isMetadataFreeWebp(bytes)) form.append('file',new Blob([bytes],{type:'image/webp'}),image.id+'-'+size+'.webp');
      }
    }
    if (!form.has('file')) return;
    const response = await fetcher(uploadUrl,{
      method:'POST',headers:{Authorization:'Bearer '+token},body:form,redirect:'error',
      signal:AbortSignal.timeout(6500)
    });
    const pins = await pinResponse(response);
    const updates = pending.map(image => ({
      id:image.id, thumb:pins.get(image.id+'-thumb.webp') || null, detail:pins.get(image.id+'-detail.webp') || null
    })).filter(image => image.thumb || image.detail);
    if (!updates.length) return;
    await sql`UPDATE kioski.listing_images i SET
      thumbnail_cid=coalesce(i.thumbnail_cid,p.thumb),detail_cid=coalesce(i.detail_cid,p.detail)
      FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb) AS p(id uuid,thumb text,detail text)
      WHERE i.id=p.id AND i.listing_id=${listing} AND i.state='ready'`;
  };
}
