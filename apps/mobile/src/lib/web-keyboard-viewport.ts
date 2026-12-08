const textEntry = 'textarea, input:not([type="button"], [type="checkbox"], [type="file"], [type="hidden"], [type="radio"], [type="reset"], [type="submit"]), [contenteditable="true"]';
const fieldGap = 8;

/** Reveal the focused field inside its scrollable parents without moving the document. */
function revealFocusedField(viewport: VisualViewport) {
  const field = document.activeElement;
  if (!(field instanceof HTMLElement) || !field.matches(textEntry)) return;

  for (let parent = field.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    if (parent.scrollHeight <= parent.clientHeight || !/^(auto|scroll)$/.test(getComputedStyle(parent).overflowY)) continue;
    const bounds = parent.getBoundingClientRect();
    const top = Math.max(bounds.top, viewport.offsetTop) + fieldGap;
    const bottom = Math.min(bounds.bottom, viewport.offsetTop + viewport.height) - fieldGap;
    if (bottom <= top) continue;

    const input = field.getBoundingClientRect();
    if (input.bottom > bottom) parent.scrollTop += input.bottom - bottom;
    else if (input.top < top && input.height <= bottom - top) parent.scrollTop -= top - input.top;
  }
}

export function trackWebKeyboardViewport() {
  const viewport = window.visualViewport;
  if (!viewport || !document.getElementById('root')) return;
  const style = document.documentElement.style;
  let frame = 0;

  const reset = () => {
    style.removeProperty('--app-viewport-top');
    style.removeProperty('--app-viewport-height');
    style.removeProperty('--app-viewport-offset');
  };
  const scheduleReveal = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!document.hidden && viewport.scale === 1) revealFocusedField(viewport);
    });
  };
  const syncFrame = () => {
    // Leave pinch zoom under browser control.
    if (document.hidden || viewport.scale !== 1) {
      reset();
      return;
    }
    style.setProperty('--app-viewport-top', `${Math.max(0, viewport.pageTop)}px`);
    style.setProperty('--app-viewport-height', `${viewport.height}px`);
    style.setProperty('--app-viewport-offset', `${viewport.offsetTop}px`);
  };
  const resize = () => {
    syncFrame();
    scheduleReveal();
  };

  syncFrame();
  viewport.addEventListener('resize', resize);
  viewport.addEventListener('scroll', resize);
  window.addEventListener('scroll', syncFrame);
  document.addEventListener('focusin', scheduleReveal);
  document.addEventListener('visibilitychange', syncFrame);
  window.addEventListener('pagehide', reset);
  window.addEventListener('pageshow', syncFrame);
  return () => {
    cancelAnimationFrame(frame);
    viewport.removeEventListener('resize', resize);
    viewport.removeEventListener('scroll', resize);
    window.removeEventListener('scroll', syncFrame);
    document.removeEventListener('focusin', scheduleReveal);
    document.removeEventListener('visibilitychange', syncFrame);
    window.removeEventListener('pagehide', reset);
    window.removeEventListener('pageshow', syncFrame);
    reset();
  };
}
