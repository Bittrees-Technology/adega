export const photoMaxBytes = 3000000;
export const photoTypes = ['image/jpeg','image/png','image/webp'];
export const ipfsPhotoGateway = 'https://ipfs.nftfactory.org';
export const isPhotoCid = value => typeof value === 'string' && /^b[a-z2-7]{58}$/.test(value);

export function ipfsPhotoUrl(photo,size) {
  const cid = size === 'thumb' ? photo.thumb_cid : photo.detail_cid;
  return isPhotoCid(cid) ? ipfsPhotoGateway + '/ipfs/' + cid : null;
}

export function photoUrl(photo,size='detail') {
  return '/api/listing-photo?' + new URLSearchParams({id:photo.id,size});
}
