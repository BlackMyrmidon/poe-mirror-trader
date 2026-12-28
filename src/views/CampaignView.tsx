import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, CircleDot, Crown, Gift, MapPin, RotateCcw, Shield, Sparkles } from 'lucide-react';
import { SectionTitle } from '../components/Feedback';
import { CAMPAIGN, CAMPAIGN_REWARDS } from '../core/campaign';
import { GAMES } from '../core/constants';
import { cx } from '../core/format';
import { usePersistentState } from '../lib/storage';
import { useApp } from '../state/AppContext';

export function CampaignView() {
  const app = useApp();
  const { game } = app;
  const acts = CAMPAIGN[game];
  const rewards = CAMPAIGN_REWARDS[game];
  const [progress, setProgress] = usePersistentState<Record<string, boolean>>(`campaign.${game}.progress`, {});
  const [selectedId, setSelectedId] = useState<string>(acts[0]?.id ?? '');

  useEffect(() => {
    setSelectedId(CAMPAIGN[game][0]?.id ?? '');
  }, [game]);

  const selected = acts.find((a) => a.id === selectedId) ?? acts[0];

  const stepId = (actId: string, stepIdx: number, explicit?: string) => explicit ?? `${actId}-${stepIdx + 1}`;

  const actStats = useMemo(() => {
    const map = new Map<string, { done: number; total: number; pct: number }>();
    for (const act of acts) {
      let done = 0;
      act.steps.forEach((step, idx) => {
        if (progress[stepId(act.id, idx, step.id)]) done++;
      });
      const total = act.steps.length;
      map.set(act.id, { done, total, pct: total ? Math.round((done / total) * 100) : 0 });
    }
    return map;
  }, [acts, progress]);

  const totals = useMemo(() => {
    let done = 0;
    let total = 0;
    for (const stat of actStats.values()) {
      done += stat.done;
      total += stat.total;
    }
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }, [actStats]);

  function toggleStep(id: string) {
    setProgress((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function toggleAct(actId: string, complete: boolean) {
    const act = acts.find((a) => a.id === actId);
    if (!act) return;
    setProgress((prev) => {
      const next = { ...prev };
      act.steps.forEach((step, idx) => {
        next[stepId(act.id, idx, step.id)] = complete;
      });
      return next;
    });
  }

  function resetProgress() {
    setProgress({});
  }

  if (!selected) return null;
  const selectedStats = actStats.get(selected.id) ?? { done: 0, total: 0, pct: 0 };

  return (
    <div className="campaign-view">
      <section className="panel campaign-overview">
        <div className="campaign-overview__text">
          <span className="eyebrow">
            {GAMES[game].name} · {game === 'poe2' ? '6 acts · full release route' : '10 acts · 1–70 route'}
          </span>
          <h2>
            {totals.done} of {totals.total} steps complete
          </h2>
          <p>
            Tick steps as you go — progress is saved per game on this PC.{' '}
            {game === 'poe2'
              ? 'PoE 2 routes follow the 1.0 six-act campaign (area levels 1–64).'
              : 'PoE 1 routes follow the classic 10-act campaign to level 70.'}
          </p>
        </div>
        <div className="campaign-overview__progress">
          <div
            className="campaign-ring"
            style={{ background: `conic-gradient(var(--gold) ${totals.pct * 3.6}deg, rgba(255,255,255,0.07) 0deg)` }}
          >
            <div className="campaign-ring__inner">
              <strong>{totals.pct}%</strong>
              <span>complete</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={resetProgress}
            disabled={totals.done === 0}
          >
            <RotateCcw size={14} /> Reset progress
          </button>
        </div>
      </section>

      <div className="campaign-grid">
        <aside className="panel campaign-acts">
          <div className="panel__head panel__head--tight">
            <div>
              <span className="eyebrow">Route</span>
              <h2>{game === 'poe1' ? 'Acts 1–10' : 'Acts 1–6'}</h2>
            </div>
          </div>
          <div className="act-list">
            {acts.map((act) => {
              const stat = actStats.get(act.id) ?? { done: 0, total: 0, pct: 0 };
              const active = act.id === selected.id;
              const complete = stat.total > 0 && stat.done === stat.total;
              return (
                <button
                  key={act.id}
                  type="button"
                  className={cx('act-item', active && 'is-active', complete && 'is-complete')}
                  onClick={() => setSelectedId(act.id)}
                >
                  <span className="act-item__num">{complete ? <Check size={15} /> : act.act}</span>
                  <span className="act-item__body">
                    <span className="act-item__title">{act.title}</span>
                    <span className="act-item__meta">
                      {act.hub} · {stat.done}/{stat.total}
                    </span>
                    <span className="act-item__bar">
                      <span style={{ width: `${stat.pct}%` }} />
                    </span>
                  </span>
                  <ChevronRight size={15} className="act-item__chevron" />
                </button>
              );
            })}
          </div>
        </aside>

        <div className="campaign-main">
          <section className="panel campaign-act">
            <div className="campaign-act__head">
              <div>
                <span className="eyebrow">
                  Act {selected.act} · {selected.levels} · {selected.hub}
                </span>
                <h2>{selected.title}</h2>
                <p>{selected.summary}</p>
              </div>
              <div className="campaign-act__boss">
                <Crown size={15} />
                <div>
                  <span>Act boss</span>
                  <strong>{selected.boss}</strong>
                </div>
              </div>
            </div>

            <div className="campaign-act__toolbar">
              <div className="campaign-progress">
                <div className="campaign-progress__bar">
                  <span style={{ width: `${selectedStats.pct}%` }} />
                </div>
                <span>
                  {selectedStats.done}/{selectedStats.total} steps · {selectedStats.pct}%
                </span>
              </div>
              <div className="campaign-act__toolbar-actions">
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={() => toggleAct(selected.id, false)}
                  disabled={selectedStats.done === 0}
                >
                  Unmark act
                </button>
                <button
                  type="button"
                  className="btn btn--gold btn--sm"
                  onClick={() => toggleAct(selected.id, true)}
                  disabled={selectedStats.done === selectedStats.total}
                >
                  <Check size={14} /> Mark act complete
                </button>
              </div>
            </div>

            <ol className="campaign-steps">
              {selected.steps.map((step, idx) => {
                const id = stepId(selected.id, idx, step.id);
                const done = Boolean(progress[id]);
                return (
                  <li key={id} className={cx('campaign-step', done && 'is-done', step.optional && 'is-optional')}>
                    <button
                      type="button"
                      className="campaign-step__check"
                      onClick={() => toggleStep(id)}
                      aria-pressed={done}
                      aria-label={`${done ? 'Unmark' : 'Mark'} ${step.zone} ${done ? 'as not done' : 'as done'}`}
                    >
                      {done ? <Check size={15} /> : <span>{idx + 1}</span>}
                    </button>
                    <button type="button" className="campaign-step__main" onClick={() => toggleStep(id)}>
                      <div className="campaign-step__title">
                        <MapPin size={14} />
                        <span>{step.zone}</span>
                        {step.optional && <span className="mini-badge mini-badge--warn">optional</span>}
                        {step.level && <span className="mini-badge">lvl {step.level}</span>}
                      </div>
                      <div className="campaign-step__chips">
                        {step.boss && (
                          <span className="campaign-chip campaign-chip--boss">
                            <CircleDot size={12} /> {step.boss}
                          </span>
                        )}
                        {step.reward && (
                          <span className="campaign-chip campaign-chip--reward">
                            <Gift size={12} /> {step.reward}
                          </span>
                        )}
                        {step.note && <span className="campaign-chip campaign-chip--note">{step.note}</span>}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="panel campaign-rewards">
            <SectionTitle
              title={
                <>
                  <Sparkles size={17} /> Permanent rewards checklist
                </>
              }
              subtitle="Do not leave an act without these. Some are optional bosses, but the bonuses last the whole league."
            />
            <div className="reward-grid">
              {rewards.map((reward, idx) => (
                <div className="reward-card" key={`${reward.act}-${idx}`}>
                  <div className="reward-card__act">Act {reward.act}</div>
                  <div className="reward-card__body">
                    <div className="reward-card__name">{reward.reward}</div>
                    <div className="reward-card__effect">{reward.effect}</div>
                  </div>
                  <Shield size={15} className="reward-card__icon" />
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
