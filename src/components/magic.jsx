import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, LogOut, X } from "lucide-react";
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
  if (failed) return <p>Не удалось сохранить рекорд. <button className="record-retry" onClick={() => setAttempt(n => n + 1)}>Повторить</button></p>;
  return <p role="status">{best === null ? "Сохраняем результат…" : `Личный рекорд · ${best} очков`}</p>;
}

export function Magic() {
  const [dialog, setDialog] = useState(false);
  const [session, setSession] = useState({});
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [course, setCourse] = useState(null);
  const [status, setStatus] = useState({});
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
        setNotice(data.message || (data.authenticated ? "Вход выполнен. Нажми Magic, чтобы начать спуск." : ""));
        setDialog(!data.authenticated || Boolean(data.message));
        url.searchParams.delete("magic");
        history.replaceState(null, "", url.pathname + url.search + url.hash);
        button.current?.focus({ preventScroll: true });
      }).catch(e => { if (e.name !== "AbortError") setNotice("Не удалось проверить вход. Нажми Magic ещё раз."); });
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
    } catch { setNotice("Не удалось загрузить уровень. Попробуй ещё раз."); }
    finally { setPending(false); busy.current = false; }
  }

  function exit() {
    setResult(null);
    setCourse(null);
    setDialog(false);
    requestAnimationFrame(() => button.current?.focus({ preventScroll: true }));
  }
  useLayoutEffect(() => {
    if (!course) return;
    try {
      engine.current = startDescent(course, {
        onStatus: setStatus, onLose: setResult, onExit: exit, arrow: arrow.current,
      });
      hud.current?.focus({ preventScroll: true });
    } catch (error) {
      console.error(error);
      setNotice("Уровень не загрузился. Обнови страницу.");
      setCourse(null);
    }
    return () => { engine.current?.stop(); engine.current = null; };
  }, [course]);

  return <>
    <button ref={button} className="text-link magic-trigger" onClick={activate} disabled={pending}>
      Magic <ArrowUpRight size={14} />
    </button>
    {notice && !dialog && <small className="magic-notice" role="status">{notice}</small>}
    {createPortal(<>
      {dialog && <Dialog close={exit}>
        <button className="magic-close" aria-label="Закрыть" onClick={exit}><X size={20}/></button>
        <h2 id="magic-title">Побег из портфолио<span>.</span></h2>
        <p>{notice || (session.configured === false ? "Вход через Яндекс пока не настроен." :
          "Войди через Яндекс. Затем нажми Magic ещё раз, чтобы прыгать по словам и картинкам портфолио.")}</p>
        {session.configured !== false && <a className="magic-primary" href={loginUrl}>Войти с Яндекс ID <ArrowUpRight size={16}/></a>}
      </Dialog>}
      {course && <>
        <div className="descent-hud" ref={hud} tabIndex={-1} aria-label="Побег из портфолио">
          <span className="descent-brand">rk<span>.</span></span>
          <div className="descent-readout"><strong>{status.chapter}</strong>
            <small>Сложность {status.threat || 1}/5</small></div>
          <span className="descent-count" aria-label="Собрано звёзд"><b>✦</b> {status.collected || 0}</span>
          <span className="descent-count" title="Очки за звёзды">{status.score || 0} оч.</span>
          <form method="post" action="/auth/logout">
            <input type="hidden" name="token" value={session.logoutToken || ""}/>
            <button type="submit" aria-label="Выйти из аккаунта" title="Выйти из аккаунта"><LogOut size={15}/></button>
          </form>
          <button onClick={exit} aria-label="Закончить игру и вернуться в портфолио" title="Закончить игру (Esc)"><X size={18}/></button>
        </div>
        <span ref={arrow} className="descent-guide" aria-hidden="true" hidden>
          <svg viewBox="0 0 36 36" fill="none" stroke="#302b26" strokeLinejoin="round">
            <path d="M18 34 Q17 34 16 32.7 L7.7 22 A13 13 0 1 1 28.3 22 L20 32.7 Q19 34 18 34Z"
              fill="#fff4dc" strokeWidth="2.6"/>
            <path className="descent-guide-star" d="M18 6.7 20.2 11.8 25.7 12.3 21.5 16 22.7 21.4 18 18.6 13.3 21.4 14.5 16 10.3 12.3 15.8 11.8Z"
              fill="#ffca28" strokeWidth="1.8"/>
          </svg>
        </span>
        <div className="descent-pad">
          {[[ArrowLeft,"left","Влево"],[ArrowRight,"right","Вправо"],[ArrowDown,"drop","Спуститься"],[ArrowUp,"jump","Прыжок"]].map(([Icon,key,label]) =>
            <button key={key} aria-label={label} data-control={key}
              onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); engine.current?.press(e.pointerId,key); }}
              onLostPointerCapture={e => engine.current?.release(e.pointerId)}><Icon size={20}/></button>)}
        </div>
      </>}
      {result && <Dialog close={exit}>
        <ArrowDown className="magic-finish-icon"/>
        <h2 id="magic-title">Попадание<span>!</span></h2>
        <strong className="descent-final-score">{result.score} очков</strong>
        <p>Собрано звёзд · {result.collected}<br/>
          Время · {result.seconds} с · Круг {result.lap}
          {result.secretFound && <><br/>Секрет «500 кг» найден</>}</p>
        <PersonalRecord score={result.score} token={session.logoutToken}/>
        <button className="magic-primary" onClick={() => { setResult(null); engine.current?.restart(); hud.current?.focus({ preventScroll: true }); }}>Ещё раз ↻</button>
        <button className="magic-secondary" onClick={exit}>В портфолио</button>
      </Dialog>}
    </>, document.body)}
  </>;
}
