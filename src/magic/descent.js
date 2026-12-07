import { launchFromButton } from "./launch";
import { measurePlatforms } from "./platforms";
import { createSprings } from "./springs";
import { createStars } from "./stars";
import { createDrones } from "./drones";

const SIZE = 24, STEP = 1 / 120;
const IMPACT_SECONDS = .64;
const TUTORIAL_HOLD_SECONDS = 3;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const keyMap = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  Space: "jump", ArrowUp: "jump", KeyW: "jump", ArrowDown: "drop", KeyS: "drop" };

export function startDescent(course, { onStars, onLose, onExit, arrow, trigger, onTutorial, t }) {
  const root = document.getElementById("root");
  const html = document.documentElement;
  const previousScroll = scrollY;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const start = root.querySelector(`[data-ledge="${course[0].id}"]`);
  const finish = root.querySelector(`[data-ledge="${course.at(-1).id}"]`);
  // Finish any entry animation already in flight before measuring ink positions.
  for (const animation of root.getAnimations({ subtree: true })) {
    if (animation.effect?.getKeyframes().some(k => k.translate)) animation.finish();
  }

  let surfaces, first, goal, ground, checkpoint, floor, width, height, viewHeight, heroBottom;
  let x, y, vx = 0, vy = 0, camera = previousScroll;
  let time = 0, facing = 1, grace = 0, buffer = 0;
  let squash = 0, squashSpeed = 0, playing = false, over = false, dirty = false;
  let cancelLaunch = null;
  let landingAge = 1, reboundHeight = 0;
  let collected = 0;
  let protection = 0;
  let impactElapsed = null;
  const impactZoom = [];
  let frameId, prevTime;
  const keys = new Map(), controller = new AbortController();
  const options = { signal: controller.signal };
  const held = action => [...keys.values()].includes(action);
  const topAt = (s, center) => s.y + clamp(center - s.x, 0, s.width) * s.slope;
  const under = s => x + SIZE - 3 > s.x && x + 3 < s.x + s.width;
  const originalText = new Map();
  function restoreText() {
    for (const [run, node] of originalText) run.replaceWith(node);
    originalText.clear();
  }
  function measure() {
    const oldWidth = width, oldHeight = height;
    surfaces = measurePlatforms(root, originalText);
    first = surfaces.find(s => start.contains(s.node));
    goal = surfaces.find(s => s.node === finish);
    if (!first || !goal) {
      restoreText();
      throw Error("Missing start or finish in portfolio");
    }
    heroBottom = start.closest("section").getBoundingClientRect().bottom + scrollY;
    width = html.clientWidth;
    viewHeight = window.innerHeight;
    height = html.scrollHeight;
    floor = { x: 0, y: height, width, slope: 0 };
    const same = old => surfaces.find(s => s.node === old?.node && s.offset === old.offset);
    checkpoint = same(checkpoint) || first;
    if (oldWidth) {
      const surface = same(ground);
      if (surface) {
        const fraction = clamp((x + SIZE / 2 - ground.x) / ground.width, 0, 1);
        x = clamp(surface.x + surface.width * fraction - SIZE / 2, 0, width - SIZE);
        y = topAt(surface, x + SIZE / 2) - SIZE;
      } else {
        x = clamp(x * width / oldWidth, 0, width - SIZE);
        y = clamp(y * height / oldHeight, 0, height - SIZE);
      }
      ground = surface;
    }
  }
  measure();
  const layer = document.createElement("div");
  layer.className = "descent-layer";
  layer.setAttribute("aria-hidden","true");
  const world = document.createElement("div");
  world.className = "descent-world";
  const sky = document.createElement("div");
  sky.className = "descent-sky";
  layer.append(sky, world);
  document.body.append(layer);
  function add(className, parent = world) {
    const el = document.createElement("div");
    el.className = className;
    parent.append(el);
    return el;
  }
  const player = add("descent-dot");
  const springs = createSprings(reduced);
  const drones = createDrones(className => add(className, sky), reduced);
  let moving = springs.prepareTerrain(surfaces);
  const stars = createStars(world, arrow);
  let panels = [];
  html.classList.add("descent-active");
  const wasInert = root.inert;
  root.inert = true;

  function spawn(surface, center = surface.x + surface.width * .35) {
    ground = surface;
    x = clamp(center - SIZE / 2, 0, width - SIZE);
    y = topAt(surface, x + SIZE / 2) - SIZE;
    vx = vy = squash = squashSpeed = buffer = 0;
    grace = .1; landingAge = 1;
  }
  function respawn() {
    protection = 1.5;
    clearInput(); spawn(checkpoint);
  }
  function press(id, action) {
    if (cancelLaunch || over || keys.has(id)) return;
    if (action === "jump" && !held("jump")) buffer = .16;
    if (action === "drop" && ground && ground !== floor) {
      ground = null;
      y += 3; vy = 100; grace = buffer = 0;
    }
    keys.set(id, action);
    playing = true;
  }
  function release(id) { keys.delete(id); }
  function clearInput() { keys.clear(); buffer = 0; }
  window.addEventListener("keydown", e => {
    if (e.key === "Escape" && (!over || impactElapsed !== null)) { e.preventDefault(); onExit(); return; }
    if (!keyMap[e.code] || over || e.metaKey || e.ctrlKey || e.altKey || (e.code === "Space" && e.target.closest("button"))) return;
    e.preventDefault(); press(e.code, keyMap[e.code]);
  }, options);
  window.addEventListener("keyup", e => release(e.code), options);
  window.addEventListener("blur", clearInput, options);
  document.addEventListener("visibilitychange", () => {clearInput(); prevTime = undefined;}, options);
  const invalidate = () => { dirty = true; };
  const observer = new ResizeObserver(invalidate);
  observer.observe(root);
  window.addEventListener("resize", invalidate, options);
  root.addEventListener("load", invalidate, { ...options, capture: true });
  document.fonts.addEventListener("loadingdone", invalidate, options);
  window.addEventListener("wheel", e => {if (!over || impactElapsed !== null) e.preventDefault();}, { ...options, passive: false });

  function particles(force) {
    if (reduced) return;
    for (let i = -2; i <= 2; i++) {
      const el = add("descent-dust");
      el.style.left = (x + SIZE / 2) + "px"; el.style.top = (y + SIZE) + "px";
      const animation = el.animate([{ transform: "translate(0,0)", opacity: .9 },
        { transform: `translate(${i * (8 + force * 10)}px,${-4 - Math.random() * 12}px)`, opacity: 0 }], { duration: 280, easing: "ease-out" });
      animation.onfinish = () => el.remove();
    }
  }
  function land(surface, top) {
    ground = surface;
    landingAge = 0; reboundHeight = 0;
    y = top - SIZE;
    if (vy > 110) {
      const impact = clamp(vy / 720, .16, 1);
      springs.strike(surface, 48 + 170 * impact);
      reboundHeight = 8 * impact * impact;
      squashSpeed = 3 + 7 * impact;
      particles(impact);
    }
    vy = 0;
    if (surface !== floor && !surface.motion) checkpoint = surface;
    if (surface === goal) {
      checkpoint = first;
      clearInput(); spawn(first);
      camera = clamp(y - viewHeight * .4, 0, Math.max(0, height - viewHeight));
    }
  }

  function lose() {
    over = true;
    impactElapsed = 0;
    onTutorial(false);
    arrow?.classList.remove("is-visible");
    clearInput();
    layer.classList.add("is-hit");
  }
  function pickup(star) {
    collected++;
    const burst = add("descent-pickup");
    burst.style.left = star.x + "px";
    burst.style.top = star.y + "px";
    if (!reduced) {
      add("pickup-flash descent-star-glyph", burst);
      for (let i = 0; i < 6; i++) {
        const spark = add("pickup-spark", burst);
        spark.style.setProperty("--angle", (i * 60 + 15) + "deg");
        spark.style.setProperty("--reach", (i % 2 ? 31 : 43) + "px");
      }
    }
    const label = add("pickup-points", burst);
    label.textContent = (star.secret ? t("secret") + " " : "") + "+1 ";
    add("descent-star-glyph", label);
    label.animate([
      { opacity: 1, translate: "-50% -100%" },
      { opacity: 1, offset: .48 },
      { opacity: 0, translate: reduced ? "-50% -100%" : "-50% calc(-100% - 24px)" }
    ], { duration: 720, easing: "ease-out" }).onfinish = () => burst.remove();
    onStars(collected);
  }

  function walkSupport(center) {
    if (center >= ground.x && center <= ground.x + ground.width) return ground;
    // Two words on the same line can have slightly different ink heights.
    const edge = topAt(ground, center);
    let next = under(ground) ? ground : null;
    let distance = next ? Math.abs(center - clamp(center, ground.x, ground.x + ground.width)) : Infinity;
    for (const surface of surfaces) {
      if (surface === ground || !under(surface) || Math.abs(topAt(surface, center) - edge) > 6) continue;
      const gap = Math.abs(center - clamp(center, surface.x, surface.x + surface.width));
      if (gap < distance) { next = surface; distance = gap; }
    }
    return next;
  }

  function tick(dt) {
    landingAge += dt;
    if (playing) {
      const previousTime = time;
      time += dt;
      if (previousTime < TUTORIAL_HOLD_SECONDS && time >= TUTORIAL_HOLD_SECONDS) onTutorial(false);
    }

    protection = Math.max(0, protection - dt);
    for (const surface of moving) {
      const m = surface.motion;
      const phase = (1 - Math.cos(Math.max(0, time - m.delay) * m.rate)) / 2;
      const nextY = m.baseY + phase * m.travelY;
      m.dy = nextY - surface.y;
      surface.y = nextY;
    }
    grace = ground ? .115 : Math.max(0, grace - dt);
    if ((grace && buffer) || (ground && held("jump"))) {
      springs.strike(ground, -72);
      vy = held("jump") ? -540 : -370;
      ground = null; buffer = grace = 0; squash = -.16; squashSpeed = 0;
    }
    buffer = Math.max(0, buffer - dt);
    const dir = Number(held("right")) - Number(held("left"));
    if (dir) facing = dir;
    const accel = ground ? 3000 : 2100;
    vx += clamp(dir * 385 - vx, -accel * dt, accel * dt);
    x = clamp(x + vx * dt, 0, width - SIZE);
    if (ground && vx) {
      const next = walkSupport(x + SIZE / 2);
      if (!next) ground = null;
      else if (next !== ground) land(next, topAt(next, x + SIZE / 2));
    }
    if (ground) y = topAt(ground, x + SIZE / 2) - SIZE;
    else {
      const bottom = y + SIZE;
      // Releasing early cuts the jump; a short window near the apex makes steering easier.
      let gravity = 1620;
      if (vy < 0 && !held("jump")) gravity = 2850;
      else if (held("jump") && Math.abs(vy) < 90) gravity = 1050;
      vy += gravity * dt;
      y += vy * dt;
      if (vy >= 0) {
        let hit = null, nearest = Infinity;
        for (const surface of surfaces) {
          if (!under(surface)) continue;
          const top = topAt(surface, x + SIZE / 2);
          const previousTop = top - (surface.motion?.dy || 0);
          if (bottom <= previousTop + .5 && y + SIZE >= top && top < nearest) {
            hit = surface; nearest = top;
          }
        }
        if (hit) land(hit, nearest);
        else if (y + SIZE >= height && checkpoint.y >= goal.y - viewHeight) land(floor, height);
        else if (y > height || y - checkpoint.y > Math.max(viewHeight, 800)) {
          respawn();
        }
      }
    }
    const stretch = ground ? 0 : -.12 * Math.min(Math.abs(vy) / 530, 1);
    squashSpeed += (330 * (stretch - squash) - 17 * squashSpeed) * dt;
    squash += squashSpeed * dt;
    if (!over) {
      stars.collect(x + SIZE / 2, y + SIZE / 2, pickup);
      if (playing && drones.tick(dt, time, x + SIZE / 2, y + SIZE / 2 - camera, width, viewHeight, protection > 0)) {
        lose();
        return;
      }
    }
    springs.tick(dt, ground);
  }
  function render() {
    const scroll = scrollY;
    world.style.transform = `translateY(${-scroll}px)`;
    springs.paint(scroll, viewHeight);
    drones.paint();
    if (!over) stars.guide(scroll, width, viewHeight, panels, x + SIZE / 2, y + SIZE / 2 - scroll);
    player.classList.toggle("is-protected", protection > 0);
    const s = reduced ? 0 : clamp(squash, -.22, .31);
    // The small visual rebound never locks out the next jump or drop.
    const phase = clamp((landingAge - .07) / .16, 0, 1);
    const hop = ground && !reduced ? 4 * reboundHeight * phase * (1 - phase) : 0;
    player.style.transform = `translate(${x}px,${y + springs.depth(ground) - hop}px) scale(${facing * (1 + s)},${1 - s})`;
  }
  function zoomToPlayer() {
    const dot = player.getBoundingClientRect();
    const cx = dot.left + dot.width / 2, cy = dot.top + dot.height / 2;
    for (const surface of [root, layer]) {
      const box = surface.getBoundingClientRect();
      const origin = (cx - box.left) + "px " + (cy - box.top) + "px";
      impactZoom.push(surface.animate([
        { transformOrigin: origin, transform: "scale(1)" },
        { transformOrigin: origin, transform: "scale(1.5)" },
      ], { duration: 540, easing: "cubic-bezier(.22,.68,.26,1)", fill: "forwards" }));
    }
  }
  function resetImpactZoom() {
    for (const animation of impactZoom.splice(0)) animation.cancel();
  }
  function impactFrame(now) {
    const dt = document.hidden ? 0 : Math.min((now - (prevTime ?? now)) / 1000, .05);
    prevTime = now;
    impactElapsed += dt;
    if (!reduced) drones.playImpact(dt, width, viewHeight);
    if (impactElapsed >= (reduced ? .22 : IMPACT_SECONDS)) {
      impactElapsed = null;
      onLose(collected);
      return;
    }
    frameId = requestAnimationFrame(impactFrame);
  }
  function frame(now) {
    if (dirty) {
      dirty = false; springs.reset(); measure();
      moving = springs.prepareTerrain(surfaces);
      stars.layout(surfaces, width, heroBottom, goal, x, y);
    }
    const dt = document.hidden ? 0 : Math.min((now - (prevTime ?? now)) / 1000, .05);
    prevTime = now;
    // Cover the full display interval, keeping each collision step at most 1/120 s.
    const steps = Math.ceil(dt / STEP);
    for (let i = 0; i < steps && !over; i++) tick(dt / steps);
    if (over) {
      render();
      if (!reduced) zoomToPlayer();
      frameId = requestAnimationFrame(impactFrame);
      return;
    }
    // A little camera slack keeps short hops from shaking the whole page.
    const feet = y + SIZE;
    const target = clamp(clamp(camera, feet - viewHeight * .49, feet - viewHeight * .33),
      0, Math.max(0, height - viewHeight));
    camera += (target - camera) * (1 - Math.exp(-7 * dt));
    if (Math.abs(scrollY - camera) >= .5) window.scrollTo({ top: camera, behavior: "instant" });
    render();
    frameId = requestAnimationFrame(frame);
  }
  const ui = [...document.querySelectorAll(".descent-hud,.descent-pad button")];
  const panelObserver = new ResizeObserver(measurePanels);
  function measurePanels() {
    panels = ui.map(el => el.getBoundingClientRect()).filter(r => r.width && r.height);
  }
  ui.forEach(el => panelObserver.observe(el));
  window.addEventListener("resize", measurePanels, options);
  measurePanels();
  const mark = root.querySelector("[data-launch-dot]");
  const icon = trigger?.querySelector("svg");
  function spawnOnIntroDivider() {
    const divider = surfaces.find(s => s.divider && s.node.id === "about" && s.offset === "Top");
    checkpoint = divider || first;
    spawn(checkpoint, checkpoint.x + checkpoint.width * .55);
  }
  spawnOnIntroDivider();
  stars.layout(surfaces, width, heroBottom, goal, x, y, true);
  onStars(collected);
  function beginPlay() {
    cancelLaunch = null;
    onTutorial(true);
    camera = clamp(scrollY, Math.max(0, y + SIZE - viewHeight * .49), Math.max(0, y + SIZE - viewHeight * .33));
    if (Math.abs(scrollY - camera) >= .5) window.scrollTo({ top: camera, behavior: "instant" });
    render();
    frameId = requestAnimationFrame(frame);
  }
  if (!reduced && icon && mark) {
    cancelLaunch = launchFromButton({ root, layer, world, player, icon, mark, size: SIZE,
      landing: { x: x + SIZE / 2, y: y + SIZE / 2 }, onLand: () => onTutorial(true), done: beginPlay });
  }
  if (!cancelLaunch) {
    html.classList.add("descent-launched");
    beginPlay();
  }
  return { press, release,
    restart() {
      cancelAnimationFrame(frameId);
      resetImpactZoom();
      impactElapsed = prevTime = null;
      layer.classList.remove("is-hit");
      over = playing = false; checkpoint = first; time = 0;
      collected = 0;
      protection = 0;
      springs.reset(); drones.reset(); measure();
      moving = springs.prepareTerrain(surfaces);
      world.querySelectorAll(".descent-pickup").forEach(el => el.remove());
      clearInput(); spawnOnIntroDivider();
      camera = clamp(y - viewHeight * .44, 0, Math.max(0, height - viewHeight));
      window.scrollTo({ top: camera, behavior: "instant" });
      stars.layout(surfaces, width, heroBottom, goal, x, y, true); onStars(collected);
      render();
      frameId = requestAnimationFrame(frame);
    },
    stop() {
      resetImpactZoom();
      cancelLaunch?.();
      cancelAnimationFrame(frameId); controller.abort(); observer.disconnect(); panelObserver.disconnect(); springs.reset();
      restoreText();
      layer.remove(); root.inert = wasInert;
      html.classList.remove("descent-active", "descent-launched");
      window.scrollTo({ top: previousScroll, behavior: "instant" });
    }
  };
}
