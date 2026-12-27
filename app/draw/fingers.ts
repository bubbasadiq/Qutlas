// Two fingers on a trackpad, or the wheel of a mouse, over a drawing: slide to move it, pinch to go closer.
// A pinch arrives as a wheel with Ctrl held, or on Safari as a gesture. A mouse wheel turns in whole notches and has no sideways, so it goes closer too.
export function twoFingers(element: HTMLElement | SVGElement, slide: (dx: number, dy: number) => void, closer: (by: number, x: number, y: number) => void): () => void {
  let mouse = false;
  let last = 0;
  let scale = 1;
  const at = (event: { clientX: number; clientY: number }): [number, number] => { const box = element.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    const line = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? 400 : 1;
    const [dx, dy] = [event.deltaX * line, event.deltaY * line];
    if (event.ctrlKey || event.metaKey) { const notch = Math.abs(dy) >= 60; closer(Math.exp(-dy * (notch ? 0.0016 : 0.01)), ...at(event)); return; }
    // Decided once for each run of turns, so it never changes its mind half way.
    if (event.timeStamp - last > 250) mouse = !event.shiftKey && dx === 0 && (event.deltaMode !== 0 || (Number.isInteger(dy) && Math.abs(dy) >= 90));
    last = event.timeStamp;
    if (mouse) closer(Math.exp(-dy * 0.0016), ...at(event)); else if (event.shiftKey && !dx) slide(dy, 0); else slide(dx, dy);
  };
  type Gesture = Event & { scale: number; clientX: number; clientY: number };
  const start = (event: Event) => { event.preventDefault(); scale = 1; };
  const change = (event: Event) => { event.preventDefault(); const one = event as Gesture; closer(one.scale / scale, ...at(one)); scale = one.scale; };
  const touch = window.matchMedia('(pointer: coarse)').matches; // a finger on glass is followed by itself
  element.addEventListener('wheel', wheel as EventListener, { passive: false });
  if (!touch) { element.addEventListener('gesturestart', start); element.addEventListener('gesturechange', change); }
  return () => { element.removeEventListener('wheel', wheel as EventListener); element.removeEventListener('gesturestart', start); element.removeEventListener('gesturechange', change); };
}
