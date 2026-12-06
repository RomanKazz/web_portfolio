import { messages } from "../messages";
import { useLanguage } from "@/language";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, LogOut, X } from "lucide-react";
import { STAR_GLYPH } from "../magic/stars";
import { startDescent } from "../magic/descent";
import "../magic/descent.css";

const hostedUrl = import.meta.env.VITE_MAGIC_URL;
const mirror = hostedUrl && new URL(hostedUrl, location.href).origin !== location.origin;
const loginUrl = mirror ? new URL("/auth/yandex", hostedUrl).href : "/auth/yandex";

// Flask includes the current session with the page. Vite development uses its proxy.
const initialSession = JSON.parse(document.getElementById("magic-session")?.textContent || "null");
async function readSession(signal) {
  if (initialSession) return initialSession;
  const response = await fetch("/auth/session", { signal, cache: "no-store" });
  if (!response.ok) throw Error("Session unavailable");
  return response.json();
}

const serverNotices = new Map(["loginSetup", "loginExpired", "loginCancelled", "loginFailed", "logoutFailed"]
  .map(key => [messages[key][0], key]));

function LandingTutorial({ visible }) {
  const { t } = useLanguage();
  return createPortal(<div className="landing-tutorial" data-visible={visible} aria-hidden="true">
    <span className="tutorial-keys">
      {[["W","↑"],["A","←"],["S","↓"],["D","→"]].map(([key, direction]) =>
        <kbd key={key}><span className="keyboard-key">{key}</span><span className="touch-key">{direction}</span></kbd>)}
    </span>
    <span>{t("move")}</span>
    <span className="tutorial-objectives">
      <span>{t("collect")} <b className="descent-star-glyph">{STAR_GLYPH}</b></span>
      <span>{t("dodge")} <i className="tutorial-shot" /></span>
    </span>
  </div>, document.getElementById("about"));
}

function Dialog({ children, close }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="magic-dialog" ref={ref} aria-labelledby="magic-title"
    onCancel={e => { e.preventDefault(); close(); }}>
    {children}
  </dialog>;
}

function PersonalRecord({ score, token }) {
  const { t } = useLanguage();
  const [best, setBest] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    fetch("/magic/record", {
      method: "POST", keepalive: true,
      headers: { "Content-Type": "application/json", "X-Session-Token": token },
      body: JSON.stringify({ score }),
    }).then(async response => {
      if (!response.ok) throw Error();
      const data = await response.json();
      if (active) setBest(data.best);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [score, token, attempt]);
  if (failed) return <p>{t("saveFailed")} <button className="record-retry" onClick={() => setAttempt(n => n + 1)}>{t("retry")}</button></p>;
  return <p role="status">{best === null ? t("saving") : `${t("best")} ${best} ${t("points")}`}</p>;
}

export function Magic() {
  const { language, t } = useLanguage();
  const [dialog, setDialog] = useState(false);
  const [session, setSession] = useState({});
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [course, setCourse] = useState(null);
  const [status, setStatus] = useState({});
  const [tutorial, setTutorial] = useState(false);
  const [result, setResult] = useState(null);
  const button = useRef(null), engine = useRef(null), hud = useRef(null);
  const busy = useRef(false), arrow = useRef(null);

  useEffect(() => {
    const url = new URL(location.href);
    if (!url.searchParams.has("magic") || mirror) return;
    const controller = new AbortController();
    readSession(controller.signal).then(data => {
        if (controller.signal.aborted) return;
        setSession(data);
        setNotice(serverNotices.get(data.message) || data.message || (data.authenticated ? "signedIn" : ""));
        setDialog(!data.authenticated || Boolean(data.message));
        url.searchParams.delete("magic");
        history.replaceState(null, "", url.pathname + url.search + url.hash);
        button.current?.focus({ preventScroll: true });
      }).catch(e => { if (e.name !== "AbortError") setNotice("sessionFailed"); });
    return () => controller.abort();
  }, []);

  async function activate() {
    if (busy.current) return;
    if (mirror) { setDialog(true); return; }
    busy.current = true;
    setPending(true);
    try {
      const auth = await readSession();
      setSession(auth);
      if (!auth.authenticated) { setDialog(true); return; }
      if (auth.course) { setCourse(auth.course); return; }
      const response = await fetch("/magic/level", { cache: "no-store" });
      if (response.status === 401) {
        setSession({ configured: auth.configured });
        setDialog(true);
      } else {
        if (!response.ok) throw Error();
        setCourse(await response.json());
      }
    } catch { setNotice("levelFailed"); }
    finally { setPending(false); busy.current = false; }
  }

  function exit() {
    setResult(null);
    setCourse(null);
    setTutorial(false);
    setDialog(false);
    requestAnimationFrame(() => button.current?.focus({ preventScroll: true }));
  }
  useLayoutEffect(() => {
    if (!course) return;
    try {
      engine.current = startDescent(course, {
        t, onTutorial: setTutorial, onStatus: setStatus, onLose: setResult, onExit: exit, arrow: arrow.current, trigger: button.current,
      });
      hud.current?.focus({ preventScroll: true });
    } catch (error) {
      console.error(error);
      setNotice("refresh");
      setCourse(null);
    }
    return () => { engine.current?.stop(); engine.current = null; };
  }, [course, t]);

  return <>
    <button ref={button} className="text-link magic-trigger" onClick={activate} disabled={pending}>
      Magic <ArrowUpRight size={14} />
    </button>
    {notice && !dialog && <small className="magic-notice" role="status">{t(notice)}</small>}
    {createPortal(<>
      {dialog && <Dialog close={exit}>
        <button className="magic-close" aria-label={t("close")} onClick={exit}><X size={20}/></button>
        <h2 id="magic-title">{t("gameName")}<span>.</span></h2>
        <p>{t(notice) || (session.configured === false ? t("loginUnavailable") :
          t("loginHint"))}</p>
        {session.configured !== false && <a className="magic-primary" href={loginUrl}>{t("signIn")} <ArrowUpRight size={16}/></a>}
      </Dialog>}
      {course && <>
        <LandingTutorial visible={tutorial} />
        <span className="sr-only" role="status">{tutorial && <>
          <span className="keyboard-key">{t("controlsHint")}</span><span className="touch-key">{t("touchHint")}</span>
        </>}</span>
        <div className="descent-hud" ref={hud} tabIndex={-1} aria-label={t("gameName")}>
          <span className="descent-brand">rk<span>.</span></span>
          <div className="descent-readout"><strong>{status.chapter}</strong>
            <small>{t("difficulty")} {status.threat || 1}/5</small></div>
          <span key={status.collected || 0} className="descent-count" data-picked={status.collected ? "" : undefined} aria-label={t("starsCollected")}><b>{STAR_GLYPH}</b> {status.collected || 0}</span>
          <span className="descent-count" title={t("starScore")}>{status.score || 0} {t("pts")}</span>
          <form method="post" action="/auth/logout">
            <input type="hidden" name="token" value={session.logoutToken || ""}/>
            <button type="submit" aria-label={t("logOut")} title={t("logOut")}><LogOut size={15}/></button>
          </form>
          <button onClick={exit} aria-label={t("exitGame")} title={t("exitShortcut")}><X size={18}/></button>
        </div>
        <span ref={arrow} className="descent-guide" aria-hidden="true">
          <svg viewBox="0 0 36 36" fill="none" stroke="#302b26" strokeLinejoin="round">
            <path d="M18 34 Q17 34 16 32.7 L7.7 22 A13 13 0 1 1 28.3 22 L20 32.7 Q19 34 18 34Z"
              fill="#fff4dc" strokeWidth="2.6"/>
          </svg>
          <span className="descent-guide-star descent-star-glyph">{STAR_GLYPH}</span>
        </span>
        <div className="descent-pad">
          {[[ArrowLeft,"left",t("left")],[ArrowRight,"right",t("right")],[ArrowDown,"drop",t("drop")],[ArrowUp,"jump",t("jump")]].map(([Icon,key,label]) =>
            <button key={key} aria-label={label} data-control={key}
              onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); engine.current?.press(e.pointerId,key); }}
              onLostPointerCapture={e => engine.current?.release(e.pointerId)}><Icon size={20}/></button>)}
        </div>
      </>}
      {result && <Dialog close={exit}>
        <ArrowDown className="magic-finish-icon"/>
        <h2 id="magic-title">{t("hit")}<span>!</span></h2>
        <strong className="descent-final-score">{result.score} {t("points")}</strong>
        <p>{t("collectedLabel")} {result.collected}<br/>{t("timeLabel")} {result.seconds.toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} {t("lapLabel")} {result.lap}
          {result.secretFound && <><br/>{t("secretFound")}</>}</p>
        <PersonalRecord score={result.score} token={session.logoutToken}/>
        <button className="magic-primary" onClick={() => { setResult(null); engine.current?.restart(); hud.current?.focus({ preventScroll: true }); }}>{t("playAgain")}</button>
        <button className="magic-secondary" onClick={exit}>{t("portfolio")}</button>
      </Dialog>}
    </>, document.body)}
  </>;
}
