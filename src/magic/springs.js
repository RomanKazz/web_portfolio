// Animate the struck word in the overlay. Its original range still determines
// wrapping and collision geometry, even in a paragraph with inline formatting.
function liftWord(surface, world, hiddenInk) {
  const { node, offset } = surface;
  const word = node.data.slice(offset).match(/^\S+/u)[0];
  const range = document.createRange();
  range.setStart(node, offset);
  range.setEnd(node, offset + word.length);
  const rects = range.getClientRects();
  if (rects.length !== 1) return null;

  const rect = rects[0], style = getComputedStyle(node.parentElement);
  const copy = document.createElement("span");
  copy.className = "descent-word";
  copy.textContent = word;
  for (const prop of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "fontStretch",
    "fontKerning", "letterSpacing", "textTransform"]) copy.style[prop] = style[prop];
  copy.style.setProperty("--word-ink", style.color);
  copy.style.lineHeight = rect.height + "px";
  world.append(copy);
  const ink = document.createRange();
  ink.selectNodeContents(copy);
  const origin = world.getBoundingClientRect(), glyphs = ink.getBoundingClientRect();
  copy.style.left = rect.left + scrollX - (glyphs.left - origin.left) + "px";
  copy.style.top = rect.top + scrollY - (glyphs.top - origin.top) + "px";
  hiddenInk.add(range);
  return { element: copy, restore() { hiddenInk.delete(range); copy.remove(); } };
}

export function createSprings(world, reduced) {
  const active = new Map();
  const hiddenInk = window.Highlight && CSS.highlights ? new Highlight() : null;
  if (hiddenInk) CSS.highlights.set("descent-ink", hiddenInk);

  function engage(surface) {
    if (!surface?.node) return;
    let spring = active.get(surface);
    if (!spring) {
      const el = surface.node;
      const isText = el.nodeType === Node.TEXT_NODE;
      const visual = isText ? hiddenInk && liftWord(surface, world, hiddenInk) : { element: el };
      if (!visual) return;
      const original = visual.element.style.translate;
      spring = { ...visual, original, depth: 0, speed: 0 };
      active.set(surface, spring);
    }
    return spring;
  }

  function clear(surface, spring) {
    if (spring.restore) spring.restore();
    else spring.element.style.translate = spring.original;
    active.delete(surface);
  }

  return {
    prepareTerrain(surfaces, width) {
      const moving = [];
      for (const surface of surfaces) {
        const el = surface.node.parentElement;
        const mode = (surface.node.dataset?.magic || el?.dataset.magic);
        if (!mode) continue;
        const spring = engage(surface);
        if (!spring) continue;
        spring.pinned = true;
        if (mode === "danger") {
          surface.danger = true;
          spring.element.classList.add("descent-danger");
        } else {
          const room = width - surface.x - surface.width - 8;
          const travel = room >= 42 ? Math.min(60, room) : -Math.min(60, Math.max(0, surface.x - 8));
          surface.motion = { x: surface.x, y: surface.y, travelX: mode === "slide" ? travel : 0,
            travelY: mode === "lift" ? -40 : 0, rate: 1.7 + moving.length * .18, dy: 0 };
          moving.push(surface);
        }
      }
      return moving;
    },
    strike(surface, impulse) {
      if (reduced) return;
      const spring = engage(surface);
      if (spring) spring.speed += impulse;
    },
    depth: surface => active.get(surface)?.depth ?? 0,
    tick(dt, support) {
      engage(support);
      for (const [surface, s] of active) {
        const loaded = surface === support;
        if (surface.node.nodeType === Node.TEXT_NODE) s.element.classList.toggle("is-loaded", loaded);
        const target = loaded ? 4 : 0;
        if (reduced) {
          if (loaded) s.depth = target;
          else if (s.pinned) s.depth = 0;
          else clear(surface, s);
          continue;
        }
        s.speed += (690 * (target - s.depth) - 20 * s.speed) * dt;
        s.depth += s.speed * dt;
        if (Math.abs(s.depth - target) < .07 && Math.abs(s.speed) < 1) {
          if (loaded || s.pinned) { s.depth = target; s.speed = 0; }
          else clear(surface, s);
        }
      }
    },
    paint() {
      for (const [surface, s] of active) {
        const m = surface.motion;
        const dx = m ? surface.x - m.x : 0;
        const dy = m ? surface.y - m.y : 0;
        s.element.style.translate = `${dx.toFixed(2)}px ${(dy + s.depth).toFixed(2)}px`;
      }
    },
    reset() { for (const [surface, s] of active) clear(surface, s); },
    stop() {
      this.reset();
      if (hiddenInk) CSS.highlights.delete("descent-ink");
    }
  };
}
