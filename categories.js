// Manage packing categories: add, rename, reorder and delete.
// Renaming or deleting updates every item that uses the category in the
// Library, in templates and in every trip.
import { S, ctx, h, lc, toast, btn, iconBtn, textInput, openSheet, menuSheet } from './ui.js';
import { icon, categoryIcon, catColor } from './icons.js';

const st = () => ctx.store;

async function recategorize(from, to) {
  const items = S.items.filter((i) => i.category === from);
  if (items.length) st().updateMany('items', items.map((i) => ({ id: i.id, data: { category: to } })));
  for (const t of S.templates) {
    if ((t.entries || []).some((e) => e.category === from)) {
      st().update(`templates/${t.id}`, { entries: t.entries.map((e) => (e.category === from ? { ...e, category: to } : e)) });
    }
  }
  let n = items.length;
  for (const trip of S.trips) {
    const entries = trip.id === S.t.id && S.t.loaded.entries ? S.t.entries : await st().get(`trips/${trip.id}/entries`);
    const hit = entries.filter((e) => e.category === from);
    if (hit.length) st().updateMany(`trips/${trip.id}/entries`, hit.map((e) => ({ id: e.id, data: { category: to } })));
    n += hit.length;
  }
  return n;
}

export function categoriesSheet() {
  let cats = [...S.settings.categories];
  const save = () => st().update('meta/settings', { categories: cats });
  const list = h('div', { class: 'cat-list' });
  const usage = (c) => S.items.filter((i) => i.category === c).length + S.t.entries.filter((e) => e.category === c).length;

  const draw = () => list.replaceChildren(...cats.map((c, i) => {
    const input = h('input', { type: 'text', value: c, 'aria-label': `Rename ${c}` });
    input.addEventListener('change', async () => {
      const next = input.value.trim();
      if (!next || next === c) { input.value = c; return; }
      if (cats.some((x) => lc(x) === lc(next))) { toast(`“${next}” already exists.`); input.value = c; return; }
      cats[i] = next;
      save();
      draw();
      const n = await recategorize(c, next);
      toast(`Renamed to ${next}${n ? ` · ${n} items updated` : ''}`);
    });
    const move = (d) => { const j = i + d; if (j < 0 || j >= cats.length) return; [cats[i], cats[j]] = [cats[j], cats[i]]; save(); draw(); };
    const del = () => {
      const others = cats.filter((x) => x !== c);
      const finish = async (target) => {
        cats = others;
        save();
        draw();
        const n = target ? await recategorize(c, target) : 0;
        toast(n ? `Deleted ${c} · ${n} items moved to ${target}` : `Deleted ${c}`);
      };
      if (!usage(c)) { if (confirm(`Delete the “${c}” category?`)) finish(null); return; }
      if (!others.length) { toast('Add another category first.'); return; }
      menuSheet(`Move items from “${c}” to…`, others.map((o) => [o, () => finish(o), false, categoryIcon(o)]));
    };
    return h('div', { class: 'cat-row' },
      h('span', { class: 'cat-ic', style: `--c:${catColor(c)}` }, icon(categoryIcon(c))),
      input,
      h('span', { class: 'muted small cat-count', text: String(usage(c) || '') }),
      iconBtn('up', 'Move up', () => move(-1), 'small'),
      iconBtn('down', 'Move down', () => move(1), 'small'),
      iconBtn('trash', `Delete ${c}`, del, 'small'));
  }));

  const newCat = textInput('', 'New category, e.g. Climbing Gear');
  const add = () => {
    const n = newCat.value.trim();
    if (!n) return;
    if (cats.some((x) => lc(x) === lc(n))) { toast(`“${n}” already exists.`); return; }
    cats.push(n);
    save();
    newCat.value = '';
    draw();
    toast(`Added ${n}`);
  };
  newCat.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
  draw();
  openSheet('Categories', [
    h('p', { class: 'hint', text: 'Rename a category by editing its name. Order here is the order on your lists. Renaming or deleting updates the items in your Library, templates and trips.' }),
    list,
    h('div', { class: 'add-line' }, newCat, btn('Add', add, 'primary', 'plus')),
  ]);
}
