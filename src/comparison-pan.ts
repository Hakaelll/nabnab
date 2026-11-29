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
    place(frame);
    frame.addEventListener("scroll", () => {
      if (!frame.isConnected) return;
      const { x, y } = extent(frame);
      if (frame.scrollLeft === Math.round(pan.x * x) && frame.scrollTop === Math.round(pan.y * y)) return;
      if (x) pan.x = frame.scrollLeft / x;
      if (y) pan.y = frame.scrollTop / y;
      for (const peer of frames) if (peer !== frame) place(peer);
    });
  }
}
