export function createSprings(reduced) {
  const active = new Map();

  function engage(surface) {
    if (!surface?.node || surface.divider) return;
    let spring = active.get(surface);
    if (!spring) {
      const isText = surface.node.nodeType === Node.TEXT_NODE;
      const element = isText ? surface.node.parentElement : surface.node;
      if (isText) {
        element.style.setProperty("--word-ink", getComputedStyle(element).color);
        element.classList.add("descent-word");
      }
      const property = isText ? "top" : "translate";
      spring = { element, isText, property, original: element.style[property], depth: 0, speed: 0 };
      active.set(surface, spring);
    }
    return spring;
  }

  function clear(surface, spring) {
    spring.element.style[spring.property] = spring.original;
    if (spring.isText) {
      spring.element.classList.remove("descent-word", "is-loaded");
      spring.element.style.removeProperty("--word-ink");
    }
    active.delete(surface);
  }

  return {
    prepareTerrain(surfaces) {
      const moving = [];
      const rates = new Map();
      let coverIndex = 0;
      for (const surface of surfaces) {
        const isTotal = surface.node.matches?.(".powerlifting-total strong");
        const isCover = surface.node.matches?.(".nullwise-video");
        const group = isTotal ? surface.node : surface.node.parentElement?.closest("section h2");
        if (!group && !isCover) continue;
        const spring = engage(surface);
        if (!spring) continue;
        spring.pinned = true;
        if (isCover) {
          surface.motion = { baseY: surface.y, rate: 2.2, travelY: -156, delay: coverIndex * .75, dy: 0 };
          coverIndex++;
        } else {
          if (!rates.has(group)) rates.set(group, 1.5 + rates.size * .18);
          surface.motion = { baseY: surface.y, rate: rates.get(group), travelY: isTotal ? 144 : -36, delay: 0, dy: 0 };
        }
        moving.push(surface);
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
        if (s.isText) s.element.classList.toggle("is-loaded", loaded);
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
    paint(scroll, viewportHeight) {
      for (const [surface, s] of active) {
        const m = surface.motion;
        const dy = m ? surface.y - m.baseY : 0;
        if (surface.bounds.bottom + dy < scroll - 64 ||
            surface.bounds.top + dy > scroll + viewportHeight + 64) continue;
        const offset = (dy + s.depth).toFixed(2) + "px";
        s.element.style[s.property] = s.isText ? offset : "0 " + offset;
      }
    },
    reset() { for (const [surface, s] of active) clear(surface, s); },
  };
}
