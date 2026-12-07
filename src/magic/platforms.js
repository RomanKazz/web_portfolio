// Measure inline text ranges in document coordinates so wrapped lines stay playable.
const solid = "a, button, img, .portrait, .nullwise-video, .project-chips li, .powerlifting-total strong";
const excluded = '[data-launch-dot], [hidden], [aria-hidden="true"], .sr-only, script, style, svg';

// Keep each original text node for React and put it back when the game exits.
export function measurePlatforms(root, originalText) {
  const surfaces = [];
  const range = document.createRange();
  const context = document.createElement("canvas").getContext("2d");
  const offsetX = window.scrollX, offsetY = window.scrollY;
  function bounds(rect) {
    return { left: rect.left + offsetX, right: rect.right + offsetX,
      top: rect.top + offsetY, bottom: rect.bottom + offsetY };
  }
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.textContent.trim()) return;
      if (!node.parentElement.matches("rk-word")) {
        const run = document.createElement("rk-text");
        for (const token of node.data.match(/\s+|\S+/gu)) {
          if (!token.trim()) { run.append(token); continue; }
          const word = document.createElement("rk-word");
          word.textContent = token;
          run.append(word);
        }
        originalText.set(run, node);
        node.replaceWith(run);
        visit(run);
        return;
      }
      const style = getComputedStyle(node.parentElement);
      context.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(" ");
      range.selectNodeContents(node);
      const ink = context.measureText(node.data);
      const inset = Math.max(0, (ink.fontBoundingBoxAscent ?? ink.actualBoundingBoxAscent) - ink.actualBoundingBoxAscent);
      for (const rect of range.getClientRects()) {
        if (!rect.width || !rect.height) continue;
        surfaces.push({ node, bounds: bounds(rect), x: rect.left + offsetX,
          y: rect.top + offsetY + inset, width: rect.width, slope: 0 });
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches(excluded)) return;
    if (!node.getClientRects().length && getComputedStyle(node).display !== "contents") return;
    if (getComputedStyle(node).visibility === "hidden") return;
    if (node.matches("header, main section, footer")) {
      const box = bounds(node.getBoundingClientRect()), style = getComputedStyle(node);
      for (const side of ["Top", "Bottom"]) {
        const thickness = parseFloat(style["border" + side + "Width"]);
        if (!thickness) continue;
        const y = side === "Top" ? box.top : box.bottom - thickness;
        surfaces.push({ node, offset: side, divider: true, x: box.left, y,
          width: box.right - box.left, slope: 0, bounds: { ...box, top: y, bottom: y + thickness } });
      }
    }
    if (node.matches(solid)) {
      const rect = node.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const matrix = new DOMMatrixReadOnly(getComputedStyle(node).transform === "none" ? undefined : getComputedStyle(node).transform);
      // Recover the two endpoints of the rotated top edge from its bounding box.
      surfaces.push({ node, bounds: bounds(rect), x: rect.left + offsetX - Math.min(0, matrix.c * node.offsetHeight),
        y: rect.top + offsetY - Math.min(0, matrix.b * node.offsetWidth),
        width: matrix.a * node.offsetWidth, slope: matrix.b / matrix.a });
      return;
    }
    node.childNodes.forEach(visit);
  }
  visit(root);
  return surfaces;
}
