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

function Dialog({ children, close, onKeyDown, signInLabel }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className={signInLabel ? "magic-dialog magic-sign-in" : "magic-dialog magic-result"} ref={ref}
    aria-label={signInLabel} aria-labelledby={signInLabel ? undefined : "magic-title"} onKeyDown={onKeyDown}
    onClick={e => { if (signInLabel && e.target === e.currentTarget) close(); }}
    onCancel={e => { e.preventDefault(); close(); }}>
    {children}
  </dialog>;
}

export function Magic() {
  const { t } = useLanguage();
  const [dialog, setDialog] = useState(false);
  const [session, setSession] = useState({});
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [course, setCourse] = useState(null);
  const [stars, setStars] = useState(0);
  const [best, setBest] = useState(0);
  const [earnedBest, setEarnedBest] = useState(0);
  const [saveFailed, setSaveFailed] = useState(false);
  const [retry, setRetry] = useState(0);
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

  useEffect(() => {
    if (earnedBest <= best || !session.logoutToken) return;
    let active = true;
    setSaveFailed(false);
    fetch("/magic/record", {
      method: "POST", keepalive: true,
      headers: { "Content-Type": "application/json", "X-Session-Token": session.logoutToken },
      body: JSON.stringify({ stars: earnedBest }),
    }).then(async response => {
      if (!response.ok) throw Error("Record unavailable");
      const record = await response.json();
      if (active) setBest(previous => Math.max(previous, record.bestStars));
    }).catch(() => { if (active) setSaveFailed(true); });
    return () => { active = false; };
  }, [earnedBest, best, session.logoutToken, retry]);

  async function activate() {
    if (busy.current) return;
    if (mirror) { setDialog(true); return; }
    busy.current = true;
    setPending(true);
    try {
      const auth = await readSession();
      setSession(auth);
      if (!auth.authenticated) { setDialog(true); return; }
      setBest(previous => Math.max(previous, auth.bestStars ?? 0));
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

  function replay() {
    setResult(null);
    engine.current?.restart();
    requestAnimationFrame(() => hud.current?.focus({ preventScroll: true }));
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
        t, onTutorial: setTutorial, onLose: setResult, onExit: exit, arrow: arrow.current, trigger: button.current,
        onStars(value) {
          setStars(value);
          setEarnedBest(previous => Math.max(previous, value));
        },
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
      {dialog && <Dialog close={exit} signInLabel={t("signIn")}>
        {(notice || session.configured === false) && <p role="status">{notice ? t(notice) : t("loginUnavailable")}</p>}
        {session.configured !== false && <a className="magic-primary" href={loginUrl}>{t("signIn")} <ArrowUpRight size={16}/></a>}
        {session.configured === false && <button className="magic-primary" onClick={exit}>{t("close")}</button>}
      </Dialog>}
      {course && <>
        <LandingTutorial visible={tutorial} />
        <span className="sr-only" role="status">{tutorial && <>
          <span className="keyboard-key">{t("controlsHint")}</span><span className="touch-key">{t("touchHint")}</span>
        </>}</span>
        <div className="descent-hud" ref={hud} tabIndex={-1} aria-label={t("gameName")}>
          <span className="descent-brand">rk<span>.</span></span>
          <dl className="descent-scores">
            <div><dt>{t("best")}</dt><dd>{best}</dd></div>
            <div>
              <dt><span className="hud-star" aria-hidden="true">{STAR_GLYPH}</span><span className="sr-only">{t("starsCollected")}</span></dt>
              <dd key={stars} className="descent-count" data-picked={stars ? "" : undefined}>{stars}</dd>
            </div>
          </dl>
          <form method="post" action="/auth/logout">
            <input type="hidden" name="token" value={session.logoutToken || ""}/>
            <button type="submit" aria-label={t("logOut")} title={t("logOut")}><LogOut size={15}/></button>
          </form>
          <button onClick={exit} aria-label={t("exitGame")} title={t("exitShortcut")}><X size={18}/></button>
        </div>
        <span ref={arrow} className="descent-guide" aria-hidden="true">
          <span className="descent-guide-star descent-star-glyph">{STAR_GLYPH}</span>
        </span>
        <div className="descent-pad">
          {[[ArrowLeft,"left",t("left")],[ArrowRight,"right",t("right")],[ArrowDown,"drop",t("drop")],[ArrowUp,"jump",t("jump")]].map(([Icon,key,label]) =>
            <button key={key} aria-label={label} data-control={key}
              onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); engine.current?.press(e.pointerId,key); }}
              onLostPointerCapture={e => engine.current?.release(e.pointerId)}><Icon size={20}/></button>)}
        </div>
      </>}
      {result !== null && <Dialog close={exit} onKeyDown={e => {
        if (e.code === "KeyR" && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
          e.preventDefault();
          replay();
        }
      }}>
        <button className="magic-close" onClick={exit} aria-label={t("portfolio")} title={t("portfolio")}><X size={18}/></button>
        <h2 id="magic-title">{t("gameOver")}<span className="sr-only">. {t("hitByShot")}</span></h2>
        <p className="descent-final-score"><span className="sr-only">{t("starsCollected")} </span><strong>{result}</strong> <span className="descent-star-glyph" aria-hidden="true">{STAR_GLYPH}</span></p>
        {saveFailed && <p role="status">{t("saveFailed")} <button className="record-retry" onClick={() => setRetry(n => n + 1)}>{t("retry")}</button></p>}
        <button className="magic-primary" aria-keyshortcuts="R" title={t("playAgain") + " (R)"} onClick={replay}>{t("playAgain")}</button>
      </Dialog>}
    </>, document.body)}
  </>;
}
