export function bindComparisonPan(frames: readonly HTMLElement[], pan: { x: number; y: number }): void {
  const extent = (frame: HTMLElement) => ({
    x: frame.scrollWidth - frame.clientWidth,
    y: frame.scrollHeight - frame.clientHeight,
  });
  function place(frame: HTMLElement) {
    const { x, y } = extent(frame);
    frame.scrollTo({ left: Math.round(pan.x * x), top: Math.round(pan.y * y), behavior: "instant" });
  }
  for (const frame of frames) {
    let drag: { pointer: number; x: number; y: number; left: number; top: number } | null = null;
    frame.dataset.comparisonPan = "";
    place(frame);
    frame.onscroll = () => {
      if (!frame.isConnected) return;
      const { x, y } = extent(frame);
      if (frame.scrollLeft === Math.round(pan.x * x) && frame.scrollTop === Math.round(pan.y * y)) return;
      if (x) pan.x = frame.scrollLeft / x;
      if (y) pan.y = frame.scrollTop / y;
      for (const peer of frames) if (peer !== frame) place(peer);
    };
    frame.ondragstart = event => event.preventDefault();
    frame.onpointerdown = event => {
      if (!event.isPrimary || event.button !== 0 || event.pointerType !== "mouse" || event.target === frame) return;
      const { x, y } = extent(frame);
      if (x <= 0 && y <= 0) return;
      event.preventDefault();
      frame.setPointerCapture(event.pointerId);
      frame.focus({ preventScroll: true });
      drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop };
      frame.dataset.comparisonPan = "dragging";
    };
    frame.onpointermove = event => {
      if (!drag || drag.pointer !== event.pointerId) return;
      frame.scrollTo({ left: drag.left + drag.x - event.clientX, top: drag.top + drag.y - event.clientY, behavior: "instant" });
    };
    frame.onlostpointercapture = event => {
      if (drag?.pointer !== event.pointerId) return;
      drag = null;
      frame.dataset.comparisonPan = "";
    };
  }
}
