/**
 * Takes what the visitor writes from the phone to the computer of the page. It
 * goes from one element to the other as it is, and nowhere else.
 */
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

  // The example gives way to the first letter.
  field.addEventListener("focus", () => field.select(), { once: true });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (field.value.trim() === "") {
      field.focus();
      form.dispatchEvent(new Event("nothing"));
      return;
    }
    arrived.textContent = field.value;
    arrived.scrollTop = 0;
    // A long one scrolls, so a keyboard has to reach it.
    if (arrived.scrollHeight > arrived.clientHeight) {
      arrived.setAttribute("tabindex", "0");
    } else {
      arrived.removeAttribute("tabindex");
    }
    // Emptied first, so that a second idea is announced too.
    status.textContent = "";
    requestAnimationFrame(() => {
      status.textContent = status.getAttribute("data-status");
    });
    // It is already there. What moves only shows how it went.
    form.dispatchEvent(new Event("carried"));
  });
}

export {};
