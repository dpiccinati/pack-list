const base = 'http://127.0.0.1:8080/v1/projects/demo-pack/databases/(default)/documents';
const val = (v) => Array.isArray(v) ? { arrayValue: { values: v.map(val) } }
  : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v }
  : v && typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } }
  : v === null ? { nullValue: null } : { stringValue: String(v) };
async function put(path, data) {
  const r = await fetch(`${base}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, val(v)])) }) });
  if (!r.ok) console.log(path, r.status, await r.text());
}
(async () => {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/demo-pack/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/demo-pack/accounts`, { method: 'DELETE' });
  await put('households/family/meta/settings', { people: [{ name: 'David', kind: 'adult' }, { name: 'Regan', kind: 'adult' }, { name: 'Max', kind: 'kid' }, { name: 'Kyle Fox', kind: 'adult' }], categories: ['Clothing', 'Backpacking Gear'], tripTypes: ['Backpacking'] });
  await put('households/family/items/i1', { name: 'Headlamp', category: 'Backpacking Gear', who: 'each', tripTypes: ['Backpacking'] });
  await put('households/family/items/i2', { name: 'Quilt', category: 'Backpacking Gear', who: 'each', tripTypes: ['Backpacking'] });
  await put('households/family/trips/jmt', { name: 'JMT', tripTypes: ['Backpacking'], travelers: ['David', 'Kyle Fox'], createdAt: 1 });
  for (let i = 0; i < 5; i++) await put(`households/family/trips/jmt/entries/e${i}`, { name: 'Item ' + i, category: 'Backpacking Gear', person: i % 2 ? 'David' : 'Shared', status: 'pack' });
  await put('households/family/trips/jmt/notes/n1', { title: 'Permit', body: 'Permit #123' });
  console.log('seeded');
})();
