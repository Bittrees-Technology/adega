import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {id} from './catalog.mjs';
import {quota} from './accounts.mjs';
import {problem, result} from './http.mjs';
import {isMetadataFreeWebp} from './photo-webp.mjs';
import {photoMaxBytes} from '../shared/listing-media.mjs';

const sizes = {thumb:480,detail:1600};

export async function limitedImage(request) {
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

export async function resizePhoto(bytes, outputSizes = sizes) {
  try {
    const source=sharp(bytes,{limitInputPixels:40000000,failOn:'warning'});
    const info=await source.metadata();
    if(!['jpeg','png','webp'].includes(info.format)||(info.pages||1)!==1)throw Error('Unsupported image');
    const versions=await Promise.all(Object.entries(outputSizes).map(async ([name,edge])=>[
      name,await source.clone().autoOrient().resize({width:edge,height:edge,fit:'inside',withoutEnlargement:true})
        .webp({quality:name==='thumb'?76:84}).toBuffer({resolveWithObject:true})
    ]));
    if (!versions.every(([,version]) => isMetadataFreeWebp(version.data))) throw Error('Unsafe photo output');
    return Object.fromEntries(versions);
  } catch {
    throw problem(400,'Choose a valid photo under 40 megapixels');
  }
}

export async function uploadListingPhoto(sql,account,request,query) {
  const listing=id(query.get('listing'));
  const [owned]=await sql`SELECT id FROM kioski.listings WHERE id=${listing} AND seller_id=${account.id}
    AND status IN ('draft','active','paused')`;
  if(!owned)throw problem(404,'Listing unavailable');
  await quota(sql,'listing:photo:'+account.id,36,3600);
  const resized=await resizePhoto(await limitedImage(request));
  const photo=randomUUID();
  // Reclaim old uploads only after locking the listing and checking its committed photo set.
  await sql`WITH owned AS MATERIALIZED (
    SELECT id,photos FROM kioski.listings WHERE id=${listing} AND seller_id=${account.id} FOR UPDATE
  ) DELETE FROM kioski.listing_images i USING owned
    WHERE i.listing_id=owned.id AND (i.state='removing' OR i.created_at<now()-interval '1 day')
      AND NOT EXISTS (SELECT FROM jsonb_array_elements(owned.photos) p WHERE p->>'id'=i.id::text)`;
  const {width,height}=resized.detail.info;
  const thumbnail=resized.thumb.data.toString('base64'),detail=resized.detail.data.toString('base64');
  const [stored]=await sql`INSERT INTO kioski.listing_images
    (id,listing_id,slot,width,height,state,thumbnail_webp,detail_webp)
    SELECT ${photo},l.id,slots.number,${width},${height},'ready',decode(${thumbnail},'base64'),decode(${detail},'base64')
    FROM kioski.listings l CROSS JOIN generate_series(1,12) AS slots(number)
    WHERE l.id=${listing} AND l.seller_id=${account.id} AND l.status IN ('draft','active','paused')
      AND NOT EXISTS (SELECT FROM kioski.listing_images i WHERE i.listing_id=l.id AND i.slot=slots.number)
    ORDER BY slots.number LIMIT 1 FOR KEY SHARE OF l
    ON CONFLICT (listing_id,slot) DO NOTHING RETURNING id`;
  if(!stored)throw problem(409,'Photo slots are full or busy. Try again later.');
  return result({id:photo,width,height},201);
}

export async function readListingPhoto(sql,account,query,reviewExpiresAt=null) {
  const photo=id(query.get('id')),size=query.get('size')||'detail';
  if(!Object.hasOwn(sizes,size))throw problem(404,'Photo unavailable');
  const [row]=await sql`SELECT encode(CASE WHEN ${size}='thumb' THEN i.thumbnail_webp ELSE i.detail_webp END,'base64') AS image
    FROM kioski.listing_images i JOIN kioski.listings l ON l.id=i.listing_id
    WHERE i.id=${photo} AND i.state='ready' AND (
      (${reviewExpiresAt}::bigint IS NULL AND l.seller_id=${account?.id??null}) OR (
        EXISTS (SELECT FROM jsonb_array_elements(l.photos) p WHERE p->>'id'=i.id::text)
        AND ((${reviewExpiresAt}::bigint IS NULL AND l.status='active' AND NOT l.moderated) OR
          (l.pending_flag=${reviewExpiresAt===null?null:id(query.get('report'))} AND
            clock_timestamp()<to_timestamp(${reviewExpiresAt}::bigint/1000.0)))
      )
    )`;
  if(!row?.image)throw problem(404,'Photo unavailable');
  const image = Buffer.from(row.image,'base64');
  if (!isMetadataFreeWebp(image)) throw problem(404,'Photo unavailable');
  return new Response(image,{headers:{'content-type':'image/webp','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
}
