import { formatMinutes, formatRange, relativeDay, today, weekday, DAY_NAMES, eachDay, addDays, startOfWeek } from "../../../shared/dates.ts";
import type { ExtraSlot, GoalProgress, Occurrence, Pause, Schedule, Session, SlotChange } from "../../../shared/types.ts";
import { useApi, useH24, useSettings } from "../lib.ts";
import { Views } from "./ui.tsx";

export const PlanViews = () => <Views label="Plan" items={[["/plan", "Week"], ["/progress", "Progress"]]} />;

export interface PlanView { schedules: Schedule[]; changes: SlotChange[]; extras: ExtraSlot[]; pauses: Pause[]; occurrences: Occurrence[]; sessions: Session[]; next: Occurrence | null }
export const weekUrl = (anchor: string, start: 0 | 1): string => { const from = startOfWeek(anchor, start); return `/plan?from=${from}&to=${addDays(from, 6)}`; };
export function useWeek(anchor = today()) {
  const { week_start } = useSettings();
  const from = startOfWeek(anchor, week_start);
  const to = addDays(from, 6);
  return { from, to, days: eachDay(from, to), plan: useApi<PlanView>(weekUrl(anchor, week_start)).data };
}
export const pauseNow = (pauses: Pause[]) => pauses.find((p) => p.from_date <= today() && (!p.to_date || p.to_date >= today()));

export function NextSession({ next, pauses }: { next: Occurrence | null; pauses: Pause[] }) {
  const h24 = useH24();
  const pause = pauseNow(pauses);
  if (pause) return <>Reading is paused{pause.to_date ? ` until ${relativeDay(addDays(pause.to_date, 1)).replace(/^To/, "to")}` : ""}.</>;
  if (!next) return <>Nothing is planned. Read whenever you like.</>;
  const range = formatRange(next.start_minute, next.minutes, h24);
  return next.state === "now" ? <>It is reading time: {range}.</> : <>Next session: {relativeDay(next.date).replace(/^To/, "to")}, {range}.</>;
}

/** Seven days: planned time as an outline, time read as the fill inside it. */
export function WeekStrip({ plan, days }: { plan: PlanView; days: string[] }) {
  const rows = days.map((d) => ({
    d, planned: plan.occurrences.filter((o) => o.date === d && o.state !== "skipped" && o.state !== "paused").reduce((n, o) => n + o.minutes, 0),
    read: plan.sessions.filter((s) => s.date === d).reduce((n, s) => n + s.minutes, 0),
  }));
  const top = Math.max(60, ...rows.map((r) => Math.max(r.planned, r.read)));
  const planned = rows.reduce((n, r) => n + r.planned, 0);
  const read = rows.reduce((n, r) => n + r.read, 0);
  return (
    <div>
      <p className="serif big-line">{read ? `${formatMinutes(read)} read` : "Nothing read yet"}{planned > 0 && <span className="soft"> of {formatMinutes(planned)} planned</span>}</p>
      <ol className="strip">
        {rows.map((r) => (
          <li key={r.d} className={r.d === today() ? "today" : ""} title={`${DAY_NAMES[weekday(r.d)]}: ${formatMinutes(r.read)} read, ${formatMinutes(r.planned)} planned`}>
            <span className="visually-hidden">{DAY_NAMES[weekday(r.d)]}: {formatMinutes(r.read)} read, {formatMinutes(r.planned)} planned</span>
            <div className="column" aria-hidden="true">
              {r.planned > 0 && <span className="planned" style={{ height: `${(r.planned / top) * 100}%` }} />}
              {r.read > 0 && <span className="read" style={{ height: `${(r.read / top) * 100}%` }} />}
            </div>
            <span aria-hidden="true">{DAY_NAMES[weekday(r.d)].slice(0, 3)}</span>
          </li>
        ))}
      </ol>
      <p className="legend small soft" aria-hidden="true"><span className="key planned" /> Planned <span className="key read" /> Read</p>
    </div>
  );
}

const UNIT = { sessions: ["session", "sessions"], minutes: ["", ""], pages: ["page", "pages"], books: ["book", "books"] } as const;
export const goalText = (g: Pick<GoalProgress, "metric" | "target" | "period">) => `${g.metric === "minutes" ? formatMinutes(g.target) : `${g.target} ${UNIT[g.metric][g.target === 1 ? 0 : 1]}`} a ${g.period}`;
export const goalValue = (g: GoalProgress) => (g.metric === "minutes" ? formatMinutes(g.value) : String(g.value));

export function GoalLine({ goal }: { goal: GoalProgress }) {
  return (
    <div className="goal">
      <span className="serif">{goalText(goal)}</span>
      <span className="soft">{goal.value >= goal.target ? `Reached, ${goalValue(goal)}` : `${goalValue(goal)} so far`}</span>
      <div className="pages" role="img" aria-label={`${goalValue(goal)} of ${goalText(goal)}`}><span style={{ width: `${Math.min(100, (goal.value / goal.target) * 100)}%` }} /></div>
    </div>
  );
}
