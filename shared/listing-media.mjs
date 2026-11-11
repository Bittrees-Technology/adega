export const photoMaxBytes = 3000000;
export const photoTypes = ['image/jpeg','image/png','image/webp'];

export function photoUrl(photo,size='detail') {
  return '/api/listing-photo?' + new URLSearchParams({id:photo.id,size});
}
