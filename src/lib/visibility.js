// Visibility + DOM helpers. Factory closes over parseColor so effectiveBg
// can walk up the DOM looking for a non-transparent ancestor.

export function createVisibilityHelpers(parseColor) {
  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.05) return false;
    return true;
  }

  function effectiveBg(el) {
    let cur = el;
    while (cur) {
      const cs = getComputedStyle(cur);
      const c = parseColor(cs.backgroundColor);
      if (c && c.a > 0.5) return c;
      // Also consider a solid-looking gradient bg-image. Many AI templates
      // ship body { background-image: linear-gradient(#070f1f, #081428) }
      // with backgroundColor still transparent — the visible bg is the
      // gradient's average colour.
      const grad = gradientAverageColor(cs);
      if (grad) return grad;
      cur = cur.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }

  // Return the average of all colour stops in the gradient layers of a CSS
  // bg-image that paint a surface, or null if there are none. We only call
  // this for the body / html / topmost-section ancestor walk, so cost is
  // bounded. Layers clipped to text paint glyphs, and layers sized 0 or ≤2px
  // in either dimension are lines (underlines, hover rules), not surfaces.
  function gradientAverageColor(cs) {
    const bgImage = cs.backgroundImage;
    if (!bgImage || !/gradient\(/.test(bgImage)) return null;
    const sizes = cs.backgroundSize.split(',');
    const clips = cs.backgroundClip.split(',');
    const isThin = v => parseFloat(v) === 0 || (/px$/.test(v) && parseFloat(v) <= 2);
    let r = 0, g = 0, b = 0, n = 0;
    splitLayers(bgImage).forEach((layer, i) => {
      if (!/gradient\(/.test(layer)) return;
      if (clips[i % clips.length].trim() === 'text') return;
      if (sizes[i % sizes.length].trim().split(/\s+/).some(isThin)) return;
      for (const m of layer.match(/rgba?\([^)]+\)|#[0-9a-f]{3,8}/gi) || []) {
        const c = parseColor(m);
        if (!c) continue;
        r += c.r; g += c.g; b += c.b; n++;
      }
    });
    if (!n) return null;
    return { r: r / n, g: g / n, b: b / n, a: 1 };
  }

  // Split a comma-separated list of bg-image layers, ignoring commas inside
  // functions and quoted url()s.
  function splitLayers(value) {
    const layers = [];
    let depth = 0, quoted = false, start = 0;
    for (let i = 0; i < value.length; i++) {
      const ch = value[i];
      if (ch === '"' && value[i - 1] !== '\\') quoted = !quoted;
      else if (quoted) continue;
      else if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (ch === ',' && depth === 0) { layers.push(value.slice(start, i)); start = i + 1; }
    }
    layers.push(value.slice(start));
    return layers;
  }

  return { isVisible, effectiveBg };
}
