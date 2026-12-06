// The star has a 25px glyph. Reserve space for its shadow and for the travel
// of spring-loaded words and headings, even when they are currently at rest.
const MARGIN = 19;
const GUIDE_SIZE = 65;
const EDGE = Math.ceil(GUIDE_SIZE / 2) + 16;
const PANEL_GAP = Math.ceil(GUIDE_SIZE / 2) + 8;
export const STAR_GLYPH = "✦";
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

// Intersect the ray from the player to the star with the inset viewport.
// Slide along its perimeter if the HUD or touch buttons occupy that spot.
function placeGuide(arrow, x, y, playerX, playerY, width, height, panels) {
  const px = clamp(playerX, EDGE + 1, width - EDGE - 1);
  const py = clamp(playerY, EDGE + 1, height - EDGE - 1);
  const dx = x - px, dy = y - py;
  if (!dx && !dy) { arrow.classList.remove("is-visible"); return; }
  const tx = dx ? ((dx > 0 ? width - EDGE : EDGE) - px) / dx : Infinity;
  const ty = dy ? ((dy > 0 ? height - EDGE : EDGE) - py) / dy : Infinity;
  const t = Math.min(tx, ty);
  const targetX = px + t * dx, targetY = py + t * dy;
  let bestX = targetX, bestY = targetY, distance = Infinity;
  function consider(cx, cy) {
    if (cx < EDGE || cx > width - EDGE || cy < EDGE || cy > height - EDGE) return;
    const d = (cx - targetX) ** 2 + (cy - targetY) ** 2;
    if (d >= distance || panels.some(r => cx > r.left - PANEL_GAP && cx < r.right + PANEL_GAP &&
      cy > r.top - PANEL_GAP && cy < r.bottom + PANEL_GAP)) return;
    distance = d; bestX = cx; bestY = cy;
  }
  for (const ey of [EDGE, height - EDGE]) {
    consider(targetX, ey);
    for (const r of panels) { consider(r.left - PANEL_GAP, ey); consider(r.right + PANEL_GAP, ey); }
  }
  for (const ex of [EDGE, width - EDGE]) {
    consider(ex, targetY);
    for (const r of panels) { consider(ex, r.top - PANEL_GAP); consider(ex, r.bottom + PANEL_GAP); }
  }
  arrow.style.left = bestX + "px";
  arrow.style.top = bestY + "px";
  arrow.style.setProperty("--pin-turn", (Math.atan2(dy, dx) - Math.PI / 2) + "rad");
}

function findSpots(surfaces, width, first, goal) {
  const obstacles = surfaces.map(({ bounds, motion }) => ({
    ...bounds, top: bounds.top + Math.min(0, motion?.travelY ?? 0) - 10,
    bottom: bounds.bottom + Math.max(0, motion?.travelY ?? 0) + 15,
  }));
  const spots = [];
  for (const surface of surfaces) {
    const secret = surface.node.matches?.(".powerlifting-total strong") === true;
    if ((surface.motion && !secret) || surface.y < first.y - 10 || surface.y >= goal.y - 16) continue;
    const fractions = surface.width > 100 ? [.18, .5, .82] : [.5];
    for (const fraction of fractions) {
      const x = surface.x + surface.width * fraction;
      if (x < MARGIN || x > width - MARGIN) continue;
      const top = (surface.motion?.baseY ?? surface.y) + surface.width * fraction * surface.slope;
      // Each candidate is within a normal jump from its supporting ledge.
      for (const lift of [38, 55, 72]) {
        const y = top - lift;
        if (y < MARGIN || obstacles.some(r => x + MARGIN > r.left && x - MARGIN < r.right &&
            y + MARGIN > r.top && y - MARGIN < r.bottom)) continue;
        spots.push({ x, y, surface, fraction, lift, secret });
      }
    }
  }
  return spots;
}

export function createStars(world, arrow) {
  const el = document.createElement("span");
  el.className = "descent-star descent-star-glyph";
  el.textContent = STAR_GLYPH;
  arrow?.style.setProperty("--guide-size", GUIDE_SIZE + "px");
  world.append(el);
  let spots = [], active = null;
  const recent = [];

  function show(spot) {
    active = spot;
    el.hidden = !spot;
    if (!spot) return;
    el.style.left = spot.x + "px";
    el.style.top = spot.y + "px";
  }

  function select(x, y, opening = false) {
    // Favour a different part of the page, but avoid sending the player back
    // up past gaps that cannot be climbed. At the footer the next lap is above.
    const fresh = spots.filter(s => recent.every(p => Math.hypot(s.x - p.x, s.y - p.y) > 90));
    const ahead = fresh.filter(s => s.y >= y - 48 && Math.hypot(s.x - x, s.y - y) > 100);
    const near = ahead.filter(s => s.y < y + (opening ? 360 : Math.max(innerHeight * 1.35, 550)) &&
      (!opening || Math.abs(s.x - x) < 260));
    const candidates = near.length ? near : ahead.length ? ahead : fresh.length ? fresh : spots;
    // Leave the strip below the starting rail clear while the controls are visible.
    const clearOfHint = opening ? candidates.filter(s =>
      Math.abs(s.x - x) > 154 || s.y < y - MARGIN || s.y > y + 96) : candidates;
    const pool = clearOfHint.length ? clearOfHint : candidates;
    show(pool[Math.floor(Math.random() * pool.length)]);
  }

  return {
    layout(surfaces, width, first, goal, x, y, restart = false) {
      spots = findSpots(surfaces, width, first, goal);
      if (restart) recent.length = 0;
      const same = !restart && active && spots.find(s => s.surface.node === active.surface.node &&
        s.surface.offset === active.surface.offset && s.fraction === active.fraction && s.lift === active.lift);
      if (same) show(same);
      else select(x, y, restart);
    },
    collect(x, y, onPickup) {
      if (!active || Math.hypot(active.x - x, active.y - y) > 25) return;
      recent.push(active);
      if (recent.length > 6) recent.shift();
      onPickup(active);
      select(x, y);
    },
    guide(scroll, width, height, panels, playerX, playerY) {
      if (!active) { if (arrow) arrow.classList.remove("is-visible"); return; }
      const { x } = active, y = active.y - scroll;
      const covered = panels.some(r => x + MARGIN > r.left && x - MARGIN < r.right &&
        y + MARGIN > r.top && y - MARGIN < r.bottom);
      // Fade out only once the returning star is comfortably inside the viewport.
      const inset = MARGIN + (arrow?.classList.contains("is-visible") ? 10 : 0);
      const visible = !covered && y >= inset && y <= height - inset;
      el.hidden = covered;
      if (arrow) {
        arrow.classList.toggle("is-visible", !visible);
        if (!visible) placeGuide(arrow, x, y, playerX, playerY, width, height, panels);
      }
    },
  };
}
