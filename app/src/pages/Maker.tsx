import { Icon } from "../components/Icon.tsx";
import { PageBar } from "../components/ui.tsx";
import { useSettings } from "../lib.ts";
import { tap } from "../phone.ts";
import { IDEA, MAKER } from "../maker.ts";

/** The one who made this: a marble bust in a niche of the hall, or inside the golden wheel of the sky, and how to write to them. */
export function Maker() {
  const { world } = useSettings();
  return (
    <div className="maker">
      <PageBar home="/settings" title="The Maker" />
      <div className={`bust ${world}`}>
        {world === "sky" && <i className="wheel" />}
        <div><img src="/hall/maker.webp" alt={`${MAKER.name} as a marble bust, writing in a book`} /></div>
      </div>
      <h1>{MAKER.name}</h1>
      <p className="lede">{MAKER.about}</p>
      {/* These open the phone's own mail app, Telegram, LinkedIn or browser. */}
      <ul className="menu">{MAKER.reach.map(([icon, name, text, to]) => <li key={name}><a href={to} target={to.startsWith("http") ? "_blank" : undefined} rel="noreferrer"><Icon name={icon} /><span><strong>{name}</strong><span className="soft">{text}</span></span><Icon name="next" size={18} /></a></li>)}</ul>
      <section className="section idea" aria-labelledby="idea">
        <h2 id="idea">The idea behind it</h2>
        {IDEA.map((i) => (
          <details key={i.name}>
            <summary onClick={() => tap()}><span><strong>{i.name}</strong><span className="soft">{i.about}</span></span><Icon name="down" size={20} /></summary>
            <div>{i.text.map((t) => <p key={t}>{t}</p>)}</div>
          </details>
        ))}
      </section>
    </div>
  );
}
