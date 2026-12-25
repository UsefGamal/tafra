import { useState } from 'react';
import { useNavigate } from 'react-router';

import Icon from '../components/Icon.jsx';
import InfoButton from '../components/InfoButton.jsx';
import { formatDate } from '../lib/dates.js';
import { t, tc } from '../lib/i18n.js';
import { ACTIVITY, DIRECTIONS, GAIN_SURPLUS, PROTEIN_G_PER_KG, goalIssues, macroShares, macroTargets, minGoalWeight, profileOf, safeGoalDate, saveProfile } from '../lib/macros.js';
import { activePlan } from '../lib/plan.js';
import { weekdaysOnly, weekView } from '../lib/schedule.js';
import { JOBS, activityFor, settleSetup } from '../lib/setup.js';
import { kcalHidden, recheckForSex } from '../lib/safety.js';
import { content, useData } from '../store/useData.js';
import { useToday } from '../store/today.js';
import NumField from '../components/NumField.jsx';
import Ring from '../components/Ring.jsx';

const ACTIVITY_LABELS = {
  sedentary: 'Sedentary: little or no exercise',
  light: 'Light: exercise 1-3 days a week',
  moderate: 'Moderate: exercise 3-5 days a week',
  active: 'Active: hard exercise 6-7 days a week',
  very_active: 'Very active: hard exercise and a physical job',
};

// Gate notes that name calories have a calorie-free twin for hide_kcal (audit F5).
const NO_KCAL_GATES = new Set(['no_deficit', 'nursing_extra']);

const num = (v) => (v === '' || v == null ? null : Number(v));

export default function Profile() {
  const data = useData((s) => s.data);
  const update = useData((s) => s.update);
  const navigate = useNavigate();
  const today = useToday();
  const [p, setP] = useState(() => ({ gender: '', activity_level: 'moderate', ...profileOf(data) }));
  const [saved, setSaved] = useState(false);
  const set = (k) => (e) => { setP({ ...p, [k]: e.target.value }); setSaved(false); };
  // Picking the job sets the activity level from it and this week's
  // training days (TRAIN-1); Activity can still be changed by hand after.
  const trainingDays = weekView(today, weekdaysOnly(activePlan(data, content)), data.session_moves || [], data).filter((w) => w.key !== 'rest').length;
  const setJob = (e) => {
    const job = JOBS.includes(e.target.value) ? e.target.value : null;
    setP({ ...p, job, ...(job ? { activity_level: activityFor(job, trainingDays) } : {}) });
    setSaved(false);
  };

  const clean = {
    ...p,
    height_cm: num(p.height_cm),
    start_weight_kg: num(p.start_weight_kg),
    goal_weight_low_kg: num(p.goal_weight_low_kg),
    goal_weight_high_kg: num(p.goal_weight_high_kg),
    goal_date: p.goal_date || null,
    name: typeof p.name === 'string' ? p.name.trim().slice(0, 30) : undefined,
  };
  const errors = [];
  if (!(clean.height_cm >= 100 && clean.height_cm <= 250)) errors.push(t('profile.heightMustBeBetween100'));
  // Keeping or gaining weight needs no goal weight or date (setup leaves
  // them empty); losing does. Whatever is filled in is still checked.
  const needsGoal = !['maintain', 'gain'].includes(p.direction || 'lose');
  const noGoalWeights = clean.goal_weight_low_kg == null && clean.goal_weight_high_kg == null;
  if (!(noGoalWeights && !needsGoal) && !(clean.goal_weight_low_kg >= 30 && clean.goal_weight_high_kg <= 300 && clean.goal_weight_low_kg <= clean.goal_weight_high_kg)) errors.push(t('profile.goalWeightsMustBe30300'));
  if (clean.start_weight_kg != null && !(clean.start_weight_kg >= 30 && clean.start_weight_kg <= 300)) errors.push(t('profile.startWeightMustBe30300'));
  if (!p.gender) errors.push(t('profile.pickTheSexUsedFor'));
  if (!p.date_of_birth || p.date_of_birth > today) errors.push(t('profile.pickADateOfBirth'));
  if (!p.goal_date && needsGoal) errors.push(t('profile.pickAGoalDate'));
  if (goalIssues(clean).includes('bmi')) errors.push(t('profile.bmiLow', { min: minGoalWeight(clean.height_cm) }));

  const preview = macroTargets(saveProfile(data, clean, today), content.nutrition, today);
  const issues = goalIssues(clean, preview.weight);
  if (issues.includes('gainBelow')) errors.push(t('profile.gainBelow', { kg: preview.weight }));
  if (issues.includes('loseAbove')) errors.push(t('profile.loseAbove', { kg: preview.weight }));
  // A date that has passed is a note, not a block: the targets stay at a safe pace either way.
  const pastDate = Boolean(p.goal_date && p.goal_date <= today && (p.direction || 'lose') !== 'maintain');
  const safeDate = preview.source !== 'plan' ? safeGoalDate(preview) : null;
  // Calories hidden (eating answer, or a skipped check): protein only, the
  // same rule as Meals (audit F5). No kcal, BMR or deficit here either.
  const hideKcal = kcalHidden(data);

  const save = (e) => {
    e.preventDefault();
    if (errors.length) return;
    update((d) => recheckForSex(settleSetup(saveProfile(d, clean, today))));
    setSaved(true);
  };

  return (
    <div className="page">
      <button type="button" className="btn ghost small" style={{ paddingInlineStart: 0 }} onClick={() => navigate(-1)}><Icon name="back" /> {t('nav.back')}</button>
      <div className="row info-head"><h1 className="page-title">{t('profile.title')}</h1><InfoButton title={t('profile.title')}><p>{t(hideKcal ? 'profile.subNoKcal' : 'profile.sub')}</p>{hideKcal || preview.source === 'plan' ? null : <p>{t('profile.estimate')}</p>}</InfoButton></div>

      <section className="card">
        <div className="muted small">{t('profile.dailyTarget', { more: preview.source === 'plan' ? t('profile.thePlansDefaultUntilYour') : '' })}</div>
        {hideKcal ? (
          <div className="row" style={{ alignItems: 'baseline', gap: 6, margin: '4px 0 8px' }}>
            <span className="hero-num">{preview.protein}</span><span className="muted">{t('profile.proteinDay')}</span>
          </div>
        ) : (
          <div className="row" style={{ alignItems: 'baseline', gap: 6, margin: '4px 0 8px' }}>
            <span className="hero-num">{preview.kcal}</span><span className="muted">{t('profile.kcal')}</span>
          </div>
        )}
        <div className="macro-rings" role="img" aria-label={t(hideKcal ? 'profile.macrosNoKcal' : 'profile.macros', preview)}>
          {macroShares(preview).filter((m) => !hideKcal || m.key !== 'protein').map((m) => (
            <div key={m.key} aria-hidden="true">
              {/* Calories hidden: the grams with an empty ring, no share of the energy. */}
              <Ring value={hideKcal ? 0 : m.share} size={64} stroke={9} tone={m.key === 'protein' ? 'accent' : 'guava'}>{m.grams}</Ring>
              <div className="small">{t(`profile.macro.${m.key}`)}</div>
            </div>
          ))}
        </div>
        <div className="muted small" aria-hidden="true">{t('profile.fiber', { n: preview.fiber })}</div>
        {preview.gated?.length ? <div className="small safety-note">{preview.gated.map((g) => t(hideKcal && NO_KCAL_GATES.has(g) ? `safety.gateNoKcal.${g}` : `safety.gate.${g}`)).join(' ')}</div> : null}
        {preview.source !== 'plan' && !hideKcal ? (
          <details className="explain">
            <summary>{t('profile.how')}</summary>
        {preview.source !== 'plan' && preview.mode === 'maintain' ? <div className="muted small" style={{ marginTop: 8 }}>{t('profile.maintain', preview)}</div> : null}
        {preview.source !== 'plan' && preview.mode === 'recomp' ? <div className="muted small" style={{ marginTop: 8 }}>{t('profile.recomp', { ...preview, protein_per_kg: PROTEIN_G_PER_KG.recomp })}</div> : null}
        {preview.source !== 'plan' && preview.mode === 'gain' ? <div className="muted small" style={{ marginTop: 8 }}>{t('profile.gain', { ...preview, surplus: GAIN_SURPLUS })}</div> : null}
        {preview.source === 'profile' && preview.mode === 'lose' ? (
          <div className="muted small" style={{ marginTop: 8 }}>
            {t('profile.bmrActivityKcalMaintenanceAt', { bmr: preview.bmr, tdee: preview.tdee, weight: preview.weight, more: preview.pace > 0 ? t('profile.minusKcalADayFor', { deficit: preview.deficit, pace: preview.pace }) : '.' })}
          </div>
        ) : null}
        {preview.source === 'watch' && preview.mode === 'lose' ? (
          <div className="muted small" style={{ marginTop: 8 }}>
            {t('profile.bmr12OfYourActive', { bmr: preview.bmr, active_avg: preview.active_avg, tdee: preview.tdee, weight: preview.weight, more: preview.pace > 0 ? t('profile.minusKcalADayFor', { deficit: preview.deficit, pace: preview.pace }) : '.', t: t('profile.watchOff') })}
          </div>
        ) : null}
        {preview.source !== 'plan' && preview.mode === 'lose' ? <div className="muted small" style={{ marginTop: 8 }}>{preview.goal_weight != null ? t('profile.protein', { goal: preview.goal_weight }) : t('profile.proteinNoGoal')}</div> : null}
        {preview.reasons?.includes('capped') ? <div className="muted small" style={{ marginTop: 8 }}>{t('profile.capped', preview)}</div> : null}
        {preview.reasons?.includes('floor') ? <div className="muted small" style={{ marginTop: 8 }}>{t('profile.floor', preview)}</div> : null}
        {preview.reasons?.includes('floor_maint') ? <div className="muted small" style={{ marginTop: 8 }}>{t('profile.floorMaint', preview)}</div> : null}
        {safeDate ? <div className="muted small" style={{ marginTop: 8 }}>{t('profile.safeDate', { pace: preview.pace, goal: preview.goal_weight, date: formatDate(safeDate) })}</div> : null}
          </details>
        ) : null}
        {safeDate && p.goal_date && p.goal_date < safeDate ? (
          <button type="button" className="btn secondary small" style={{ marginTop: 8, minHeight: 44 }} onClick={() => { setP({ ...p, goal_date: safeDate }); setSaved(false); }}>{t('profile.useDate', { date: formatDate(safeDate) })}</button>
        ) : null}
      </section>

      <form onSubmit={save}>
        <div className="section-label">{t('profile.group.body')}</div>
        <section className="card stack">
          <div className="row">
            <label className="field grow"><span>{t('profile.heightCm')}</span><NumField value={p.height_cm ?? ''} onChange={set('height_cm')} /></label>
            <label className="field grow"><span>{t('profile.sex')}</span>
              <select value={p.gender} onChange={set('gender')}><option value="" disabled>{t('profile.choose')}</option>{content.nutrition.tdee.genders.map((g) => <option key={g} value={g}>{g === 'male' ? t('profile.male') : t('profile.female')}</option>)}</select>
            </label>
          </div>
          <label className="field"><span>{t('profile.dateOfBirth')}</span><input type="date" value={p.date_of_birth || ''} max={today} onChange={set('date_of_birth')} /></label>
          <label className="field"><span>{t('profile.name')}</span><input type="text" autoComplete="given-name" maxLength={30} value={p.name ?? ''} onChange={set('name')} /></label>
        </section>
        <div className="section-label">{t('profile.group.goal')}</div>
        <section className="card stack">
          <label className="field"><span>{t('profile.direction')}</span>
            <select value={p.direction || 'lose'} onChange={set('direction')}>{DIRECTIONS.map((k) => <option key={k} value={k}>{t(`profile.dir.${k}`)}</option>)}</select>
            {preview.gated?.includes('no_deficit') ? <span className="muted small">{t(hideKcal ? 'safety.noCutGoalNoKcal' : 'safety.noCutGoal')}</span> : null}
          </label>
          <label className="field"><span>{t('profile.startWeightKgBlankFirst')}</span><NumField value={p.start_weight_kg ?? ''} onChange={set('start_weight_kg')} /></label>
          <div className="row">
            <label className="field grow"><span>{t('profile.goalLowKg')}</span><NumField value={p.goal_weight_low_kg ?? ''} onChange={set('goal_weight_low_kg')} /></label>
            <label className="field grow"><span>{t('profile.goalHighKg')}</span><NumField value={p.goal_weight_high_kg ?? ''} onChange={set('goal_weight_high_kg')} /></label>
          </div>
          <label className="field"><span>{t('profile.goalDate')}</span><input type="date" value={p.goal_date || ''} onChange={set('goal_date')} /></label>
        </section>
        <div className="section-label">{t('profile.group.activity')}</div>
        <section className="card stack">
          <label className="field"><span>{t('profile.job')}</span>
            <select value={p.job || ''} onChange={setJob}><option value="">{t('job.unset')}</option>{JOBS.map((j) => <option key={j} value={j}>{t(`job.${j}`)}</option>)}</select>
            <span className="muted small">{t('profile.jobNote')}</span>
          </label>
          <label className="field"><span>{t('profile.activity')}</span>
            <select value={p.activity_level} onChange={set('activity_level')}>{Object.keys(ACTIVITY).map((k) => <option key={k} value={k}>{tc(ACTIVITY_LABELS[k])}</option>)}</select>
          </label>
        </section>
        <div className="stack">
          {pastDate && !errors.length ? <div className="small muted" role="note">{t('profile.pastDate')}</div> : null}
          {errors.length ? <div className="small" style={{ color: 'var(--danger)' }} role="alert">{errors[0]}</div> : null}
          <button type="submit" className="btn" disabled={!!errors.length}>{saved ? <><Icon name="check" /> {t('profile.saved')}</> : t('profile.save')}</button>
        </div>
      </form>
    </div>
  );
}
