/**
 * Takes what the visitor writes from the phone to the computer of the page. It
 * goes from one element to the other as it is, and nowhere else.
 */
const ROOM = 16;
/** By then the keyboard of a phone is there. */
const OPENS_MILLIS = 350;
const form = document.querySelector<HTMLFormElement>("[data-write]");
const field = form?.querySelector("textarea");
const arrived = document.querySelector("[data-arrived]");
const status = document.querySelector("[data-status]");

if (form && field && arrived && status) {
  for (const extra of document.querySelectorAll<HTMLElement>(
    "[data-with-script]"
  )) {
    extra.hidden = false;
  }
  field.readOnly = false;

  // The example gives way to the first letter, and from then on the text is
  // theirs. A browser may also bring back what they wrote before.
  field.addEventListener("focus", () => field.select(), { once: true });
  field.addEventListener("input", () => {
    form.dataset.theirs = "";
  });
  if (field.value !== field.defaultValue) {
    form.dataset.theirs = "";
  }

  /** The keyboard of a phone may cover the button right under the text. */
  const showButton = () => {
    const { height = innerHeight, offsetTop = 0 } = visualViewport ?? {};
    const box = form.querySelector("button")?.getBoundingClientRect();
    const hidden = (box?.bottom ?? 0) + ROOM - offsetTop - height;
    if (hidden > 0 && document.activeElement === field) {
      const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      scrollBy({ behavior: isCalm ? "instant" : "smooth", top: hidden });
    }
  };
  if (matchMedia("(pointer: coarse)").matches) {
    field.addEventListener("focus", () => setTimeout(showButton, OPENS_MILLIS));
    visualViewport?.addEventListener("resize", showButton);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (field.value.trim() === "") {
      field.focus();
      form.dispatchEvent(new Event("nothing"));
      return;
    }
    arrived.textContent = field.value;
    arrived.scrollTop = 0;
    form.dataset.sent = "";
    // Emptied first, so that a second idea is announced too.
    status.textContent = "";
    requestAnimationFrame(() => {
      // A long one scrolls, so a keyboard has to reach it.
      if (arrived.scrollHeight > arrived.clientHeight) {
        arrived.setAttribute("tabindex", "0");
      } else {
        arrived.removeAttribute("tabindex");
      }
      status.textContent = status.getAttribute("data-status");
    });
    // It is already there. What moves only shows how it went.
    form.dispatchEvent(new Event("carried"));
  });
}

export {};
