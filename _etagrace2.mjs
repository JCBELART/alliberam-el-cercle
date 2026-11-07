import { get, put, del } from '@vercel/blob';

const PATH = 'tmp/etag-race2.json';
const write = (body, extra = {}) =>
  put(PATH, JSON.stringify(body), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 0,
    ...extra,
  });

const read = async () => {
  const r = await get(PATH, { access: 'private', useCache: false });
  return { etag: r?.blob?.etag, body: r ? JSON.parse(await new Response(r.stream).text()) : null };
};

await del(PATH).catch(() => {});
await write({ v: 1, emailError: undefined });
const stored = await read();
console.log('read1', stored.etag, stored.body.v);

try {
  const w = await write({ v: 2 }, { ifMatch: stored.etag });
  console.log('write with ifMatch+allowOverwrite OK', w.etag);
} catch (e) {
  console.log('write with ifMatch+allowOverwrite FAILED', e.name, e.message);
}

const after = await read();
console.log('read2', after.etag, after.body.v);
await del(PATH);
