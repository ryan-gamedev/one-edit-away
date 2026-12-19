import { nth } from "../domain";
// Motion layer: small helpers over the Web Animations API.
// Rules this file follows (and main.js should too):
//  - animate only transform + opacity: they run on the compositor and never trigger layout;
//  - layout reads (getBoundingClientRect) happen once per interaction, batched before writes (FLIP);
//  - every animation is fire-and-forget and starts in the same frame as the input that caused it;
//  - nothing animates when the user asks for reduced motion — state still changes, instantly.

export const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const EASE = {
  out: "cubic-bezier(.16,1,.3,1)", // fast start, long soft landing — the default for UI movement
  spring: "cubic-bezier(.34,1.7,.5,1)", // overshoots ~8%, for pops and stamps
  soft: "cubic-bezier(.4,0,.2,1)",
};

/** el.animate with house defaults. `backwards` fill keeps delayed items in their start pose. Returns null when motion is off. */
export function anim(
  node: Element | null | undefined,
  frames: Keyframe[],
  opts?: KeyframeAnimationOptions,
): Animation | null {
  if (calm.matches || !node || !node.animate) return null;
  return node.animate(frames, { duration: 200, easing: EASE.out, fill: "backwards", ...opts });
}

export const pop = (n: Element | null, opts?: KeyframeAnimationOptions) =>
  anim(
    n,
    [
      { transform: "scale(.55)", opacity: 0.2 },
      { transform: "scale(1)", opacity: 1 },
    ],
    { duration: 150, easing: EASE.spring, ...opts },
  );

export const bump = (n: Element | null, s = 1.1, opts?: KeyframeAnimationOptions) =>
  anim(n, [{ transform: "scale(1)" }, { transform: `scale(${s})`, offset: 0.4 }, { transform: "scale(1)" }], {
    duration: 200,
    easing: EASE.soft,
    ...opts,
  });

export const wobble = (n: Element | null) =>
  anim(
    n,
    [
      { transform: "translateX(0)" },
      { transform: "translateX(-7px)" },
      { transform: "translateX(6px)" },
      { transform: "translateX(-4px)" },
      { transform: "translateX(2px)" },
      { transform: "translateX(0)" },
    ],
    { duration: 300, easing: "ease-out", fill: "none" },
  );

/** Roll a changed number in from below. */
export const tick = (n: Element | null) =>
  anim(
    n,
    [
      { transform: "translateY(55%)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 220 },
  );

/** FLIP, step 1: remember where nodes are. */
export const snap = (nodes: Element[]) => new Map(nodes.map((n): [Element, DOMRect] => [n, n.getBoundingClientRect()]));
/** FLIP, step 2: after the DOM changed, slide every surviving node from its old spot to its new one. */
export function glide(nodes: Element[], first: Map<Element, DOMRect>, opts?: KeyframeAnimationOptions): void {
  if (calm.matches) return;
  for (const n of nodes) {
    const a = first.get(n);
    if (!a) continue;
    const b = n.getBoundingClientRect(),
      dx = a.left - b.left,
      dy = a.top - b.top;
    if (dx || dy)
      n.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], {
        duration: 140,
        easing: EASE.out,
        ...opts,
      });
  }
}

/** A short burst of paper-confetti from a point; ~28 transform/opacity-only particles in a fixed overlay, removed when done. */
export function confetti(
  x: number,
  y: number,
  colors: string[],
  { count = 28, power = 1, z = 4 }: { count?: number; power?: number; z?: number } = {},
): void {
  // z 4 sits under the sticky header/HUD (z 5), so it never washes over the stroke counter
  if (calm.matches) return;
  const host = document.createElement("div");
  host.style.cssText = `position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:${z}`;
  document.body.append(host);
  let live = 0;
  for (let i = 0; i < count; i++) {
    const p = document.createElement("i");
    const w = 6 + Math.random() * 6;
    p.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${w * (Math.random() > 0.5 ? 1 : 0.5)}px;background:${nth(colors, i % colors.length)};border-radius:${Math.random() > 0.6 ? "50%" : "2px"};will-change:transform`;
    host.append(p);
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4,
      v = (140 + Math.random() * 260) * power;
    const dx = Math.cos(a) * v,
      dy = Math.sin(a) * v,
      rot = (Math.random() - 0.5) * 900;
    live++;
    const an = p.animate(
      [
        { transform: "translate(0,0) rotate(0)", opacity: 1 },
        {
          transform: `translate(${dx * 0.6}px,${dy * 0.6 - 20}px) rotate(${rot * 0.5}deg)`,
          opacity: 1,
          offset: 0.45,
          easing: "cubic-bezier(.5,0,.9,.6)",
        },
        { transform: `translate(${dx}px,${dy + 260}px) rotate(${rot}deg)`, opacity: 0 },
      ],
      {
        duration: 900 + Math.random() * 500,
        easing: "cubic-bezier(.1,.7,.3,1)",
        fill: "forwards",
        delay: Math.random() * 80,
      },
    );
    an.onfinish = () => {
      if (!--live) host.remove();
    };
  }
}

/** Count a number up from `from` (default 0), eased. Writes text, so keep it to a handful of small nodes. */
export function countUp(
  node: Element,
  to: number,
  { ms = 650, delay = 0, from = 0 }: { ms?: number; delay?: number; from?: number } = {},
): void {
  if (calm.matches || to === from) {
    node.textContent = String(to);
    return;
  }
  node.textContent = String(from);
  const t0 = performance.now() + delay;
  const step = () => {
    const p = Math.min(1, Math.max(0, (performance.now() - t0) / ms));
    node.textContent = String(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
