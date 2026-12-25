// Share or print the week: plain text for a message to your trainer, and a
// one-page HTML file that prints cleanly (open it in a browser, Print, Save
// as PDF). Pure helpers, tested in planShare.test.js.
import { dirOf, locale, plainText, t, tc } from './i18n.js';
import { longWeekday } from './dates.js';
import { repsLeft } from './repsLeft.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** `days`: [{ date, day: effective plan day | null, evening: option | null }]. */
export function weekText(days, { title = t('plan.myTrainingWeek'), time = '07:00', eveningTime = '20:00' } = {}) {
  const night = (evening) => (evening ? ` · ${t('widget.labelAt', { label: evening.label, time: eveningTime })}` : '');
  const lines = [title, ''];
  for (const { date, day, evening } of days) {
    if (!day) {
      lines.push(`${longWeekday(date)}: ${t('yearHeatmap.rest')}${night(evening)}`, '');
      continue;
    }
    lines.push(`${longWeekday(date)}: ${time ? t('widget.labelAt', { label: day.label, time }) : tc(day.label)}${night(evening)}`);
    for (const ex of day.exercises) lines.push(`  • ${tc(ex.name)}: ${ex.sets} × ${tc(ex.reps)}${ex.rest ? `${t('list.sep')}${t('share.rest', { rest: ex.rest })}` : ''}${ex.rir ? `${t('list.sep')}${repsLeft(ex.rir)}` : ''}`);
    lines.push('');
  }
  return plainText(lines.join('\n')).trimEnd() + '\n';
}

/** A printable page. `photoOf(name)` gives an image URL (a data: URL in the
 * saved file) or null.
 * @param {any[]} days
 * @param {{ title?: string, time?: string, eveningTime?: string, tempo?: string, photoOf?: (name: string) => string | null }} [opts] */
export function weekHtml(days, { title = t('plan.myTrainingWeek'), time = '07:00', eveningTime = '20:00', tempo = '', photoOf = () => null } = {}) {
  const blocks = days.map(({ date, day, evening }) => {
    const night = evening ? `<span class="night">${esc(t('widget.labelAt', { label: evening.label, time: eveningTime }))}</span>` : '';
    if (!day) return `<section class="rest"><h2>${esc(longWeekday(date))} <small>${esc(t('yearHeatmap.rest'))}</small>${night}</h2></section>`;
    const rows = day.exercises.map((ex) => {
      const img = photoOf(ex.name);
      return `<tr><td class="ph">${img ? `<img src="${esc(img)}" alt="">` : ''}</td><td>${esc(tc(ex.name))}</td><td><bdi dir="ltr">${esc(ex.sets)} × ${esc(tc(ex.reps))}</bdi></td><td>${esc(tc(ex.rest || ''))}</td><td>${esc(ex.rir || '')}</td></tr>`;
    }).join('');
    return `<section><h2>${esc(longWeekday(date))} <small>${esc(tc(day.label))}${time ? ` · ${esc(time)}` : ''}</small>${night}</h2><table><thead><tr><th></th><th>${esc(t('share.exercise'))}</th><th>${esc(t('share.setsReps'))}</th><th>${esc(t('intervals.rest'))}</th><th>${esc(t('share.repsLeft'))}</th></tr></thead><tbody>${rows}</tbody></table></section>`;
  }).join('');
  return plainText(`<!doctype html><html lang="${locale()}" dir="${dirOf(locale())}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
body{font:13px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111;margin:16px;max-width:780px}
h1{font-size:20px;margin:0 0 2px}p.sub{color:#555;margin:0 0 12px}
section{break-inside:avoid;margin:0 0 10px}h2{font-size:14px;margin:0 0 4px;display:flex;gap:8px;align-items:baseline}
h2 small{color:#555;font-weight:500}.night{margin-inline-start:auto;font-size:12px;color:#1a7f37}
table{width:100%;border-collapse:collapse}th,td{text-align:start;padding:3px 6px;border-bottom:1px solid #ddd;vertical-align:middle}
th{font-size:11px;color:#555;font-weight:600}td.ph{width:40px;padding:2px}td.ph img{width:40px;height:28px;object-fit:cover;border-radius:3px;display:block}
.rest h2{color:#555}@media print{body{margin:0}@page{margin:12mm}}
</style></head><body><h1>${esc(title)}</h1><p class="sub">${tempo ? `${esc(t('share.tempo', { tempo }))} · ` : ''}${esc(t('share.madeWith'))}</p>${blocks}</body></html>`);
}
