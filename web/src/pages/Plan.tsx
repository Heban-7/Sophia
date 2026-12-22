import { useState } from "react";
import { useNavigate } from "react-router";
import { addDays, DAY_NAMES, daysBetween, formatDay, formatMinutes, formatRange, formatTime, minuteNow, relativeDay, startOfWeek, today, weekday } from "../../../shared/dates.ts";
import { scheduleOn } from "../../../shared/planner.ts";
import type { Goal, GoalMetric, GoalPeriod, Occurrence, Pause, Schedule, Session, Slot, Stats } from "../../../shared/types.ts";
import { GoalLine, NextSession, pauseNow, useWeek, type PlanView } from "../components/Plan.tsx";
import { fromClock, SessionDialog, toClock, type SessionStart } from "../components/Sessions.tsx";
import { Dialog, Field } from "../components/ui.tsx";
import { intOrNull, useAct, useApi, useBooks, useBoot, useH24, useSettings } from "../lib.ts";

type Open =
  | { is: "block"; o: Occurrence } | { is: "log"; start: SessionStart } | { is: "session"; s: Session } | { is: "extra" } | { is: "slot"; schedule: Schedule; slot?: Slot }
  | { is: "schedule"; schedule?: Schedule } | { is: "pause"; pause?: Pause } | { is: "goal"; goal?: Goal } | null;

const STATE: Record<Occurrence["state"], string> = { upcoming: "", now: "Now", kept: "Kept", passed: "Not read", skipped: "Skipped", paused: "Paused" };

export function Plan() {
  const { week_start } = useSettings();
  const h24 = useH24();
  const [anchor, setAnchor] = useState(today());
  const [open, setOpen] = useState<Open>(null);
  const { from, to, days, plan } = useWeek(anchor);
  const stats = useApi<Stats>("/stats").data;
  const act = useAct();
  if (!plan || !stats) return null;
  const now = today();
  const off = daysBetween(startOfWeek(now, week_start), from) / 7;
  const title = off === 0 ? "This week" : off === 1 ? "Next week" : off === -1 ? "Last week" : `${formatDay(from)} to ${formatDay(to, { year: true })}`;
  const pause = pauseNow(plan.pauses);
  const force = scheduleOn(plan.schedules, now);
  const visible = plan.schedules.filter((s) => !s.ends_on || s.ends_on >= now);
  const close = () => setOpen(null);
  const byWeek = (a: Slot, b: Slot) => ((a.weekday - week_start + 7) % 7) - ((b.weekday - week_start + 7) % 7) || a.start_minute - b.start_minute;

  return (
    <>
      <header className="page-head">
        <div><h1>Plan</h1><p><NextSession next={plan.next} pauses={plan.pauses} /></p></div>
        <div className="row">
          {pause ? <button className="btn" onClick={() => void act("PATCH", `/pauses/${pause.id}`, pause.from_date === now ? { to_date: now } : { to_date: addDays(now, -1) }, "Reading resumed").catch(() => {})}>{pause.from_date === now ? "End the pause today" : "Resume now"}</button> : <button className="btn" onClick={() => setOpen({ is: "pause" })}>Pause for a while</button>}
          <button className="btn main" onClick={() => setOpen({ is: "log", start: {} })}>Log reading</button>
        </div>
      </header>

      <div className="week-head">
        <h2>{title}</h2>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn small" onClick={() => setAnchor(addDays(from, -7))}>Earlier</button>
          {off !== 0 && <button className="btn small" onClick={() => setAnchor(now)}>This week</button>}
          <button className="btn small" onClick={() => setAnchor(addDays(from, 7))}>Later</button>
          <button className="btn small" onClick={() => setOpen({ is: "extra" })}>Add a one-off</button>
        </div>
      </div>
      <WeekGrid plan={plan} days={days} onBlock={(o) => setOpen({ is: "block", o })} onSession={(s) => setOpen({ is: "session", s })} />
      <p className="legend small soft"><span className="key planned" /> Planned <span className="key read" /> Read</p>

      <div className="plan-lower">
        <section>
          <div className="section-head"><h2>Schedules</h2><button className="quiet" onClick={() => setOpen({ is: "schedule" })}>New schedule</button></div>
          {!visible.length && <p className="soft">No schedule is active. You can still read and log whenever you like.</p>}
          {visible.map((s) => {
            const slots = s.slots.filter((x) => !x.valid_to).sort(byWeek);
            return (
              <div className="schedule" key={s.id}>
                <div className="row spread">
                  <h3>{s.name}</h3>
                  <button className="quiet soft small" onClick={() => setOpen({ is: "schedule", schedule: s })}>Edit<span className="visually-hidden"> {s.name}</span></button>
                </div>
                <p className="soft small">
                  {s === force ? "In use now" : s.starts_on > now ? `Starts ${formatDay(s.starts_on, { year: true })}` : "Set aside while another schedule is in use"}
                  {s.ends_on && `, until ${formatDay(s.ends_on, { year: true })}`}. {formatMinutes(slots.reduce((n, x) => n + x.minutes, 0))} a week.
                </p>
                <ul className="lines">
                  {slots.map((x) => (
                    <li key={x.id}><span className="day">{DAY_NAMES[x.weekday]}</span><span className="grow">{formatRange(x.start_minute, x.minutes, h24)}{x.label && <span className="soft">, {x.label}</span>}</span>
                      <button className="quiet soft small" onClick={() => setOpen({ is: "slot", schedule: s, slot: x })}>Edit<span className="visually-hidden"> {DAY_NAMES[x.weekday]} {formatTime(x.start_minute, h24)}</span></button></li>
                  ))}
                </ul>
                <button className="btn small" onClick={() => setOpen({ is: "slot", schedule: s })}>Add a session</button>
              </div>
            );
          })}
        </section>
        <section id="goals">
          <div className="section-head"><h2>Goals</h2><button className="quiet" onClick={() => setOpen({ is: "goal" })}>New goal</button></div>
          <div className="stack" style={{ gap: 20 }}>
            {stats.goals.map((g) => <div key={g.id}><GoalLine goal={g} /><button className="quiet soft small" onClick={() => setOpen({ is: "goal", goal: g })}>Edit goal</button></div>)}
            {!stats.goals.length && <p className="soft">No goals. That is a fine way to read too.</p>}
          </div>
          {plan.pauses.length > 0 && (
            <>
              <div className="section-head" style={{ marginTop: 40 }}><h2>Pauses</h2></div>
              <ul className="lines">{plan.pauses.slice(0, 6).map((p) => <li key={p.id}><span className="grow">{formatDay(p.from_date)} {p.to_date ? `to ${formatDay(p.to_date, { year: true })}` : "until further notice"}{p.reason && <span className="soft">, {p.reason}</span>}</span><button className="quiet soft small" onClick={() => setOpen({ is: "pause", pause: p })}>Edit<span className="visually-hidden"> pause</span></button></li>)}</ul>
            </>
          )}
        </section>
      </div>

      {open?.is === "block" && <BlockDialog o={open.o} onClose={close} onLog={(start) => setOpen({ is: "log", start })} />}
      {open?.is === "log" && <SessionDialog start={open.start} onClose={close} />}
      {open?.is === "session" && <SessionDialog session={open.s} onClose={close} />}
      {open?.is === "extra" && <ExtraDialog day={days.includes(now) ? now : from} onClose={close} />}
      {open?.is === "slot" && <SlotDialog {...open} onClose={close} />}
      {open?.is === "schedule" && <ScheduleDialog schedule={open.schedule} copyFrom={force} onClose={close} />}
      {open?.is === "pause" && <PauseDialog pause={open.pause} onClose={close} />}
      {open?.is === "goal" && <GoalDialog goal={open.goal} onClose={close} />}
    </>
  );
}

function WeekGrid({ plan, days, onBlock, onSession }: { plan: PlanView; days: string[]; onBlock: (o: Occurrence) => void; onSession: (s: Session) => void }) {
  const h24 = useH24();
  const books = useBooks() ?? [];
  const timed = plan.sessions.filter((s) => s.start_minute !== null);
  const starts = [...plan.occurrences.map((o) => o.start_minute), ...timed.map((s) => s.start_minute!)];
  const ends = [...plan.occurrences.map((o) => o.start_minute + o.minutes), ...timed.map((s) => s.start_minute! + s.minutes)];
  const top = Math.floor((Math.min(...starts, 14 * 60) - 20) / 60) * 60;
  const bottom = Math.min(1440, Math.ceil((Math.max(...ends, 20 * 60) + 10) / 60) * 60);
  const px = Math.max(0.62, Math.min(1.05, 460 / (bottom - top)));
  const hours = Array.from({ length: (bottom - top) / 60 + 1 }, (_, i) => top + i * 60).filter((_, i) => (bottom - top) / 60 <= 9 || i % 2 === 0);
  const at = (minute: number, minutes: number) => ({ top: (minute - top) * px, height: Math.max(20, minutes * px - 2) });
  const title = (s: Session) => books.find((b) => b.id === s.book_id)?.title ?? "Reading";
  const nowLine = minuteNow();
  return (
    <div className="week">
      <div className="hours" style={{ height: (bottom - top) * px }} aria-hidden="true">{hours.map((h) => <span key={h} style={{ top: (h - top) * px }}>{formatTime(h % 1440, h24).replace(":00", "")}</span>)}</div>
      {days.map((d) => {
        const blocks = plan.occurrences.filter((o) => o.date === d);
        const read = plan.sessions.filter((s) => s.date === d);
        return (
          <section key={d} className={`day-column ${d === today() ? "today" : ""} ${!blocks.length && !read.length ? "free" : ""}`} aria-label={formatDay(d, { weekday: true })}>
            <h3><span>{DAY_NAMES[weekday(d)].slice(0, 3)}</span> {Number(d.slice(8))}</h3>
            <div className="lane" style={{ height: (bottom - top) * px }}>
              {blocks.map((o) => (
                <button key={o.key} className={`block ${o.state}`} style={at(o.start_minute, o.minutes)} onClick={() => onBlock(o)} aria-label={`Planned ${formatRange(o.start_minute, o.minutes, h24)}${STATE[o.state] ? `, ${STATE[o.state].toLowerCase()}` : ""}`}>
                  <span>{formatRange(o.start_minute, o.minutes, h24)}</span>{o.label && <span>{o.label}</span>}{STATE[o.state] && o.state !== "kept" && <span>{STATE[o.state]}</span>}
                </button>
              ))}
              {read.filter((s) => s.start_minute !== null).map((s) => (
                <button key={s.id} className="block done" style={at(s.start_minute!, s.minutes)} onClick={() => onSession(s)} title={`${title(s)}, ${formatRange(s.start_minute!, s.minutes, h24)}`}><span>{title(s)}</span>{s.minutes * px > 42 && <span>{formatMinutes(s.minutes)}</span>}</button>
              ))}
              {d === today() && nowLine > top && nowLine < bottom && <i className="now-line" style={{ top: (nowLine - top) * px }} />}
            </div>
            {read.filter((s) => s.start_minute === null).map((s) => <button key={s.id} className="block done loose" onClick={() => onSession(s)}>{title(s)}, {formatMinutes(s.minutes)}</button>)}
          </section>
        );
      })}
    </div>
  );
}

function When({ date, setDate, at, setAt, minutes, setMinutes, min }: { date?: string; setDate?: (v: string) => void; at: string; setAt: (v: string) => void; minutes: string; setMinutes: (v: string) => void; min?: string }) {
  const start = fromClock(at);
  const h24 = useH24();
  return (
    <div className="fields" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
      {setDate && <Field label="Date"><input type="date" className="input" value={date} min={min} onChange={(e) => setDate(e.target.value)} required /></Field>}
      <Field label="Starts at"><input type="time" className="input" value={at} onChange={(e) => setAt(e.target.value)} required /></Field>
      <Field label="Minutes" hint={start !== null && Number(minutes) > 0 ? `Until ${formatTime(start + Number(minutes), h24)}` : undefined}><input className="input" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} required /></Field>
    </div>
  );
}

function BlockDialog({ o, onClose, onLog }: { o: Occurrence; onClose: () => void; onLog: (s: SessionStart) => void }) {
  const h24 = useH24();
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState(o.date);
  const [at, setAt] = useState(toClock(o.start_minute));
  const [minutes, setMinutes] = useState(String(o.minutes));
  const act = useAct();
  const go = useNavigate();
  const boot = useBoot();
  const reading = (useBooks() ?? []).find((b) => b.status === "reading");
  const change = (body: object, done: string) => void act("POST", "/occurrences/change", { key: o.key, ...body }, done).then(onClose, () => {});
  const past = o.date < today();
  const save = () => {
    const start = fromClock(at);
    const length = intOrNull(minutes);
    if (start === null || length === null) return;
    if (o.extra_id) void act("PATCH", `/extras/${o.extra_id}`, { date, start_minute: start, minutes: length }, "Session moved").then(onClose, () => {});
    else change({ action: "move", new_date: date, new_start: start, new_minutes: length }, "Session moved");
  };
  return (
    <Dialog title={`${relativeDay(o.date)}, ${formatRange(o.start_minute, o.minutes, h24)}`} onClose={onClose}>
      <div className="dialog-body">
        {o.state === "kept" && <p>You read for {formatMinutes(o.read_minutes)}.</p>}
        {o.moved && <p className="soft">Moved from {formatDay(o.planned_date, { weekday: true })}.</p>}
        {o.state === "paused" && <p className="soft">Reading is paused on this day.</p>}
        {moving ? (
          <form className="stack" style={{ gap: 18 }} onSubmit={(e) => { e.preventDefault(); save(); }}>
            <When date={date} setDate={setDate} at={at} setAt={setAt} minutes={minutes} setMinutes={setMinutes} />
            <p className="soft small">Only this session changes. The weekly schedule stays as it is.</p>
            <div className="dialog-foot"><button type="button" className="btn" onClick={() => setMoving(false)}>Back</button><button className="btn main">Save this change</button></div>
          </form>
        ) : (
          <div className="row">
            {o.date === today() && o.state !== "skipped" && <button className="btn main" onClick={async () => { if (!boot?.timer) await act("POST", "/timer", { book_id: reading?.id ?? null, planned_key: o.key }); onClose(); void go("/read"); }}>Start reading</button>}
            {o.date <= today() && <button className="btn" onClick={() => onLog({ date: o.date, start_minute: o.start_minute, minutes: o.minutes, planned_key: o.key })}>Log reading</button>}
            {o.state !== "skipped" && o.state !== "kept" && <button className="btn" onClick={() => setMoving(true)}>{past ? "Move it to another day" : "Move or resize"}</button>}
            {o.state !== "skipped" && o.state !== "kept" && !o.extra_id && <button className="btn" onClick={() => change({ action: "skip" }, "Skipped. It will not count against you.")}>Skip this one</button>}
            {(o.state === "skipped" || o.moved) && <button className="btn" onClick={() => change({ action: "restore" }, "Back to the usual time")}>Put it back</button>}
            {o.extra_id && <button className="btn" onClick={() => void act("DELETE", `/extras/${o.extra_id}`, undefined, "Session removed").then(onClose, () => {})}>Remove</button>}
          </div>
        )}
      </div>
    </Dialog>
  );
}

function ExtraDialog({ day, onClose }: { day: string; onClose: () => void }) {
  const [date, setDate] = useState(day);
  const [at, setAt] = useState("19:00");
  const [minutes, setMinutes] = useState("60");
  const act = useAct();
  return (
    <Dialog title="Add a one-off session" onClose={onClose}>
      <form className="dialog-body" onSubmit={(e) => { e.preventDefault(); void act("POST", "/extras", { date, start_minute: fromClock(at), minutes: intOrNull(minutes) }, "Session added").then(onClose, () => {}); }}>
        <When date={date} setDate={setDate} at={at} setAt={setAt} minutes={minutes} setMinutes={setMinutes} />
        <div className="dialog-foot"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn main">Add session</button></div>
      </form>
    </Dialog>
  );
}

function SlotDialog({ schedule, slot, onClose }: { schedule: Schedule; slot?: Slot; onClose: () => void }) {
  const { week_start } = useSettings();
  const [on, setOn] = useState<number[]>(slot ? [slot.weekday] : []);
  const [at, setAt] = useState(slot ? toClock(slot.start_minute) : "17:30");
  const [minutes, setMinutes] = useState(String(slot?.minutes ?? 90));
  const [label, setLabel] = useState(slot?.label ?? "");
  const act = useAct();
  const order = [0, 1, 2, 3, 4, 5, 6].map((i) => (i + week_start) % 7);
  const save = async () => {
    const body = { start_minute: fromClock(at), minutes: intOrNull(minutes), label };
    if (slot) await act("PATCH", `/slots/${slot.id}`, { ...body, weekday: on[0] });
    else for (const weekday of on) await act("POST", `/schedules/${schedule.id}/slots`, { ...body, weekday });
    onClose();
  };
  return (
    <Dialog title={slot ? "Edit weekly session" : `Add to ${schedule.name}`} onClose={onClose}>
      <form className="dialog-body" onSubmit={(e) => { e.preventDefault(); void save().catch(() => {}); }}>
        <fieldset className="field">
          <legend style={{ marginBottom: 6 }}>{slot ? "Day" : "Days"}</legend>
          <div className="day-picks">{order.map((d) => <button key={d} type="button" aria-pressed={on.includes(d)} aria-label={DAY_NAMES[d]} onClick={() => setOn(slot ? [d] : on.includes(d) ? on.filter((x) => x !== d) : [...on, d])}>{DAY_NAMES[d].slice(0, 3)}</button>)}</div>
        </fieldset>
        <When at={at} setAt={setAt} minutes={minutes} setMinutes={setMinutes} />
        <Field label="Label"><input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Optional, such as “Side reading”" /></Field>
        {slot && <p className="soft small">Changes apply from today. Past weeks keep the plan they had.</p>}
        <div className="dialog-foot">
          {slot && <button type="button" className="quiet soft left" onClick={() => void act("DELETE", `/slots/${slot.id}`, undefined, "Removed from the schedule").then(onClose, () => {})}>Remove</button>}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn main" disabled={!on.length}>{slot ? "Save changes" : on.length > 1 ? `Add ${on.length} sessions` : "Add session"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function ScheduleDialog({ schedule, copyFrom, onClose }: { schedule?: Schedule; copyFrom: Schedule | null; onClose: () => void }) {
  const [name, setName] = useState(schedule?.name ?? "");
  const [starts, setStarts] = useState(schedule?.starts_on ?? today());
  const [ends, setEnds] = useState(schedule?.ends_on ?? "");
  const [copy, setCopy] = useState(true);
  const act = useAct();
  const save = () => (schedule
    ? act("PATCH", `/schedules/${schedule.id}`, { name, starts_on: starts, ends_on: ends || null }, "Schedule saved")
    : act("POST", "/schedules", { name, starts_on: starts, ends_on: ends || null, copy_from: copy ? copyFrom?.id : null }, "Schedule added"));
  return (
    <Dialog title={schedule ? "Edit schedule" : "New schedule"} onClose={onClose}>
      <form className="dialog-body" onSubmit={(e) => { e.preventDefault(); void save().then(onClose, () => {}); }}>
        <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Exam month" required autoFocus /></Field>
        <div className="fields">
          <Field label="From"><input type="date" className="input" value={starts} onChange={(e) => setStarts(e.target.value)} required /></Field>
          <Field label="Until" hint="Leave empty for no end."><input type="date" className="input" value={ends} min={starts} onChange={(e) => setEnds(e.target.value)} /></Field>
        </div>
        {!schedule && <p className="soft small">A schedule with an end date takes over for that time, then your usual one returns by itself.</p>}
        {!schedule && copyFrom && <label className="check"><input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} /> Start with the sessions from {copyFrom.name}</label>}
        <div className="dialog-foot">
          {schedule && <button type="button" className="quiet soft left" onClick={() => void act("DELETE", `/schedules/${schedule.id}`, undefined, schedule.starts_on < today() ? "Schedule ended. Past weeks are kept." : "Schedule deleted").then(onClose, () => {})}>{schedule.starts_on < today() ? "End this schedule" : "Delete schedule"}</button>}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn main">{schedule ? "Save changes" : "Add schedule"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function PauseDialog({ pause, onClose }: { pause?: Pause; onClose: () => void }) {
  const [from, setFrom] = useState(pause?.from_date ?? today());
  const [to, setTo] = useState(pause ? (pause.to_date ?? "") : addDays(today(), 6));
  const [reason, setReason] = useState(pause?.reason ?? "");
  const act = useAct();
  return (
    <Dialog title={pause ? "Edit pause" : "Pause for a while"} onClose={onClose}>
      <form className="dialog-body" onSubmit={(e) => { e.preventDefault(); void act(pause ? "PATCH" : "POST", pause ? `/pauses/${pause.id}` : "/pauses", { from_date: from, to_date: to || null, reason }, pause ? "Pause saved" : "Paused").then(onClose, () => {}); }}>
        <p>Planned sessions in this time are set aside. They do not count against your goals or your run of weeks.</p>
        <div className="fields">
          <Field label="From"><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} required /></Field>
          <Field label="Until and including" hint="Leave empty if you do not know yet."><input type="date" className="input" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
        <Field label="Reason"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional" /></Field>
        <div className="dialog-foot">
          {pause && <button type="button" className="quiet soft left" onClick={() => void act("DELETE", `/pauses/${pause.id}`, undefined, "Pause removed").then(onClose, () => {})}>Remove pause</button>}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn main">{pause ? "Save changes" : "Pause"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function GoalDialog({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const [metric, setMetric] = useState<GoalMetric>(goal?.metric ?? "minutes");
  const [period, setPeriod] = useState<GoalPeriod>(goal?.period ?? "week");
  const [target, setTarget] = useState(String(goal ? (goal.metric === "minutes" ? goal.target / 60 : goal.target) : 5));
  const act = useAct();
  const value = Number(target) * (metric === "minutes" ? 60 : 1);
  return (
    <Dialog title={goal ? "Edit goal" : "New goal"} onClose={onClose}>
      <form className="dialog-body" onSubmit={(e) => { e.preventDefault(); void act(goal ? "PATCH" : "POST", goal ? `/goals/${goal.id}` : "/goals", { metric, period, target: Math.round(value) }, "Goal saved").then(onClose, () => {}); }}>
        <div className="fields">
          <Field label="How many"><input className="input" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} autoFocus /></Field>
          <Field label="Of what"><select className="input" value={metric} onChange={(e) => setMetric(e.target.value as GoalMetric)}><option value="minutes">Hours</option><option value="sessions">Sessions</option><option value="pages">Pages</option><option value="books">Books</option></select></Field>
          <Field label="Every"><select className="input" value={period} onChange={(e) => setPeriod(e.target.value as GoalPeriod)}><option value="week">Week</option><option value="month">Month</option><option value="year">Year</option></select></Field>
        </div>
        <div className="dialog-foot">
          {goal && <button type="button" className="quiet soft left" onClick={() => void act("DELETE", `/goals/${goal.id}`, undefined, "Goal removed").then(onClose, () => {})}>Remove goal</button>}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn main" disabled={!(value >= 1)}>Save goal</button>
        </div>
      </form>
    </Dialog>
  );
}
