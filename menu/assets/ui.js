import { el } from './render.js';

// asks in the site's own dialog; resolves true only when the person confirms
export function ask({ title, text, yes, no = 'رجوع', keep = false, fields = [] }) {
  return new Promise(done => {
    const d = el('dialog', { class: 'ask', 'aria-labelledby': 'ask-t' }, el('form', { method: 'dialog' }, el('h2', { id: 'ask-t' }, title), [].concat(text).filter(Boolean).map(t => el('p', {}, t)), fields,
      el('div', { class: 'ask-b' }, keep
        ? [el('button', { class: 'btn', value: 'no', formnovalidate: true, autofocus: !fields.length }, no), el('button', { class: 'btn line', value: 'yes' }, yes)]
        : [el('button', { class: 'btn', value: 'yes' }, yes), el('button', { class: 'btn line', value: 'no', formnovalidate: true }, no)])));
    d.addEventListener('close', () => { d.remove(); done(d.returnValue === 'yes'); });
    d.addEventListener('click', e => { if (e.target === d) d.close('no'); });
    document.body.append(d); d.showModal();
  });
}
export const askLogout = (email, dirty) => ask({
  title: 'متأكد إنك عايز تخرج؟', yes: 'اخرج', no: 'خليني داخل', keep: true,
  text: [dirty && 'فيه تعديلات ما اتحفظتش، وهتضيع لو خرجت.', el('span', {}, 'عشان تدخل تاني هتحتاج كود جديد على ', el('bdi', {}, email), '، والأكواد ليها حد. لو خرجت ودخلت كذا مرة ممكن تستنى قبل ما ييجيلك كود.'), 'لو ده جهازك، سيب حسابك مفتوح.'],
});
export const I = {
  undo: 'M4 10h11a5 5 0 0 1 0 10h-3M8 6l-4 4 4 4', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', del: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  shop: 'M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M10 20v-5h4v5', me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-4 4-6 8-6s8 2 8 6',
  all: 'M4 5h16M4 12h16M4 19h16', out: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H10', back: 'M9 5l7 7-7 7', bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14',
  cam: 'M4 8h4l2-3h4l2 3h4v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7', down2: 'M6 9l6 6 6-6',
};
export const svg = k => { const s = el('i', { class: 'i', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24"><path d="${I[k]}"/></svg>`; return s; };
export const avatar = email => el('span', { class: 'ava', 'aria-hidden': 'true' }, (email || '؟')[0].toUpperCase());
