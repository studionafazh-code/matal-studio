// The studio's control panel: every restaurant, every client, and the notices sent to them.
import { BASE, API } from './base.js';
import { el } from './render.js';
import { ask } from './ui.js';
import { db } from './auth.js';
import { NAME } from './kefak-config.js';
import { nameOf } from './places.js';

export const KIND = { info: 'إشعار', alert: 'تنبيه', statement: 'بيان', warning: 'إنذار', system: 'من الإدارة' };
export const when = d => d ? new Date(d).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }) : 'لسه';
const field = (label, input, hint) => el('label', { class: 'field' }, el('span', {}, label), input, hint && el('small', {}, hint));
const chip = (t, k = '') => el('span', { class: 'chip ' + k }, t);
const reasonBox = () => el('textarea', { class: 'in', maxlength: 300, rows: 3, placeholder: 'مثلًا: بيانات المطعم مش حقيقية' });
let to = ''; // the client a notice is being written to

export async function adminPage({ app, tab, call, toast, go, count, reload }) {
  const box = el('div');
  app.replaceChildren(el('div', { class: 'head' }, el('div', {}, el('h1', {}, 'لوحة التحكم'), el('p', { class: 'muted' }, 'أي حاجة تغيّرها لعميل هنا بيوصله بيها إشعار.'))),
    el('nav', { class: 'tabs', 'aria-label': 'أقسام لوحة التحكم' }, [['', 'المطاعم'], ['clients', 'العملاء'], ['notices', 'الإشعارات'], ['kefak', NAME]].map(([k, n]) => el('a', { href: '#/all' + (k && '/' + k), 'aria-current': k === tab ? 'page' : null }, n))), box);
  box.replaceChildren(el('p', { class: 'load' }, 'بنجيب البيانات…'));
  let d; try { d = await call(tab === 'kefak' ? 'admin_kefak' : 'admin_panel'); } catch (e) { return box.replaceChildren(el('p', { class: 'note' }, e.message)); }
  const redo = async msg => { toast(msg); await reload(); };
  const act = (label, fn, cls = '') => el('button', { class: 'txt ' + cls, type: 'button', onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await fn(); } catch (x) { toast(x.message); } finally { b.disabled = false; } } }, label);
  const list = (rows, keys, heads, row, hint) => {
    const body = el('tbody'), total = el('h2'), q = el('input', { class: 'in', type: 'search', placeholder: hint, 'aria-label': 'ابحث', oninput: () => draw() });
    const draw = () => { const f = rows.filter(x => keys.map(k => x[k]).join(' ').toLowerCase().includes(q.value.trim().toLowerCase())); total.textContent = `العدد: ${f.length}`; body.replaceChildren(...f.map(x => { const t = row(x); [...t.cells].forEach((c, i) => { c.dataset.l = heads[i]; }); return t; })); };
    draw();
    return el('div', { class: 'panel' }, total, el('div', { style: 'margin:1rem 0' }, q), el('div', { class: 'adm' }, el('table', {}, el('thead', {}, el('tr', {}, heads.map(t => el('th', {}, t)))), body)));
  };

  const restaurants = () => list(d.restaurants, ['name', 'email', 'phone', 'slug'], ['المطعم', 'صاحبه', 'واتساب', 'الأصناف', 'اتسجل', 'الحالة', 'التحكم'], x => el('tr', { class: x.mine ? 'mine' : '' },
    el('td', {}, el('a', { href: BASE + '/m/' + x.slug, target: '_blank' }, x.name), x.mine && chip('مطعمك إنت', 'me')),
    el('td', {}, x.mine ? 'إنت' : x.email), el('td', {}, x.phone ? el('a', { href: 'https://wa.me/' + x.phone, target: '_blank', rel: 'noopener', dir: 'ltr' }, '+' + x.phone) : 'مش مكتوب'), el('td', {}, x.item_count), el('td', {}, when(x.created_at)),
    el('td', {}, x.banned ? chip('صاحبه محظور', 'bad') : x.status === 'active' ? 'شغال' : chip('متوقف', 'bad')),
    el('td', {},
      act(x.status === 'active' ? 'وقّفه' : 'شغّله', async () => {
        const off = x.status === 'active', why = reasonBox();
        if (off && !await ask({ title: `توقف منيو «${x.name}»؟`, text: [x.mine && 'خد بالك: ده مطعمك إنت.', 'الزباين مش هيشوفوه لحد ما تشغّله تاني.'], fields: x.mine ? [] : [field('السبب (اختياري، وهيوصل لصاحبه)', why)], yes: 'وقّف المنيو', keep: true })) return;
        await call('admin_set_status', { p_id: x.id, p_status: off ? 'suspended' : 'active', p_reason: why.value }); await redo(off ? `«${x.name}» اتوقف` : `«${x.name}» رجع يشتغل`);
      }),
      act('امسحه', async () => {
        const why = reasonBox();
        if (!await ask({ title: `تمسح مطعم «${x.name}»؟`, yes: 'امسح المطعم', no: 'سيبه', keep: true, fields: x.mine ? [] : [field('السبب (اختياري، وهيوصل لصاحبه)', why)],
          text: [x.mine ? 'خد بالك: ده مطعمك إنت.' : el('span', {}, 'ده مطعم ', el('bdi', {}, x.email), '. هيظهرله عنده إن الإدارة مسحته.'), `${x.item_count ? `المنيو فيه ${count(x.item_count)}. ` : ''}تقدر ترجّعه خلال 7 أيام من هنا، وبعدها بيتمسح نهائي. أي QR مطبوع هيقف.`] })) return;
        await call('delete_restaurant', { p_id: x.id, p_reason: why.value }); await redo(`«${x.name}» اتمسح`);
      }, 'bad'))), 'اسم، إيميل، أو تليفون');

  const bin = () => d.trash?.length > 0 && el('div', { class: 'panel acc', style: 'margin-top:1.2rem' }, el('h2', {}, 'اتمسحوا آخر 7 أيام'), el('ul', { class: 'errs' }, d.trash.map(x => el('li', {}, el('b', {}, x.name), ' ', el('bdi', {}, x.email), `، بيتمسح نهائي ${when(x.until)} `, act('رجّعه', async () => { await call('restore_restaurant', { p_id: x.id }); await redo(`«${x.name}» رجع`); })))));
  const clients = () => list(d.clients, ['email'], ['العميل', 'المطاعم', 'أكواد الدخول', 'سجّل', 'آخر دخول', 'التحكم'], x => el('tr', { class: x.mine ? 'mine' : '' },
    el('td', {}, x.email, x.mine ? chip('إنت', 'me') : x.admin && chip('أدمن', 'me'), x.banned && chip('محظور', 'bad')),
    el('td', {}, `${x.restaurants} من ${x.max_restaurants}`), el('td', {}, x.admin ? '10 كل نص ساعة' : `${x.max_codes} في الساعة`), el('td', {}, when(x.created_at)), el('td', {}, when(x.last_sign_in_at)),
    el('td', {},
      !x.mine && act('ابعتله', () => { to = x.email; go('#/all/notices'); }),
      act('غيّر الحدود', async () => {
        const r = el('input', { class: 'in', type: 'number', min: 0, max: 50, required: true, value: x.max_restaurants }), k = el('input', { class: 'in', type: 'number', min: 1, max: 20, required: true, value: x.max_codes });
        if (!await ask({ title: 'حدود الحساب', text: [el('bdi', {}, x.email), !x.mine && 'لو غيّرت رقم، هيوصله إشعار بالقديم والجديد.'], fields: [field('أقصى عدد مطاعم', r, 'لو أقل من اللي عنده، مطاعمه هتفضل بس مش هيضيف جديد.'), !x.admin && field('أكواد الدخول في الساعة', k)].filter(Boolean), yes: 'احفظ الحدود', no: 'إلغاء' })) return;
        await call('admin_set_limits', { p_email: x.email, p_restaurants: +r.value, p_codes: +k.value }); await redo('الحدود اتغيّرت');
      }),
      !x.admin && (x.banned
        ? act('شيل الحظر', async () => { if (!await ask({ title: 'تشيل الحظر؟', text: [el('bdi', {}, x.email), x.reason && `سبب الحظر كان: ${x.reason}`, 'هيقدر يدخل، ومطاعمه هتظهر للزباين تاني.'], yes: 'شيل الحظر' })) return; await call('admin_unban', { p_email: x.email }); await redo('الحظر اتشال'); })
        : act('احظره', async () => {
          const why = reasonBox();
          if (!await ask({ title: 'تحظر العميل ده؟', text: [el('bdi', {}, x.email), 'مش هيقدر يدخل ولا يعدّل حاجة، وكل منيوهاته هتختفي من عند الزباين. مفيش حاجة بتتمسح، وتقدر تشيل الحظر في أي وقت.'], fields: [field('السبب (اختياري، وهيشوفه لما يدخل)', why)], yes: 'احظره', no: 'سيبه', keep: true })) return;
          await call('admin_ban', { p_email: x.email, p_reason: why.value }); await redo('العميل اتحظر');
        }, 'bad')))), 'إيميل العميل');

  const notices = () => {
    const who = el('select', { class: 'in' }, el('option', { value: '' }, 'كل العملاء'), d.clients.filter(x => !x.mine).map(x => el('option', { value: x.email }, x.email))); who.value = to; to = '';
    const kind = el('select', { class: 'in' }, ['info', 'alert', 'statement', 'warning'].map(k => el('option', { value: k }, KIND[k])));
    const title = el('input', { class: 'in', required: true, maxlength: 80, placeholder: 'مثلًا: حدّث رقم تليفونك' }), body = el('textarea', { class: 'in', maxlength: 600, rows: 4 }), msg = el('p', { class: 'msg', role: 'alert' }), btn = el('button', { class: 'btn' }, 'ابعت');
    return [el('form', { class: 'panel send', onsubmit: async e => {
      e.preventDefault(); msg.textContent = '';
      if (!who.value && !await ask({ title: `تبعت ${KIND[kind.value]} لكل العملاء؟`, text: `«${title.value}» هيظهر لكل واحد عنده حساب دلوقتي.`, yes: 'ابعت للكل', no: 'رجوع' })) return;
      btn.disabled = true;
      try { await call('admin_notify', { p_email: who.value || null, p_kind: kind.value, p_title: title.value, p_body: body.value }); await redo('اتبعت'); } catch (x) { msg.textContent = x.message; btn.disabled = false; }
    } }, el('h2', {}, 'ابعت للعملاء'), el('div', { class: 'two' }, field('لمين؟', who), field('النوع', kind)), field('العنوان', title), field('الكلام (اختياري)', body), msg, el('div', {}, btn)),
    el('h2', { class: 'sent-h' }, 'اللي بعته'), d.sent.length ? el('div', { class: 'notes' }, d.sent.map(n => noteCard(n, [el('p', { class: 'muted' }, 'إلى: ', n.email ? el('bdi', {}, n.email) : 'كل العملاء', `، ${n.reads ? `شافه ${n.reads}` : 'لسه محدش شافه'}`),
      act('اسحبه', async () => { if (!await ask({ title: 'تسحب الرسالة دي؟', text: 'هتختفي من عند العملاء.', yes: 'اسحبها', keep: true })) return; await call('admin_unsend', { p_id: n.id }); await redo('الرسالة اتسحبت'); })]))) : el('p', { class: 'muted' }, 'لسه ما بعتش حاجة.')];
  };
  const kefak = () => {
    const keys = el('div', { class: 'keys' }), btn = el('button', { class: 'btn line', type: 'button', onclick: async () => {
      btn.disabled = true; keys.textContent = 'بنجرّب المفاتيح…';
      try { const { data } = await (await db()).auth.getSession(), j = await (await fetch(API + '/api/ai-check', { method: 'POST', headers: { authorization: 'Bearer ' + data.session?.access_token } })).json(); keys.replaceChildren(...(j.keys?.length ? j.keys.map(k => el('p', {}, chip(k.ok ? 'شغال' : k.code === 429 ? 'خلص حده دلوقتي' : 'مش شغال', k.ok ? 'me' : 'bad'), ` مفتاح ${k.n}، ${k.provider}${k.ok ? `، رد في ${(k.ms / 1000).toFixed(1)} ثانية` : ` (${k.code})`}`)) : ['مفيش مفاتيح على السيرفر.'])); }
      catch { keys.textContent = 'ما عرفناش نجرّبهم. جرّب تاني.'; } btn.disabled = false; } }, 'جرّب مفاتيح الذكاء الاصطناعي');
    const noPlace = d.restaurants.filter(x => !x.zone);
    return [el('div', { class: 'panel acc' }, el('h2', {}, d.on ? `${NAME} شغالة` : `${NAME} مقفولة`), el('p', { class: 'muted' }, d.on ? 'لو قفلتها، الصفحة والزرار بيختفوا فورًا، والمنيوهات بتفضل شغالة عادي.' : 'الزباين مش شايفينها. المنيوهات شغالة عادي.'),
      el('dl', {}, el('div', {}, el('dt', {}, 'بحث آخر 24 ساعة'), el('dd', {}, d.searches)), el('div', {}, el('dt', {}, 'نداءات الذكاء الاصطناعي النهارده'), el('dd', {}, `${d.ai_today} من ${d.ai_cap} `, d.ai_today >= d.ai_cap * .8 && chip('قرّب يخلص', 'bad'))), el('div', {}, el('dt', {}, 'أكواد الدخول آخر 24 ساعة'), el('dd', {}, `${d.codes.all} من ${d.codes.cap} `, d.codes.all >= d.codes.cap * .8 && chip('قرّب يخلص', 'bad'))), el('div', {}, el('dt', {}, 'منهم ناس جديدة'), el('dd', {}, `${d.codes.fresh} من ${d.codes.fresh_cap} `, d.codes.fresh >= d.codes.fresh_cap * .8 && chip('قرّب يخلص', 'bad'))), d.codes.waiting > 0 && el('div', {}, el('dt', {}, 'مستنيين الأكواد تفتح'), el('dd', {}, d.codes.waiting)), el('div', {}, el('dt', {}, 'مطاعم جاهزة'), el('dd', {}, d.restaurants.filter(x => x.ready && (x.zone || x.zone_group) && x.listed && x.status === 'active').length))),
      el('div', { class: 'acts-b' }, el('button', { class: 'btn' + (d.on ? ' line' : ''), type: 'button', onclick: async () => { if (d.on && !await ask({ title: `تقفل «${NAME}»؟`, text: 'هتختفي من الموقع فورًا، وتقدر تفتحها تاني من هنا.', yes: 'اقفلها', keep: true })) return; try { await call('admin_set_kefak', { p_on: !d.on }); await redo(d.on ? 'اتقفلت' : 'اتفتحت'); } catch (e) { toast(e.message); } } }, d.on ? 'اقفلها' : 'افتحها'), btn), keys),
      noPlace.length > 0 && el('div', { class: 'panel acc', style: 'margin-bottom:1.2rem' }, el('h2', {}, `ناقصهم منطقة: ${noPlace.length}`), el('ul', { class: 'errs' }, noPlace.map(x => el('li', {}, el('a', { href: BASE + '/m/' + x.slug, target: '_blank' }, x.name), x.zone_note ? `: كتب «${x.zone_note}» في ${x.zone_group}، ومش في القايمة` : x.zone_group ? `: كاتب ${x.zone_group} بس` : ': مكانه مش مكتوب خالص')))),
      d.restaurants.length ? list(d.restaurants, ['name', 'slug', 'city', 'zone_note'], ['المطعم', 'المكان', 'أصناف جاهزة', 'اترشّح الأسبوع ده', 'فتحوا المنيو', 'الظهور'], x => el('tr', {}, el('td', {}, el('a', { href: BASE + '/m/' + x.slug, target: '_blank' }, x.name)), el('td', {}, nameOf(x.zone) || (x.zone_group && `${x.zone_group}${x.zone_note ? `، ${x.zone_note}` : ''}`) || chip('مش مكتوب', 'bad')), el('td', {}, `${x.ready} من ${x.item_count}`), el('td', {}, x.shown), el('td', {}, x.opened), el('td', {}, x.status !== 'active' ? 'متوقف' : x.listed ? 'ظاهر' : 'صاحبه قافله')), 'اسم المطعم أو المكان') : el('p', { class: 'panel muted' }, 'لسه مفيش مطاعم مسجلة.'),
      el('div', { class: 'panel acc', style: 'margin-top:1.2rem' }, el('h2', {}, 'أخطاء آخر أسبوع'), d.errors.length ? el('ul', { class: 'errs' }, d.errors.map(e => el('li', {}, el('bdi', {}, `${e.place}: ${e.code}`), ` (${e.n} مرة، آخرها ${when(e.at)})`))) : el('p', { class: 'muted' }, 'مفيش أخطاء.'))];
  };
  box.replaceChildren(...[].concat({ clients, notices, kefak }[tab]?.() ?? [restaurants(), bin()]).filter(Boolean));
}
export const noteCard = (n, foot) => el('article', { class: `ntc k-${n.kind}${n.read === false ? ' fresh' : ''}` }, el('div', { class: 'ntc-h' }, el('span', { class: 'chip k' }, KIND[n.kind]), el('time', {}, when(n.at))), el('h3', {}, n.title), n.body && el('p', { class: 'ntc-b' }, n.body), foot);
