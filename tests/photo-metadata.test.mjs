import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import {readListingPhoto, resizePhoto} from '../lib/listing-photos.mjs';
import {createPhotoPinner} from '../lib/photo-ipfs.mjs';
import {isMetadataFreeWebp} from '../lib/photo-webp.mjs';
import {readVendorPhoto} from '../lib/vendor-photo.mjs';

const pixels = {create:{width:120,height:80,channels:4,background:'#c0ffee80'}};
const xmp = '<x:xmpmeta xmlns:x="adobe:ns:meta/">' +
  '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
  '<rdf:Description xmlns:t="urn:kioski:test" t:note="Private note"/></rdf:RDF></x:xmpmeta>';

function taggedPhoto(format) {
  return sharp(pixels).withMetadata({orientation:6}).withExifMerge({
    IFD0:{Make:'Test camera', DateTime:'2022:01:01 01:00:00'},
    IFD3:{GPSLatitudeRef:'N', GPSLatitude:'1/1 2/1 3/1', GPSLongitudeRef:'E', GPSLongitude:'4/1 5/1 6/1'}
  }).withXmp(xmp).withIccProfile('srgb').toFormat(format).toBuffer();
}

function exifTags(exif) {
  const tiff = exif.toString('latin1',0,6) === 'Exif\0\0' ? exif.subarray(6) : exif;
  const littleEndian = tiff.toString('latin1',0,2) === 'II';
  const read = (offset,size) => littleEndian ? tiff.readUIntLE(offset,size) : tiff.readUIntBE(offset,size);
  const tags = offset => new Map(Array.from({length:read(offset,2)},(_,index) => {
    const entry = offset + 2 + index * 12;
    return [read(entry,2),read(entry+8,4)];
  }));
  return {root:tags(read(4,4)), tags};
}

test('JPEG, PNG, and WebP uploads lose embedded metadata while retaining orientation and transparency', async () => {
  for (const format of ['jpeg','png','webp']) {
    const input = await taggedPhoto(format);
    const before = await sharp(input).metadata();
    const {root,tags} = exifTags(before.exif);
    const gps = tags(root.get(0x8825));
    assert(gps.has(2) && gps.has(4), format + ' fixture contains GPS coordinates');
    assert(before.exif.includes(Buffer.from('Test camera')) && root.has(0x0132));
    assert(before.xmp?.includes(Buffer.from('Private note')) && before.icc);

    const listing = await resizePhoto(input);
    const vendor = await resizePhoto(input,{thumb:320});
    for (const {data} of [...Object.values(listing),vendor.thumb]) {
      const after = await sharp(data).metadata();
      assert.deepEqual([after.format,after.width,after.height],['webp',80,120]);
      assert.equal(after.hasAlpha,format !== 'jpeg');
      for (const name of ['exif','iptc','xmp','icc','orientation','comments']) assert.equal(after[name],undefined,name);
      assert(isMetadataFreeWebp(data));
    }
  }
});

test('photo reads and IPFS reject stored metadata and unrecognized WebP chunks', async () => {
  const tagged = await taggedPhoto('webp');
  const clean = await sharp(pixels).webp().toBuffer();
  const extra = Buffer.from('NOTE\x04\x00\x00\x00test','latin1');
  const unknown = Buffer.concat([clean,extra]);
  unknown.writeUInt32LE(unknown.length-8,4);
  const id = '10000000-1000-4000-8000-100000000003';
  const query = new URLSearchParams({id});
  for (const unsafe of [tagged,unknown,clean.subarray(0,clean.length-1)]) {
    assert(!isMetadataFreeWebp(unsafe));
    const encoded = unsafe.toString('base64');
    const findImage = async () => [{image:encoded}];
    await assert.rejects(readListingPhoto(findImage,null,query),{status:404});
    await assert.rejects(readVendorPhoto(findImage,query),{status:404});
    const pin = createPhotoPinner(async () => [{id,thumb:encoded,detail:encoded}],{KIOSKI_IPFS_ADD_TOKEN:'t'.repeat(32)},
      () => assert.fail('Unsafe photo reached the IPFS upload gateway'));
    await pin(id,id,1);
  }
});
