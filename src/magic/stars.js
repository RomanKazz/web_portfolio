// The star has a 25px glyph. Reserve space for its shadow and for the travel
// of spring-loaded words and headings, even when they are currently at rest.
const MARGIN = 19;

function findSpots(surfaces, width, first, goal) {
  const obstacles = surfaces.map(({ bounds, motion }) => ({
    ...bounds, top: bounds.top - (motion ? 36 : 0) - 10, bottom: bounds.bottom + 15,
  }));
  const spots = [];
  for (const surface of surfaces) {
    if (surface.motion || surface.y < first.y - 10 || surface.y >= goal.y - 16) continue;
    const fractions = surface.width > 100 ? [.18, .5, .82] : [.5];
    for (const fraction of fractions) {
      const x = surface.x + surface.width * fraction;
      if (x < MARGIN || x > width - MARGIN) continue;
      const top = surface.y + surface.width * fraction * surface.slope;
      // Each candidate is within a normal jump from its supporting ledge.
      for (const lift of [38, 55, 72]) {
        const y = top - lift;
        if (y < MARGIN || obstacles.some(r => x + MARGIN > r.left && x - MARGIN < r.right &&
            y + MARGIN > r.top && y - MARGIN < r.bottom)) continue;
        spots.push({ x, y, surface, fraction, lift, secret: surface.node.matches?.(".powerlifting-total strong") === true });
      }
    }
  }
  return spots;
}

export function createStars(world, arrow) {
  const el = document.createElement("span");
  el.className = "descent-star";
  el.textContent = "✦";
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
    const pool = near.length ? near : ahead.length ? ahead : fresh.length ? fresh : spots;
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
    guide(scroll, width, height, panels) {
      if (!active) { if (arrow) arrow.hidden = true; return; }
      const { x } = active, y = active.y - scroll;
      const covered = panels.some(r => x + MARGIN > r.left && x - MARGIN < r.right &&
        y + MARGIN > r.top && y - MARGIN < r.bottom);
      const visible = !covered && y >= MARGIN && y <= height - MARGIN;
      el.hidden = covered;
      if (arrow) {
        arrow.hidden = visible;
        if (!visible) arrow.style.rotate = Math.atan2(y - height / 2, x - width / 2) + "rad";
      }
    },
  };
}
