import {randomUUID} from 'node:crypto';
import {del, get, put} from '@vercel/blob';
import sharp from 'sharp';
import {id} from './catalog.mjs';
import {quota} from './accounts.mjs';
import {problem, result} from './http.mjs';
import {photoMaxBytes} from '../shared/listing-media.mjs';

const sizes = {thumb:480,detail:1600};
const objectKey = (listing,photo,size) => `kioski/listings/${listing}/${photo}/${size}.webp`;

export function blobPhotos(env) {
  const token=env.KIOSKI_BLOB_READ_WRITE_TOKEN;
  if (!token) return null;
  return {
    put: (key,bytes) => put(key,bytes,{access:'private',token,contentType:'image/webp',addRandomSuffix:false}),
    get: async key => {
      const response=await get(key,{access:'private',token});
      return response?.statusCode===200?response.stream:null;
    },
    remove: key => del(key,{token})
  };
}

async function limitedImage(request) {
  if (Number(request.headers.get('content-length'))>photoMaxBytes) throw problem(413,'Photo exceeds 3 MB');
  if (request.headers.get('content-type')!=='application/octet-stream') throw problem(415,'Choose a JPEG, PNG, or WebP photo');
  const reader=request.body?.getReader();
  if(!reader)throw problem(400,'Choose a photo');
  const chunks=[];
  let count=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    count+=value.byteLength;
    if(count>photoMaxBytes){await reader.cancel();throw problem(413,'Photo exceeds 3 MB');}
    chunks.push(value);
  }
  return Buffer.concat(chunks,count);
}

export async function resizePhoto(bytes) {
  try {
    const source=sharp(bytes,{limitInputPixels:40000000,failOn:'warning'});
    const info=await source.metadata();
    if(!['jpeg','png','webp'].includes(info.format)||(info.pages||1)!==1)throw Error('Unsupported image');
    const versions=await Promise.all(Object.entries(sizes).map(async ([name,edge])=>[
      name,await source.clone().autoOrient().resize({width:edge,height:edge,fit:'inside',withoutEnlargement:true})
        .webp({quality:name==='thumb'?76:84}).toBuffer({resolveWithObject:true})
    ]));
    return Object.fromEntries(versions);
  } catch {
    throw problem(400,'Choose a valid photo under 40 megapixels');
  }
}

async function removePhoto(sql,storage,listing,photo) {
  await Promise.all(Object.keys(sizes).map(size=>storage.remove(objectKey(listing,photo,size))));
  await sql`DELETE FROM kioski.listing_images WHERE id=${photo} AND listing_id=${listing} AND state='removing'`;
}

export async function uploadListingPhoto(sql,storage,account,request,query) {
  if(!storage)throw problem(503,'Photo uploads are unavailable');
  const listing=id(query.get('listing'));
  const [owned]=await sql`SELECT id FROM kioski.listings WHERE id=${listing} AND seller_id=${account.id}
    AND status IN ('draft','active','paused')`;
  if(!owned)throw problem(404,'Listing unavailable');
  await quota(sql,'listing:photo:'+account.id,36,3600);
  const resized=await resizePhoto(await limitedImage(request));
  const photo=randomUUID();
  // Reclaim old uploads only after locking the listing and checking its committed photo set.
  const expired=await sql`WITH owned AS MATERIALIZED (
    SELECT id,photos FROM kioski.listings WHERE id=${listing} AND seller_id=${account.id} FOR UPDATE
  ) UPDATE kioski.listing_images i SET state='removing' FROM owned
    WHERE i.listing_id=owned.id AND (i.state='removing' OR i.created_at<now()-interval '1 day')
      AND NOT EXISTS (SELECT FROM jsonb_array_elements(owned.photos) p WHERE p->>'id'=i.id::text)
    RETURNING i.id`;
  await Promise.allSettled(expired.map(row=>removePhoto(sql,storage,listing,row.id)));
  const {width,height}=resized.detail.info;
  const [reserved]=await sql`INSERT INTO kioski.listing_images (id,listing_id,slot,width,height)
    SELECT ${photo},l.id,slots.number,${width},${height}
    FROM kioski.listings l CROSS JOIN generate_series(1,12) AS slots(number)
    WHERE l.id=${listing} AND l.seller_id=${account.id} AND l.status IN ('draft','active','paused')
      AND NOT EXISTS (SELECT FROM kioski.listing_images i WHERE i.listing_id=l.id AND i.slot=slots.number)
    ORDER BY slots.number LIMIT 1 ON CONFLICT (listing_id,slot) DO NOTHING RETURNING id`;
  if(!reserved)throw problem(409,'Photo slots are full or busy. Try again later.');
  try {
    const written=await Promise.allSettled(Object.keys(sizes).map(size=>storage.put(objectKey(listing,photo,size),resized[size].data)));
    if(written.some(write=>write.status==='rejected'))throw Error('Upload failed');
    const [ready]=await sql`UPDATE kioski.listing_images SET state='ready'
      WHERE id=${photo} AND state='uploading' RETURNING id`;
    if(!ready)throw Error('Photo unavailable');
  } catch {
    await sql`UPDATE kioski.listing_images SET state='removing' WHERE id=${photo}`;
    await removePhoto(sql,storage,listing,photo).catch(()=>{});
    throw problem(503,'Photo upload failed. Try again.');
  }
  return result({id:photo,width,height},201);
}

export async function readListingPhoto(sql,storage,account,query) {
  if(!storage)throw problem(404,'Photo unavailable');
  const photo=id(query.get('id')),size=query.get('size')||'detail';
  if(!Object.hasOwn(sizes,size))throw problem(404,'Photo unavailable');
  const [row]=await sql`SELECT l.id FROM kioski.listing_images i JOIN kioski.listings l ON l.id=i.listing_id
    WHERE i.id=${photo} AND i.state='ready' AND (
      l.seller_id=${account?.id??null} OR (l.status='active' AND NOT l.moderated AND
        EXISTS (SELECT FROM jsonb_array_elements(l.photos) p WHERE p->>'id'=i.id::text))
    )`;
  if(!row)throw problem(404,'Photo unavailable');
  const stream=await storage.get(objectKey(row.id,photo,size));
  if(!stream)throw problem(404,'Photo unavailable');
  return new Response(stream,{headers:{'content-type':'image/webp','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
}
