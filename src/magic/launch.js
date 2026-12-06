// Coordinates stay in page space while the camera frames the impact.
const unit = n => Math.max(0, Math.min(1, n));
const smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

const impactTime = 920;
const airTime = 1320;
const landingTime = impactTime + airTime;
const duration = landingTime + 770;
const easeCamera = t => t * t * t * (10 + t * (-15 + 6 * t));

export function launchFromButton({ root, layer, world, player, icon, mark, landing, size, onLand, done }) {
  const range = document.createRange();
  range.selectNodeContents(mark);
  const rect = range.getBoundingClientRect();
  const source = icon.getBoundingClientRect();
  if (!rect.width || !source.width) return null;

  const font = getComputedStyle(mark);
  const context = document.createElement("canvas").getContext("2d");
  context.font = [font.fontStyle, font.fontWeight, font.fontSize, font.fontFamily].join(" ");
  const ink = context.measureText(".");
  const diameter = Math.max(3, ink.actualBoundingBoxRight + ink.actualBoundingBoxLeft);
  const startScroll = scrollY;
  const targetX = rect.left + (ink.actualBoundingBoxRight - ink.actualBoundingBoxLeft) / 2;
  const targetY = rect.top + startScroll + (ink.fontBoundingBoxAscent ?? ink.actualBoundingBoxAscent)
    + (ink.actualBoundingBoxDescent - ink.actualBoundingBoxAscent) / 2;
  const fromX = source.left + source.width / 2;
  const fromY = source.top + startScroll + source.height / 2;
  const angle = Math.atan2(targetY - fromY, targetX - fromX);
  const turn = angle * 180 / Math.PI + 45; // The button glyph already points northeast.
  const tip = source.width * .35;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  const frameScroll = (y, fraction) => Math.max(0, Math.min(maxScroll, y - innerHeight * fraction));
  const impactScroll = Math.min(startScroll, frameScroll(targetY, .4));
  const cameraSlack = Math.min(56, innerHeight * .08);
  const rootBox = root.getBoundingClientRect();
  const rootTop = rootBox.top + startScroll;
  const rise = Math.min(85, innerHeight * .1);
  const drop = landing.y - targetY;
  // Choose the initial lift from the desired apex, even on a tall mobile hero.
  const lift = 2 * (rise + Math.sqrt(rise * Math.max(0, rise + drop)));
  function arc(t) {
    return { x: mix(targetX, landing.x, t), y: targetY - lift * t + (drop + lift) * t * t };
  }
  const effects = document.createElement("div");
  effects.className = "descent-launch-fx";
  world.append(effects);
  function effect(className, x, y) {
    const el = document.createElement("i");
    el.className = className;
    el.style.left = x + "px";
    el.style.top = y + "px";
    effects.append(el);
    return el;
  }
  const trail = Array.from({ length: 7 }, () => effect("launch-trail", 0, 0));
  function impact() {
    const ring = effect("launch-ring", targetX, targetY);
    ring.animate([{ scale: ".2", opacity: .95 }, { scale: "2.3", opacity: 0 }],
      { duration: 530, easing: "ease-out", fill: "forwards" });
    for (let i = 0; i < 9; i++) {
      const theta = i * 40 + 12;
      const spark = effect("launch-spark", targetX, targetY);
      spark.style.rotate = theta + "deg";
      const distance = i % 2 ? 35 : 49;
      spark.animate([{ transform: "translateX(5px) scaleX(.3)", opacity: 1 },
        { transform: "translateX(" + distance + "px) scaleX(.6)", opacity: 0 }],
        { duration: 420 + i % 3 * 80, easing: "ease-out", fill: "forwards" });
    }
  }
  function ripple() {
    for (const direction of [-1, 1]) {
      const wave = effect("launch-ripple", landing.x, landing.y + size / 2);
      wave.style.rotate = direction < 0 ? "180deg" : "0deg";
      wave.animate([{ transform: "translateX(0) scaleX(.08)", opacity: 0 },
        { transform: "translateX(9px) scaleX(.68)", opacity: .95, offset: .18 },
        { transform: "translateX(59px) scaleX(1)", opacity: 0 }],
        { duration: 630, easing: "ease-out", fill: "forwards" });
    }
  }
  const arrow = icon.cloneNode(true);
  arrow.classList.add("descent-launch-arrow");
  arrow.style.color = getComputedStyle(icon).color;
  arrow.style.width = source.width + "px";
  arrow.style.height = source.height + "px";
  layer.append(arrow);

  const html = document.documentElement;
  html.classList.add("descent-launching");
  let struck = false, landed = false;
  player.style.transformOrigin = "center";
  let frame;
  function clean() {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", finish);
    arrow.remove();
    effects.remove();
    for (const el of [root, layer, player]) {
      el.style.removeProperty("transform-origin");
      el.style.removeProperty("transform");
    }
    player.style.removeProperty("--eye-opacity");
    player.style.removeProperty("opacity");
    html.classList.remove("descent-launching");
  }
  function finish() {
    clean();
    html.classList.add("descent-launched");
    done();
  }
  const began = performance.now();
  function draw(now) {
    const ms = now - began;
    const flight = unit((ms - 190) / (impactTime - 190));
    const jump = unit((ms - impactTime) / airTime);
    const settle = unit((ms - landingTime) / 500);
    const focus = easeCamera(jump);
    const zoom = 1 + .52 * easeCamera(unit(ms / 1130))
      * (1 - easeCamera(unit((ms - 1390) / (duration - 1390))));
    const focusX = mix(targetX, landing.x, focus);
    const { x: cx, y: cy } = arc(jump);
    const focusY = mix(targetY, cy, smooth(unit(jump * 3)));
    // Start tracking only as the falling ball crosses the camera's resting band.
    const overflow = Math.max(0, cy + size / 2 - innerHeight * .44 - impactScroll);
    const follow = overflow < cameraSlack ? overflow ** 2 / (2 * cameraSlack) : overflow - cameraSlack / 2;
    const camera = Math.min(maxScroll, mix(startScroll, impactScroll, easeCamera(unit(ms / impactTime))) + follow * focus);
    if (Math.abs(scrollY - camera) > .5) window.scrollTo({ top: camera, behavior: "instant" });
    root.style.transformOrigin = (focusX - rootBox.left) + "px " + (focusY - rootTop) + "px";
    layer.style.transformOrigin = focusX + "px " + (focusY - scrollY) + "px";
    root.style.transform = layer.style.transform = 'scale(' + zoom + ')';
    world.style.transform = 'translateY(' + -scrollY + 'px)';

    const travel = flight * flight;
    const aim = smooth(unit(ms / 240));
    const ax = mix(fromX, targetX - Math.cos(angle) * tip, travel);
    const ay = mix(fromY, targetY - Math.sin(angle) * tip, travel);
    arrow.style.transform = `translate(${ax - source.width / 2}px,${ay - scrollY - source.height / 2}px) rotate(${turn * aim}deg)`;
    arrow.style.opacity = 1 - smooth(unit((ms - impactTime) / 160));

    if (!struck && ms >= impactTime) {
      struck = true;
      html.classList.add("descent-launched");
      impact();
    }
    if (!landed && ms >= landingTime) { landed = true; ripple(); onLand(); }
    player.style.opacity = struck ? "1" : "0";
    const growth = mix(diameter / size, 1, smooth(unit(jump * 2.5)));
    const squash = .24 * Math.sin(settle * Math.PI * 3) * (1 - settle) ** 2;
    const bounce = 12 * Math.sin(Math.PI * unit((settle - .23) / .77));
    player.style.transform = `translate(${cx - size / 2}px,${cy - size / 2 - bounce + squash * size / 2}px) scale(${growth * (1 + squash)},${growth * (1 - squash)})`;
    player.style.setProperty("--eye-opacity", smooth(unit((ms - impactTime - 100) / 240)));
    trail.forEach((el, i) => {
      const t = unit((ms - impactTime - (i + 1) * 22) / airTime);
      const p = arc(t);
      const taper = 1 - i / trail.length;
      el.style.transform = `translate(${p.x}px,${p.y}px) scale(${(.3 + taper * .65) * growth})`;
      el.style.opacity = .42 * taper * Math.sin(Math.PI * t);
    });
    if (ms < duration) frame = requestAnimationFrame(draw);
    else finish();
  }
  window.addEventListener("resize", finish, { once: true });
  draw(began);
  return clean;
}
