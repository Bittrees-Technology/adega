import {randomUUID} from 'node:crypto';
import {quota} from './accounts.mjs';
import {id} from './catalog.mjs';
import {problem, result} from './http.mjs';
import {limitedImage, resizePhoto} from './listing-photos.mjs';
import {isMetadataFreeWebp} from './photo-webp.mjs';

export async function readVendorPhoto(sql, query) {
  const photo = id(query.get('id'));
  const [row] = await sql`SELECT encode(vendor_photo_webp, 'base64') AS image FROM kioski.accounts
    WHERE vendor_photo_id=${photo} AND seller_name IS NOT NULL`;
  if (!row?.image) throw problem(404, 'Photo unavailable');
  const image = Buffer.from(row.image, 'base64');
  if (!isMetadataFreeWebp(image)) throw problem(404, 'Photo unavailable');
  return new Response(image, {
    headers: {'content-type':'image/webp', 'cache-control':'private, no-store', 'x-content-type-options':'nosniff'}
  });
}

export async function updateVendorPhoto(sql, account, request, remove) {
  if (!account.seller_name) throw problem(403, 'Create a seller profile first');
  await quota(sql, 'vendor:photo:' + account.id, 12, 3600);
  let photo = null, image = null;
  if (!remove) {
    const {thumb} = await resizePhoto(await limitedImage(request), {thumb:320});
    photo = randomUUID();
    image = thumb.data.toString('base64');
  }
  const [row] = await sql`UPDATE kioski.accounts
    SET vendor_photo_id=${photo},vendor_photo_webp=decode(${image},'base64')
    WHERE id=${account.id} AND seller_name IS NOT NULL RETURNING vendor_photo_id AS photo_id`;
  if (!row) throw problem(404, 'Vendor unavailable.');
  return result(row);
}
