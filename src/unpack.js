// A worker that turns a set of pictures into the bare pixels of one layered texture, away from the page, which is busy
// building the island meanwhile. (surface.js, which does it itself where this cannot.)
import { grab, written } from './keep.js';

self.onmessage = async ({ data: { urls, size } }) => {
  try {
    const out = new Uint8Array(size * size * 4 * urls.length), x = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true }), tell = (want, got) => self.postMessage({ more: [want, got] });
    const imgs = await Promise.all(urls.map(async (u) => createImageBitmap(new Blob([await grab(u, { tell })], { type: 'image/webp' }))));
    imgs.forEach((im, i) => {
      x.setTransform(1, 0, 0, -1, 0, size); x.drawImage(im, 0, 0, size, size); im.close(); // (upside down: a texture's rows run upward)
      out.set(x.getImageData(0, 0, size, size).data, i * size * size * 4);
    });
    await written(); self.postMessage({ out }, [out.buffer]);
  } catch (e) { self.postMessage({ error: String(e) }); }
};