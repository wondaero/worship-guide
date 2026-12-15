import type { StudioDoc, StudioEl, StudioPage } from './types';

const DB_NAME = 'antigravity-bulletin-studio';
const DB_VERSION = 2;
const STATE_STORE = 'state';
const IMAGE_STORE = 'images';
const DOC_KEY = 'current-doc';
const IMG_PREFIX = 'idb-img://';

/** Returns true only when src is a real renderable URL/data URI (not an unresolved idb-img:// placeholder). */
export function isRenderableImage(src?: string): src is string {
  return !!src && !src.startsWith(IMG_PREFIX);
}

/** In-memory bidirectional cache for instant sync access without re-reading IndexedDB */
const idToSrc = new Map<string, string>();
const srcToId = new Map<string, string>();
let idCounter = 0;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STATE_STORE)) {
        db.createObjectStore(STATE_STORE);
      }
      if (!db.objectStoreNames.contains(IMAGE_STORE)) {
        db.createObjectStore(IMAGE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function isHeavyImageDataUrl(val: string | undefined): val is string {
  if (!val) return false;
  // Store uploaded/raster images (and large data URLs > 2KB) in IndexedDB images store
  return val.startsWith('data:image/') && val.length > 2048;
}

function registerImageId(src: string): { ref: string; isNew: boolean; id: string } {
  const existing = srcToId.get(src);
  if (existing) return { ref: `${IMG_PREFIX}${existing}`, isNew: false, id: existing };
  const id = `img-${Date.now().toString(36)}-${(++idCounter).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  idToSrc.set(id, src);
  srcToId.set(src, id);
  return { ref: `${IMG_PREFIX}${id}`, isNew: true, id };
}

function walkEls(els: StudioEl[], mapSrc: (s: string | undefined) => string | undefined): StudioEl[] {
  return els.map((el) => {
    let next = el;
    if (el.src) {
      const mapped = mapSrc(el.src);
      if (mapped !== el.src) next = { ...next, src: mapped };
    }
    if (el.children) {
      const nextKids = walkEls(el.children, mapSrc);
      if (nextKids !== el.children) next = { ...next, children: nextKids };
    }
    return next;
  });
}

function walkPages(pages: StudioPage[], mapSrc: (s: string | undefined) => string | undefined): StudioPage[] {
  return pages.map((p) => {
    const nextBg = p.bgImage ? mapSrc(p.bgImage) : p.bgImage;
    const nextEls = walkEls(p.elements, mapSrc);
    if (nextBg === p.bgImage && nextEls === p.elements) return p;
    return { ...p, bgImage: nextBg, elements: nextEls };
  });
}

/**
 * Replaces heavy base64 image strings in the doc with lightweight `idb-img://<id>` refs
 * and returns the list of newly registered binary blobs to write to IndexedDB `images`.
 */
export function dehydrateDocImages(doc: StudioDoc): {
  slim: StudioDoc;
  newImages: Array<{ id: string; src: string }>;
} {
  const newImages: Array<{ id: string; src: string }> = [];
  const replace = (val: string | undefined): string | undefined => {
    if (!isHeavyImageDataUrl(val)) return val;
    const reg = registerImageId(val);
    if (reg.isNew) newImages.push({ id: reg.id, src: val });
    return reg.ref;
  };

  const slim: StudioDoc = {
    ...doc,
    pages: walkPages(doc.pages, replace),
    uploads: doc.uploads.map((u) => {
      const ref = replace(u.src);
      return ref === u.src ? u : { ...u, src: ref || u.src };
    }),
    customTemplates: doc.customTemplates?.map((ct) => ({
      ...ct,
      pages: walkPages(ct.pages, replace),
    })),
    designSnapshots: doc.designSnapshots
      ? Object.fromEntries(
          Object.entries(doc.designSnapshots).map(([k, snap]) => [
            k,
            { ...snap, pages: walkPages(snap.pages, replace) },
          ]),
        )
      : undefined,
  };
  return { slim, newImages };
}

/** Restores `idb-img://<id>` references back to data URLs from IndexedDB `images` store. */
export async function hydrateDocImages(doc: StudioDoc): Promise<StudioDoc> {
  const neededIds = new Set<string>();
  const collect = (val: string | undefined): string | undefined => {
    if (val?.startsWith(IMG_PREFIX)) {
      const id = val.slice(IMG_PREFIX.length);
      if (!idToSrc.has(id)) neededIds.add(id);
    }
    return val;
  };

  walkPages(doc.pages, collect);
  doc.uploads.forEach((u) => collect(u.src));
  doc.customTemplates?.forEach((ct) => walkPages(ct.pages, collect));
  if (doc.designSnapshots) {
    Object.values(doc.designSnapshots).forEach((snap) => walkPages(snap.pages, collect));
  }

  if (neededIds.size > 0) {
    try {
      const db = await openDb();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IMAGE_STORE, 'readonly');
        const store = tx.objectStore(IMAGE_STORE);
        for (const id of neededIds) {
          const req = store.get(id);
          req.onsuccess = () => {
            const val = req.result as string | undefined;
            if (val) {
              idToSrc.set(id, val);
              srcToId.set(val, id);
            }
          };
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      });
    } catch {
      // ignore read errors
    }
  }

  const resolveRef = (val: string | undefined): string | undefined => {
    if (!val?.startsWith(IMG_PREFIX)) return val;
    const id = val.slice(IMG_PREFIX.length);
    return idToSrc.get(id) ?? '';
  };

  return {
    ...doc,
    pages: walkPages(doc.pages, resolveRef),
    uploads: doc.uploads
      .map((u) => ({ ...u, src: resolveRef(u.src) ?? '' }))
      .filter((u) => !!u.src),
    customTemplates: doc.customTemplates?.map((ct) => ({
      ...ct,
      pages: walkPages(ct.pages, resolveRef),
    })),
    designSnapshots: doc.designSnapshots
      ? Object.fromEntries(
          Object.entries(doc.designSnapshots).map(([k, snap]) => [
            k,
            { ...snap, pages: walkPages(snap.pages, resolveRef) },
          ]),
        )
      : undefined,
  };
}

export async function idbSaveDocWithImages(
  slim: StudioDoc,
  newImages: Array<{ id: string; src: string }>,
): Promise<boolean> {
  try {
    const db = await openDb();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction([STATE_STORE, IMAGE_STORE], 'readwrite');
      const imgStore = tx.objectStore(IMAGE_STORE);
      for (const item of newImages) {
        imgStore.put(item.src, item.id);
      }
      tx.objectStore(STATE_STORE).put(slim, DOC_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    return false;
  }
}

export async function idbLoadDoc(): Promise<StudioDoc | null> {
  try {
    const db = await openDb();
    const raw = await new Promise<StudioDoc | null>((resolve, reject) => {
      const tx = db.transaction(STATE_STORE, 'readonly');
      const req = tx.objectStore(STATE_STORE).get(DOC_KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as StudioDoc | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
    if (!raw) return null;
    return await hydrateDocImages(raw);
  } catch {
    return null;
  }
}

/** Computes lightweight storage usage stats (metadata JSON bytes + cached image bytes) */
export function getMemoryImageBytes(): number {
  let total = 0;
  for (const src of idToSrc.values()) {
    total += src.length;
  }
  return total;
}

export async function getStorageSummary(docJsonBytes: number): Promise<{
  label: string;
  totalBytes: number;
  imageCount: number;
}> {
  let imageBytes = getMemoryImageBytes();
  let imageCount = idToSrc.size;

  // Prefer actual IndexedDB image store count/size if available
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IMAGE_STORE, 'readonly');
      const req = tx.objectStore(IMAGE_STORE).getAll();
      req.onsuccess = () => {
        const all = (req.result as string[]) || [];
        imageCount = all.length;
        imageBytes = all.reduce((acc, s) => acc + (typeof s === 'string' ? s.length : 0), 0);
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // use memory fallback
  }

  const totalBytes = docJsonBytes + imageBytes;
  const label =
    totalBytes >= 1024 * 1024
      ? `${(totalBytes / (1024 * 1024)).toFixed(1)}MB`
      : `${Math.max(1, Math.round(totalBytes / 1024))}KB`;
  return { label, totalBytes, imageCount };
}
