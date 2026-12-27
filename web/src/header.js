// The bar at the top. It lifts off the page once you scroll, an ink mark slides between the links, and the dial in the name turns
// with the page. On phones the links open from the menu button, and the bar steps aside while you read down.
import { $, $$, h, calm } from "./dom.js";

export function setUpHeader() {
  const site = $(".site"), nav = $("#nav"), menu = $("#menu"), knob = $("#knob"), links = $$("a", nav), current = $("[aria-current]", nav);
  // An inked copy of the links lies on top, and only the part under the mark shows. So a word changes colour exactly at its edge.
  const mark = nav.appendChild(h("i", { "aria-hidden": "true" }, links.map((l) => h("span", {}, l.textContent))));
  const narrow = matchMedia("(max-width: 48rem)");

  // --- the mark behind the links
  let at = null;
  const moveTo = (link, instantly = false) => {
    mark.classList.toggle("on", Boolean(link));
    if (link) {
      const left = link.offsetLeft, right = nav.clientWidth - left - link.offsetWidth;
      mark.classList.toggle("still", instantly || !at); // coming from nowhere it must not fly in from the side
      mark.classList.toggle("back", Boolean(at) && left < at.offsetLeft);
      mark.style.setProperty("--from", left + "px");
      mark.style.setProperty("--to", right + "px");
      if (instantly || !at) { void mark.offsetWidth; mark.classList.remove("still"); }
    }
    at = link;
  };
  const rest = () => moveTo($("a:focus-visible", nav) ?? current);
  nav.classList.add("marked");
  links.forEach((l) => { l.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && moveTo(l)); l.addEventListener("focus", rest); });
  nav.addEventListener("pointerleave", rest);
  nav.addEventListener("focusout", () => requestAnimationFrame(rest));
  new ResizeObserver(() => moveTo(at ?? current, true)).observe(nav);

  // --- the menu on phones
  const isOpen = () => menu.getAttribute("aria-expanded") === "true";
  const open = (on) => { menu.setAttribute("aria-expanded", String(on)); if (on) site.classList.remove("away"); };
  menu.addEventListener("click", () => open(!isOpen()));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen()) { open(false); menu.focus(); } });
  addEventListener("pointerdown", (e) => { if (isOpen() && !site.contains(e.target)) open(false); });
  site.addEventListener("focusout", (e) => { if (isOpen() && e.relatedTarget && !site.contains(e.relatedTarget)) open(false); });
  site.addEventListener("focusin", () => site.classList.remove("away"));
  addEventListener("pageshow", (e) => { if (e.persisted) open(false); });

  // --- scrolling
  let last = scrollY, waiting = false;
  const update = () => {
    waiting = false;
    const y = Math.max(0, scrollY), moved = y - last;
    site.classList.toggle("afloat", y > site.offsetHeight + (site.classList.contains("afloat") ? 0 : 12)); // before that, the page's own yellow is still behind it
    if (!narrow.matches || y < 120) site.classList.remove("away");
    else if (Math.abs(moved) > 6 && !isOpen()) site.classList.toggle("away", moved > 0);
    if (Math.abs(moved) > 6 || y < 120) last = y;
    if (!calm.matches) knob.style.rotate = y * 0.35 + "deg";
  };
  addEventListener("scroll", () => { if (!waiting) { waiting = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}
