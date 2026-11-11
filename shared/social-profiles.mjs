export const socialProfiles = {
  facebook: {label:'Facebook',field:'Facebook profile or page',placeholder:'facebook.com/yourshop',
    host:'www.facebook.com', hosts:['facebook.com','www.facebook.com','m.facebook.com'],
    username:/^[a-z\d][a-z\d.]{0,49}$/i,
    reserved:['groups','marketplace','events','watch','reel','reels','share','sharer','login','help','pages','people','settings','messages']},
  instagram: {label:'Instagram',field:'Instagram profile',placeholder:'@yourshop',
    host:'www.instagram.com',hosts:['instagram.com','www.instagram.com'],
    username:/^[a-z\d_](?:[a-z\d_.]{0,28}[a-z\d_])?$/i,
    reserved:['accounts','direct','explore','reel','reels','p','stories','tv','about']},
  twitter: {label:'X (Twitter)',field:'X (Twitter) profile',placeholder:'@yourshop',
    host:'x.com',hosts:['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'],
    username:/^[a-z\d_]{1,15}$/i,
    reserved:['home','i','intent','share','search','explore','settings','messages','notifications','compose','login','signup']}
};

export const manualVerificationChannels = ['wechat',...Object.keys(socialProfiles)];

export function socialProfileLink(channel,value) {
  const profile = Object.hasOwn(socialProfiles,channel) ? socialProfiles[channel] : null;
  if (!profile || typeof value!=='string' || !value.trim()) return null;
  let name = value.trim();
  if (/^(?:https:\/\/|[\w.]+\.[a-z]+\/)/i.test(name)) {
    let url;
    try { url = new URL(name.includes('://') ? name : 'https://'+name); } catch { return null; }
    if (url.protocol!=='https:' || !profile.hosts.includes(url.hostname) ||
        url.username || url.password || url.port) return null;
    if (channel==='facebook') {
      const personId = /^\/(?:people|pages)\/[^/]+\/(\d{1,24})\/?$/.exec(url.pathname)?.[1];
      const id = url.pathname==='/profile.php' && url.searchParams.getAll('id').length===1 ?
        url.searchParams.get('id') : personId;
      if (id && /^\d{1,24}$/.test(id)) return 'https://'+profile.host+'/profile.php?id='+id;
    }
    name = /^\/([^/]+)\/?$/.exec(url.pathname)?.[1] || '';
  } else {
    name = name.replace(/^@/,'');
  }
  name = name.toLowerCase();
  if (!profile.username.test(name) || name.endsWith('.') || name.includes('..') || profile.reserved.includes(name)) return null;
  return 'https://'+profile.host+'/'+name;
}
