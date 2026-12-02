/* AMD logo and title, the stats of the current chat session (`stats` events / GET /api/stats?session=), the health
 * badge and the theme switch. Two groups of stat blocks: "This chat" (D3 calls, which LLM Vela picked per turn,
 * blocked / off-topic) and "Routed vs all on gpt-oss-120b" (model time, LLM tokens and $ per 1M chats, summed over
 * every chat in this browser tab, against bench/baseline_120b.py's measured all-on-120b run of the same turns).
 * Missing values render as a dash. */
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { ThemeSwitch, type Theme } from "../components/arc/theme-switch/theme-switch";
import type { Health, Stats } from "../api";
import { DASH, fmtCompact, fmtInt } from "../format";
import amdLogo from "../assets/amd-logo.png";
import styles from "./TopBar.module.css";

type Pair = { routed: number | null; baseline: number | null } | undefined;
export type Totals = { chats: number; turns: number; seconds: Pair; tokens: Pair; usd: Pair;
  counts: { ministral3b: number; oss20b: number; oss120b: number } };

function saving(p: Pair) {
  if (!p || p.routed == null || p.baseline == null || !(p.baseline > 0)) return null;
  const pct = Math.round(((p.baseline - p.routed) / p.baseline) * 100);
  return pct === 0 ? "same" : pct > 0 ? `${pct}% less` : `${-pct}% more`;
}

function Stat({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <dl className={styles.item} title={hint} data-wide={wide || undefined}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </dl>
  );
}

/** Routed value, "vs" the all-on-120b value, and the saving. */
function Compare({ label, pair, fmt, hint }: { label: string; pair: Pair; fmt: (n: number) => string; hint: string }) {
  const has = pair && pair.baseline != null && pair.routed != null;
  const s = has ? saving(pair) : null;
  return (
    <Stat label={label} hint={hint} wide>
      {has ? <>
        <span>{fmt(pair.routed as number)}</span>
        <span className={styles.vs}>vs</span>
        <span className={styles.base}>{fmt(pair.baseline as number)}</span>
        {s && <span className={styles.saving} data-worse={s.endsWith("more") || undefined}>{s}</span>}
      </> : DASH}
    </Stat>
  );
}

/** Which models are up, in plain words (GET /api/health): all working, a fallback in use, or unavailable. */
function HealthBadge({ health }: { health: Health | null }) {
  const tone = !health ? "unknown" : health.status === "ok" ? "ok" : health.status === "unavailable" ? "bad"
    : health.status === "checking" ? "unknown" : "warn";
  const text = health?.message ?? "Status unknown";
  const down = Object.entries(health?.models ?? {}).filter(([, m]) => m.state === "down").map(([k]) => k);
  return (
    <span className={styles.health} data-tone={tone} role="status" aria-live="polite"
      title={down.length ? `Unavailable right now: ${down.join(", ")}` : "D3, the routing preview and all three LLMs answer"}>
      <span className={styles.healthDot} aria-hidden="true" />{text}
    </span>
  );
}

/** The landing page is another origin, so its localStorage theme is not shared: hand the theme over as ?theme=. */
function backHref(landingUrl: string, theme: Theme) {
  try {
    const u = new URL(landingUrl, location.href);
    u.searchParams.set("theme", theme);
    return u.toString();
  } catch { return landingUrl; }
}

export function TopBar({ stats, totals, health, theme, onTheme, landingUrl }: { stats: Stats | null; totals: Totals; health: Health | null; theme: Theme; onTheme: (t: Theme) => void; landingUrl?: string }) {
  const s = stats ?? {};
  const c = s.counts;
  const ready = (s.turns ?? 0) > 0;
  const t = totals;
  return (
    <header className={styles.bar}>
      <div className={styles.brand}>
        {landingUrl && (
          <a className={styles.back} href={backHref(landingUrl, theme)} aria-label="Back to all demos" title="All demos">
            <ArrowLeft size={16} aria-hidden="true" /><span className={styles.backText}>All demos</span>
          </a>
        )}
        <img className={styles.logo} src={amdLogo} alt="AMD" />
        <span className={styles.rule} aria-hidden="true" />
        <h1 title="vllm-sr routes each turn: Vela picks the model, D3 decides, the LLM only words the reply">Returns validator<span className={styles.sub}>vLLM Semantic Router on AMD Instinct MI300X</span></h1>
      </div>

      <div className={styles.stats} role="group" aria-label="Stats">
        <span className={styles.caption} data-group="chat">This chat</span>
        <span className={styles.caption} data-group="compare">{`All chats here (${fmtInt(t.chats)}): routed vs all on gpt-oss-120b`}</span>
        <span className={styles.divider} aria-hidden="true" />

        <Stat label="D3 calls" hint="D3 calls in this chat and their median time">
          {ready ? fmtInt(s.d3_calls) : DASH}
          {ready && s.d3_ms_median != null && <span className={styles.unit}>{Math.round(s.d3_ms_median)} ms</span>}
        </Stat>
        <Stat label="Vela routing: 3B / 20B / 120B" hint="LLM-written replies and claim reads in this chat: Ministral 3B / gpt-oss-20b / gpt-oss-120b">
          {ready && c ? <span className={styles.split}>
            <span data-tier="s">{fmtInt(c.ministral3b ?? 0)}</span><span className={styles.vs}>/</span>
            <span data-tier="m">{fmtInt(c.oss20b ?? 0)}</span><span className={styles.vs}>/</span>
            <span data-tier="l">{fmtInt(c.oss120b ?? 0)}</span></span> : DASH}
        </Stat>
        <Stat label="Blocked / off-topic" hint="Turns stopped by the guardrail, and off-topic turns, in this chat; both get a fixed reply with no model call">
          {!ready ? DASH : <>{fmtInt(s.blocked ?? 0)}<span className={styles.vs}>/</span>{fmtInt(s.off_topic ?? 0)}</>}
        </Stat>

        <Stat label="All chats: 3B / 20B / 120B" hint="Turns of every chat in this tab, per model Vela picked">
          {t.turns ? <span className={styles.split}>
            <span data-tier="s">{fmtInt(t.counts.ministral3b)}</span><span className={styles.vs}>/</span>
            <span data-tier="m">{fmtInt(t.counts.oss20b)}</span><span className={styles.vs}>/</span>
            <span data-tier="l">{fmtInt(t.counts.oss120b)}</span></span> : DASH}
        </Stat>
        <Compare label="Model time" pair={t.seconds} fmt={(n) => `${n.toFixed(1)} s`}
          hint="All model calls (Vela routing, D3, the picked LLMs) against sending every turn to gpt-oss-120b alone (measured)" />
        <Compare label="LLM tokens" pair={t.tokens} fmt={fmtCompact}
          hint="LLM tokens, routed against every turn on gpt-oss-120b (measured). D3 reads tokens too and writes none." />
        <Compare label="$ per 1M chats" pair={t.usd} fmt={(n) => `$${fmtCompact(Math.round(n))}`}
          hint={`GPU cost per million chats like these, at $${s.gpu_usd_per_hour ?? 2.59} per MI300X hour`} />
      </div>

      <div className={styles.actions}>
        <HealthBadge health={health} />
        <ThemeSwitch theme={theme} iconOnly variant="rise" onThemeChange={(next) => onTheme(next)} />
      </div>
    </header>
  );
}
