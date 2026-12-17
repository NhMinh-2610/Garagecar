/* Presentation only: keep live tables, handlers and form drafts intact. */
(() => {
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    const enhance = () => {
      if (!window.document) return;
      document.querySelectorAll(".table-responsive,.table-container").forEach((region) => {
        if (!region.querySelector("table")) return;
        region.tabIndex = 0;
        region.setAttribute("role", "region");
        if (region.hasAttribute("aria-label") || region.hasAttribute("aria-labelledby")) return;
        const title =
          region.querySelector("caption") ||
          region.closest(".card,.tab-content,article")?.querySelector("h2,h3,h4") ||
          region.closest("section")?.querySelector("h1,h2");
        region.setAttribute(
          "aria-label",
          `${title?.textContent.trim() || "Bảng dữ liệu"} · Cuộn ngang để xem thêm`,
        );
      });
    };
    let queued = false;
    new MutationObserver(() => {
      if (queued || !window.document) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        enhance();
      });
    }).observe(document.body, { childList: true, subtree: true });
    enhance();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
