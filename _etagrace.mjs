import { get, put, del } from '@vercel/blob';

const PATH = 'tmp/etag-race.json';
const opts = {
  access: 'private',
  addRandomSuffix: false,
  contentType: 'application/json',
  cacheControlMaxAge: 0,
};

async function readEtag(label) {
  const r = await get(PATH, { access: 'private', useCache: false });
  console.log(label, 'get etag', r?.blob?.etag, 'v', r ? JSON.parse(await new Response(r.stream).text()).v : null);
  return r?.blob?.etag;
}

await del(PATH).catch(() => {});
let etag = (await put(PATH, JSON.stringify({ v: 1 }), { ...opts, allowOverwrite: true })).etag;
etag = (await put(PATH, JSON.stringify({ v: 2 }), { ...opts, ifMatch: etag })).etag;
console.log('after v2 write etag', etag);

for (let i = 1; i <= 4; i += 1) {
  try {
    etag = (await put(PATH, JSON.stringify({ v: 2 + i }), { ...opts, ifMatch: etag })).etag;
    console.log(`immediate write v${2 + i} OK`);
  } catch (e) {
    console.log(`immediate write v${2 + i} FAILED:`, e.name);
    const fresh = await readEtag('  fresh read');
    if (fresh) etag = fresh;
  }
  await readEtag('  after write');
}

await del(PATH);
console.log('done');
