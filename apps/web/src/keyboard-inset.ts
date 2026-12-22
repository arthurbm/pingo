/**
 * Publishes as `--keyboard` how much of the page a phone keyboard covers. It is
 * zero where the browser shrinks the page for the keyboard, as the viewport tag
 * asks. iOS before 27.3 lays the keyboard over the page instead, which would
 * hide **+**.
 */
export const followKeyboard = () => {
  const { visualViewport } = window;
  if (!visualViewport) {
    return;
  }
  const update = () => {
    const { height, offsetTop, scale } = visualViewport;
    // A zoomed page also has a small viewport, without any keyboard.
    const covered = scale > 1 ? 0 : window.innerHeight - height - offsetTop;
    document.documentElement.style.setProperty(
      "--keyboard",
      `${Math.max(0, Math.round(covered))}px`
    );
  };
  visualViewport.addEventListener("resize", update);
  visualViewport.addEventListener("scroll", update);
  // Some versions leave a stale offset behind when the keyboard closes.
  document.addEventListener("focusout", update);
};
