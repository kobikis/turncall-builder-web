// When the caller's turn ends, and when the call ends (#63). Top-level agent
// settings, all optional: a blank field is TurnCall's default.
import { NumberField } from "./SettingFields";

type Cfg = Record<string, any>;

// Deepgram Flux (turncall#204) decides the end of a turn itself: TurnCall builds
// no Smart Turn for it and reads no silence window — unless `stt.flux_turns` is
// "smart_turn" (turncall#503), where Smart Turn decides and Flux transcribes.
const isFlux = (cfg: Cfg) =>
  (cfg.stt?.provider || "deepgram") === "deepgram" && String(cfg.stt?.model ?? "").startsWith("flux");

// Wait reassurance (turncall#505, #506): cascade, or gpt-live with a client
// delegate. TurnCall 422s it on any other S2S agent, naming the field.
const reassures = (cfg: Cfg, isS2S: boolean) => !isS2S || cfg.s2s?.provider === "openai_live";

export function TurnTaking({ cfg, isS2S, editable, onSet }: {
  cfg: Cfg;
  isS2S: boolean;
  editable: boolean;
  /** undefined / "" removes the key. */
  onSet: (key: string, value: unknown) => void;
}) {
  const smartTurn = cfg.smart_turn_detection !== false;
  const bargeIn = cfg.interruption_enabled !== false;
  const greetingInterruptible = cfg.greeting_interruptible !== false;
  const flux = isFlux(cfg);
  // On Flux, Smart Turn decides only when opted in; elsewhere, unless turned off.
  const fluxSmartTurn = flux && cfg.stt?.flux_turns === "smart_turn";
  const smartTurnDecides = flux ? fluxSmartTurn : smartTurn;
  const setFluxTurns = (smart: boolean) => {
    const { flux_turns: _, ...stt } = cfg.stt ?? {};
    onSet("stt", smart ? { ...stt, flux_turns: "smart_turn" } : stt);
    // Smart Turn on Flux needs smart_turn_detection on, which is its default.
    if (smart) onSet("smart_turn_detection", undefined);
  };
  const wait = cfg.wait_reassurance ?? {};
  // A checkbox's "on" is TurnCall's default, so it is the key removed.
  const toggle = (key: string, on: boolean) => onSet(key, on ? undefined : false);

  return (
    <>
      {isS2S ? (
        <p className="hint">
          Speech-to-speech: the realtime model decides when the caller has finished and handles interruptions, so the turn-taking settings don't apply.
        </p>
      ) : (
        <>
          {flux && (
            <div className="field">
              <label htmlFor="cfg-flux-turns">Who decides the caller has finished</label>
              <select id="cfg-flux-turns" className="input" disabled={!editable}
                value={fluxSmartTurn ? "smart_turn" : "flux"}
                onChange={(e) => setFluxTurns(e.target.value === "smart_turn")}>
                <option value="flux">Deepgram Flux (its own end-of-turn model)</option>
                <option value="smart_turn">Smart Turn (Flux only transcribes)</option>
              </select>
              <p className="hint" style={{ margin: "4px 0 0" }}>
                {fluxSmartTurn
                  ? "Smart Turn judges whether the caller has finished; Flux's eager end-of-turn can't be combined with it."
                  : "Deepgram Flux decides when the caller has finished, so Smart Turn and the silence window don't apply."}
              </p>
            </div>
          )}
          <div className="radio-row">
            {!flux && (
              <label>
                <input type="checkbox" checked={smartTurn} disabled={!editable}
                  onChange={(e) => toggle("smart_turn_detection", e.target.checked)} />{" "}
                Smart Turn (an ML model judges whether the caller has finished)
              </label>
            )}
            <label>
              <input type="checkbox" checked={bargeIn} disabled={!editable}
                onChange={(e) => toggle("interruption_enabled", e.target.checked)} />{" "}
              Caller can interrupt the agent
            </label>
            <label>
              <input type="checkbox" checked={greetingInterruptible} disabled={!editable}
                onChange={(e) => toggle("greeting_interruptible", e.target.checked)} />{" "}
              Caller can interrupt the greeting (off: a noise as the call connects can't cut it off, but anything said over it is lost)
            </label>
          </div>
          {(!flux || fluxSmartTurn) && (
            <div style={{ display: "flex", gap: 12 }}>
              {smartTurnDecides ? (
                <NumberField id="cfg-st-stop" label="Smart Turn wait (s)" step="0.1"
                  value={cfg.smart_turn_stop_secs} placeholder="1.0" disabled={!editable}
                  hint="How long silence lasts before an unsure model ends the turn anyway."
                  onChange={(v) => onSet("smart_turn_stop_secs", v)} />
              ) : (
                <NumberField id="cfg-silence" label="Silence window (ms)"
                  value={cfg.silence_timeout_ms} placeholder="800" disabled={!editable}
                  hint="Silence that ends the caller's turn."
                  onChange={(v) => onSet("silence_timeout_ms", v)} />
              )}
            </div>
          )}
        </>
      )}
      {reassures(cfg, isS2S) && (
        <div className="radio-row">
          <label>
            <input type="checkbox" checked={wait.enabled === true} disabled={!editable}
              onChange={(e) => onSet("wait_reassurance", e.target.checked ? { ...wait, enabled: true } : undefined)} />{" "}
            Reassure a caller waiting on a slow tool (the agent says a short line in its own words, or stays silent)
          </label>
          {wait.enabled === true && (
            <NumberField id="cfg-wait-interval" label="Reassure every (s)"
              value={wait.interval_secs} placeholder="10" min={1} max={300} disabled={!editable}
              hint={isS2S ? "GPT-Live: the delegate decides and GPT-Live says it. Needs at least one tool." : "While an async tool runs. 1–300."}
              onChange={(v) => onSet("wait_reassurance", v === "" ? { enabled: true } : { enabled: true, interval_secs: v })} />
          )}
        </div>
      )}
      <div style={{ display: "flex", gap: 12 }}>
        <NumberField id="cfg-idle" label="Idle check-in (ms, 0 = off)"
          value={cfg.user_idle_timeout_ms} placeholder="10000" disabled={!editable}
          hint="After this much caller silence the agent checks in; a second silence ends the call."
          onChange={(v) => onSet("user_idle_timeout_ms", v)} />
        <NumberField id="cfg-max-dur" label="Max call duration (s)"
          value={cfg.max_call_duration_seconds} placeholder="3600" disabled={!editable}
          onChange={(v) => onSet("max_call_duration_seconds", v)} />
      </div>
      <div style={{ display: "flex", gap: 12 }}>
        <div className="field" style={{ flex: 2 }}>
          <label htmlFor="cfg-idle-msg">Idle check-in message</label>
          <input id="cfg-idle-msg" className="input" value={String(cfg.idle_message ?? "")}
            placeholder="Are you still there?" disabled={!editable || isS2S}
            onChange={(e) => onSet("idle_message", e.target.value)} />
          {isS2S && <p className="hint" style={{ margin: "4px 0 0" }}>Speech-to-speech: the model words the check-in itself.</p>}
        </div>
        <div className="field" style={{ flex: 1 }}>
          <label htmlFor="cfg-lang">Language</label>
          <input id="cfg-lang" className="input" value={String(cfg.language ?? "")}
            placeholder="en" disabled={!editable}
            onChange={(e) => onSet("language", e.target.value.trim())} />
        </div>
      </div>
    </>
  );
}
