/* Public app shell only. Private API data is never stored by the service worker. */
document.addEventListener("DOMContentLoaded", () => {
  if (!document.querySelector('link[rel="manifest"]')) {
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = "/static/manifest.webmanifest";
    document.head.append(link);
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = "#111c2d";
    document.head.append(meta);
  }
  const status = document.createElement("div");
  status.className = "pwa-status";
  status.setAttribute("role", "status");
  status.hidden = true;
  document.body.prepend(status);
  function online() {
    status.hidden = navigator.onLine !== false;
    status.textContent =
      "Đang mất kết nối. Kết nối lại để tải dữ liệu hoặc lưu công việc; các thao tác chưa lưu vẫn ở màn hình hiện tại.";
  }
  window.addEventListener("offline", online);
  window.addEventListener("online", () => {
    online();
    window.Garage?.changed();
  });
  online();
  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker
      .register("/service-worker.js", { scope: "/" })
      .catch(() => window.Garage?.toast("Chưa bật được chế độ cài ứng dụng."));
  }
  let installEvent;
  const button = document.createElement("button");
  button.className = "btn btn-sm install-pwa";
  button.textContent = "Cài AutoPro";
  button.type = "button";
  const sidebarFooter = document.querySelector("#sidebar .sidebar-footer");
  if (sidebarFooter) sidebarFooter.before(button);
  else
    (
      document.querySelector(".public-nav") ||
      document.querySelector(".auth-page .public-footer") ||
      document.querySelector("header") ||
      document.body
    ).append(button);
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installEvent = event;
    button.hidden = false;
  });
  const standalone = () =>
    window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone;
  function installationHelp() {
    if (document.getElementById("pwaInstallHelp")) return;
    const d = document.createElement("dialog");
    d.id = "pwaInstallHelp";
    d.className = "care-dialog";
    const ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    d.innerHTML = `<div class="card-heading"><h3>Cài ứng dụng AutoPro</h3><button type="button" class="btn-icon" data-close aria-label="Đóng">×</button></div><p>${standalone() ? "Bạn đang sử dụng AutoPro trong cửa sổ ứng dụng đã cài." : ios ? "Mở AutoPro bằng Safari → Chia sẻ → Thêm vào Màn hình chính." : "Mở menu trình duyệt Chrome / Edge và chọn Cài đặt ứng dụng hoặc Cài đặt trang này dưới dạng ứng dụng. Trên Android, có thể chọn Thêm vào màn hình chính."}</p><p>Ứng dụng dùng chung cho các vai trò. Đăng nhập tài khoản nào sẽ mở không gian làm việc của tài khoản đó.</p>${window.isSecureContext === false ? '<p class="notice">Cài ứng dụng cần địa chỉ HTTPS hoặc localhost. Địa chỉ HTTP bằng IP trong mạng nội bộ có thể không hỗ trợ cài.</p>' : ""}<p class="field-help">Nếu trình duyệt chưa có tùy chọn cài, ứng dụng có thể đã được cài hoặc trình duyệt chưa hỗ trợ. Bạn vẫn có thể dùng AutoPro tại địa chỉ hiện tại.</p><button type="button" class="btn btn-primary" data-close>Đã hiểu</button>`;
    document.body.append(d);
    d.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => d.close()));
    d.onclose = () => d.remove();
    d.showModal();
  }
  button.onclick = async () => {
    if (!installEvent) return installationHelp();
    const event = installEvent;
    installEvent = null;
    button.disabled = true;
    try {
      await event.prompt();
      const answer = await event.userChoice;
      if (answer.outcome === "accepted") button.textContent = "Đã cài AutoPro";
    } catch {
      installationHelp();
    } finally {
      button.disabled = false;
    }
  };
  window.addEventListener("appinstalled", () => {
    installEvent = null;
    button.textContent = "Đã cài AutoPro";
  });
  if (standalone()) button.textContent = "Ứng dụng AutoPro";
});
