// Coordinates stay in page space while the camera frames the impact.
const unit = n => Math.max(0, Math.min(1, n));
const smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

export function launchFromButton({ root, layer, world, player, icon, mark, landing, size, done }) {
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
  const endScroll = Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight,
    Math.max(landing.y - innerHeight * .58, Math.min(startScroll, landing.y - innerHeight * .28))));
  const rootBox = root.getBoundingClientRect();
  const arrow = icon.cloneNode(true);
  arrow.classList.add("descent-launch-arrow");
  arrow.style.color = getComputedStyle(icon).color;
  arrow.style.width = source.width + "px";
  arrow.style.height = source.height + "px";
  layer.append(arrow);

  const html = document.documentElement;
  html.classList.add("descent-launching");
  root.style.transformOrigin = (targetX - rootBox.left) + "px " + (targetY - startScroll - rootBox.top) + "px";
  player.style.transformOrigin = "center";
  let frame;
  function clean() {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", finish);
    arrow.remove();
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
    const flight = unit((ms - 90) / 410);
    const jump = unit((ms - 500) / 570);
    const settle = unit((ms - 1070) / 240);
    const zoom = 1 + .2 * smooth(unit(ms / 540)) * (1 - smooth(unit((ms - 720) / 670)));
    const camera = mix(startScroll, endScroll, smooth(unit(ms / 720)));
    if (Math.abs(scrollY - camera) > .5) window.scrollTo({ top: camera, behavior: "instant" });
    layer.style.transformOrigin = targetX + "px " + (targetY - scrollY) + "px";
    root.style.transform = layer.style.transform = 'scale(' + zoom + ')';
    world.style.transform = 'translateY(' + -scrollY + 'px)';

    const travel = flight * flight;
    const aim = smooth(unit(ms / 240));
    const ax = mix(fromX, targetX - Math.cos(angle) * tip, travel);
    const ay = mix(fromY, targetY - Math.sin(angle) * tip, travel);
    arrow.style.transform = `translate(${ax - source.width / 2}px,${ay - scrollY - source.height / 2}px) rotate(${turn * aim}deg)`;
    arrow.style.opacity = 1 - smooth(unit((ms - 500) / 120));

    const hit = ms >= 500;
    if (hit) html.classList.add("descent-launched");
    player.style.opacity = hit ? "1" : "0";
    const cx = mix(targetX, landing.x, jump);
    const cy = mix(targetY, landing.y, jump) - 4 * jump * (1 - jump) * (size * 2.4);
    const growth = mix(diameter / size, 1, smooth(unit(jump * 1.9)));
    const squash = .13 * Math.sin(Math.PI * settle);
    player.style.transform = `translate(${cx - size / 2}px,${cy - size / 2 + squash * size / 2}px) scale(${growth * (1 + squash)},${growth * (1 - squash)})`;
    player.style.setProperty("--eye-opacity", smooth(unit((ms - 605) / 185)));
    if (ms < 1390) frame = requestAnimationFrame(draw);
    else finish();
  }
  window.addEventListener("resize", finish, { once: true });
  draw(began);
  return clean;
}
