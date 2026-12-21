import { h, recHalf } from './util.js';
import { blobURL, cachedURL } from './store.js';

function placeholder(el) {
  el.querySelector('img')?.remove();
  if (!el.querySelector('.ph')) el.append(h('span', { class: 'ph' }, recHalf(52, 28)));
}
function addImg(el, src, alt = '') {
  const img = h('img', { src, alt, loading: 'lazy', decoding: 'async', draggable: 'false' });
  img.onerror = () => placeholder(el);
  el.append(img);
}
/** Cover-element (vierkant). Gebruikt de lokale blob, anders de link, anders een plaatje. */
export function coverEl(obj = {}, { alt = '', small = false } = {}) {
  const el = h('span', { class: 'cover' });
  setImage(el, obj.coverBlobId, obj.coverUrl, alt, small);
  return el;
}
export const thumbEl = (obj, opts = {}) => coverEl(obj, { ...opts, small: true });
export function setImage(el, blobId, url, alt = '', small = false) {
  if (blobId) {
    const u = cachedURL(blobId, small);
    if (u) addImg(el, u, alt);
    else blobURL(blobId, small).then((u2) => (u2 ? addImg(el, u2, alt) : url ? addImg(el, url, alt) : placeholder(el)));
  } else if (url) addImg(el, url, alt);
  else placeholder(el);
}
export function imgInto(el, blobId, url) {
  if (blobId) {
    const u = cachedURL(blobId);
    if (u) { el.append(h('img', { src: u, alt: '', decoding: 'async' })); return true; }
    blobURL(blobId).then((u2) => u2 && el.prepend(h('img', { src: u2, alt: '', decoding: 'async' })));
    return true;
  }
  if (url) { el.prepend(h('img', { src: url, alt: '', decoding: 'async' })); return true; }
  return false;
}
