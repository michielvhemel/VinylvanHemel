import { h, recHalf } from './util.js';
import { blobURL, cachedURL, thumbURL } from './store.js';

function placeholder(el) {
  el.querySelector('img')?.remove();
  if (!el.querySelector('.ph')) el.append(h('span', { class: 'ph' }, recHalf(52, 28)));
}
function addImg(el, src, alt = '') {
  const img = h('img', { src, alt, loading: 'lazy', decoding: 'async', draggable: 'false' });
  img.onerror = () => placeholder(el);
  el.append(img);
}
/** Cover-element (vierkant). Gebruikt de lokale blob, anders de link, anders een plaatje. `size`: zie store.js. */
export function coverEl(obj = {}, { alt = '', size = false } = {}) {
  const el = h('span', { class: 'cover' });
  setImage(el, obj.coverBlobId, obj.coverUrl, alt, size);
  return el;
}
export const thumbEl = (obj, opts = {}) => coverEl(obj, { ...opts, size: true });
export function setImage(el, blobId, url, alt = '', size = false) {
  if (blobId) {
    const u = cachedURL(blobId, size);
    if (u) addImg(el, u, alt);
    else (size === true ? thumbURL(blobId) : blobURL(blobId, size)).then((u2) => (u2 ? addImg(el, u2, alt) : url ? addImg(el, url, alt) : placeholder(el)));
  } else if (url) addImg(el, url, alt);
  else placeholder(el);
}
export function imgInto(el, blobId, url, size = false) {
  if (blobId) {
    const u = cachedURL(blobId, size);
    if (u) { el.append(h('img', { src: u, alt: '', decoding: 'async' })); return true; }
    blobURL(blobId, size).then((u2) => u2 && el.prepend(h('img', { src: u2, alt: '', decoding: 'async' })));
    return true;
  }
  if (url) { el.prepend(h('img', { src: url, alt: '', decoding: 'async' })); return true; }
  return false;
}
