/* Portal cố vấn/kế toán; quản trị viên quản lý nhân sự tại portal admin. */
document.addEventListener("DOMContentLoaded", async () => {
  const user = await Garage.permissionsReady,
    names = { advisor: "Cố vấn dịch vụ", accountant: "Kế toán" };
  if (!localStorage.getItem("token") || !names[user.role]) {
    location.replace("/login");
    return;
  }
  const expectedRole = document.body.dataset.staffRole;
  if (expectedRole && user.role !== expectedRole) {
    location.replace("/" + user.role);
    return;
  }
  let allowed = Garage.permissionsFor(user);
  const esc = Garage.escape,
    money = formatCurrency;
  for (const [id, p] of [
    ["serviceWorkspace", "workshop"],
    ["maintenanceWorkspace", "maintenance"],
  ])
    if (!allowed.includes(p)) document.getElementById(id)?.remove();
  function navigation() {
    document.querySelectorAll(".nav-item").forEach((n) => {
      n.hidden = !allowed.includes(n.dataset.permission);
    });
    Garage.initPortal(user.role);
    document.querySelectorAll(".nav-item[hidden]").forEach((n) => (n.disabled = true));
    if (!Garage.workspace?.active)
      (
        document.querySelector(".nav-item.active:not([hidden])") ||
        document.querySelector(".nav-item:not([hidden])")
      )?.click();
    if (!allowed.length) {
      document.getElementById("staffError").hidden = false;
      document.getElementById("staffError").textContent =
        "Các chức năng của bạn đã bị khóa. Liên hệ quản trị viên.";
    }
  }
  document.querySelector(".user-info h4").textContent = user.fullName;
  document.getElementById("staffRole").textContent = names[user.role];
  document.getElementById("logoutBtn").onclick = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    location.replace("/login");
  };
  navigation();
  let vehicles = [],
    bookings = [],
    customers = [],
    catalog = { brands: [] };
  function dialog(title, body, save) {
    const d = document.createElement("dialog");
    d.className = "care-dialog";
    d.innerHTML = `<div class="card-heading"><h3>${esc(title)}</h3><button class="btn-icon" data-close aria-label="Đóng">×</button></div><form>${body}<p class="care-error text-red" role="alert"></p><button class="btn btn-primary" type="submit">Lưu</button></form>`;
    document.body.append(d);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.onclose = () => d.remove();
    Garage.bindDialogForm(d, save, () => load());
    d.showModal();
    return d;
  }
  const field = (label, name, value = "", type = "text", extra = "") =>
    `<label class="form-group">${label}<input name="${name}" type="${type}" value="${esc(value ?? "")}" ${extra}></label>`;
  function reception() {
    const h = document.getElementById("staffReception");
    const selectedTab =
      h.querySelector(".tab-btn.active")?.dataset.tab || "staff-reception-vehicles";
    h.innerHTML = `<div class="section-heading"><div><p class="eyebrow">CỐ VẤN / TIẾP NHẬN</p><h1>Tiếp nhận & Lịch hẹn</h1><p class="section-description">Liên kết đúng tài khoản khách, kiểm tra đầu vào và điều phối vào xưởng.</p></div><button class="btn btn-primary" data-staff="intake">＋ Tiếp nhận xe</button></div><div class="card"><h3>Xe trong garage</h3><div class="table-responsive"><table data-page-size="8"><thead><tr><th>Biển số / Xe</th><th>Khách / Điện thoại</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>${vehicles.map((v) => `<tr><td>${esc(Garage.formatLicensePlate(v.licensePlate))}<small>${esc(v.carBrand)} ${esc(v.carModel)}</small></td><td>${esc(v.customerName)}<small>${esc(v.phone)}</small></td><td>${esc(v.status)}</td><td><button class="btn btn-sm" data-staff="edit" data-id="${v.id}">Thông tin / Liên kết</button><button class="btn btn-primary btn-sm" data-staff="service" data-id="${v.id}">Kiểm tra & Báo giá</button>${v.status === "completed" ? `<button class="btn btn-sm" data-staff="deliver" data-id="${v.id}">Giao xe</button>` : v.status === "delivered" ? `<button class="btn btn-sm" data-staff="return" data-id="${v.id}">Tiếp nhận lại</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="4">Chưa có xe.</td></tr>'}</tbody></table></div></div><div class="card"><h3>Yêu cầu đặt lịch</h3><div class="table-responsive"><table data-page-size="8"><thead><tr><th>Khách / Điện thoại</th><th>Ngày / Dịch vụ</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>${bookings.map((b) => `<tr><td>${esc(b.customerName)}<small>${esc(b.phone)}</small></td><td>${esc(b.preferredDate)}<small>${esc(b.service)} · ${esc(b.note)}</small></td><td>${esc(b.status)}</td><td>${b.status === "pending" ? `<button class="btn btn-sm" data-staff="booking" data-id="${b.id}" data-status="confirmed">Xác nhận</button><button class="btn btn-sm" data-staff="booking" data-id="${b.id}" data-status="cancelled">Hủy</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="4">Chưa có lịch hẹn.</td></tr>'}</tbody></table></div></div>`;
    const panels = [...h.querySelectorAll(":scope > .card")];
    const tabs = document.createElement("div");
    tabs.className = "tabs";
    tabs.setAttribute("aria-label", "Tiếp nhận và lịch hẹn");
    panels.forEach((panel, index) => {
      const id = index ? "staff-reception-bookings" : "staff-reception-vehicles";
      panel.id = id;
      panel.classList.add("tab-content");
      panel.classList.toggle("active", id === selectedTab);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tab-btn";
      button.dataset.tab = id;
      button.textContent = index ? "Lịch hẹn" : "Xe tại garage";
      button.classList.toggle("active", id === selectedTab);
      tabs.append(button);
    });
    h.querySelector(".section-heading").after(tabs);
  }
  function vehicleForm(v = null) {
    const d = dialog(
      v ? "Thông tin xe · " + Garage.formatLicensePlate(v.licensePlate) : "Tiếp nhận xe",
      `<label class="form-group">Tài khoản khách<select name="customerId"><option value="">Khách vãng lai / chưa liên kết</option>${customers.map((c) => `<option value="${c.id}" ${v?.customerId === c.id ? "selected" : ""}>${esc(c.fullName)} · ${esc(c.email)}</option>`).join("")}</select></label><div class="form-grid">${field("Tên khách", "customerName", v?.customerName, "text", "required")}${field("Điện thoại", "phone", v?.phone, "tel", "required")}${field("Biển số", "licensePlate", v?.licensePlate, "text", "required")}${field("Hãng xe", "carBrand", v?.carBrand, "text", 'required list="staffBrands"')}${field("Dòng xe / tên khác", "carModel", v?.carModel, "text", 'list="staffModels"')}${field("Địa chỉ", "address", v?.address)}</div><datalist id="staffBrands">${catalog.brands.map((b) => `<option value="${esc(b.brand)}">`).join("")}</datalist><datalist id="staffModels"></datalist><p class="field-help">Chọn hãng để nhận gợi ý dòng xe; có thể điền dòng khác. Chỉ liên kết sau khi xác nhận đúng chủ xe.</p>`,
      (f) => {
        const body = Object.fromEntries(new FormData(f));
        body.customerId = Number(body.customerId) || null;
        body.licensePlate = Garage.normalizeLicensePlate(body.licensePlate);
        return Garage.request("/vehicles" + (v ? "/" + v.id : ""), {
          method: v ? "PUT" : "POST",
          body,
        });
      },
    );
    Garage.bindLicensePlateInput(d.querySelector('[name="licensePlate"]'));
    const plateHint = document.createElement("p");
    plateHint.className = "field-help";
    plateHint.textContent =
      "Biển số hiển thị theo mẫu 30A-123.45; tự viết hoa và chuẩn hóa khi lưu.";
    d.querySelector('[name="licensePlate"]').closest("label").append(plateHint);
    d.querySelector("[name=carBrand]").oninput = (e) => {
      const brand = catalog.brands.find(
        (b) => b.brand.toLowerCase() === e.target.value.toLowerCase(),
      );
      d.querySelector("#staffModels").innerHTML = (brand?.models || [])
        .map((m) => `<option value="${esc(m)}">`)
        .join("");
    };
    d.querySelector("[name=customerId]").onchange = (e) => {
      const c = customers.find((c) => c.id === Number(e.target.value));
      if (c) d.querySelector("[name=customerName]").value = c.fullName;
    };
  }
  async function load(context = {}) {
    const guard = Garage.refreshGuard(context);
    try {
      if (allowed.includes("reception")) {
        const vals = await Promise.all([
          Garage.request("/vehicles"),
          Garage.request("/bookings"),
          Garage.request("/auth/customer-lookup"),
          Garage.request("/maintenance/catalog"),
        ]);
        if (guard()) {
          [vehicles, bookings, customers, catalog] = vals;
          reception();
        }
      }
      document.getElementById("staffError").hidden = true;
    } catch (e) {
      if (guard()) {
        document.getElementById("staffError").hidden = false;
        document.getElementById("staffError").textContent = e.message;
      }
    }
  }
  const report = document.getElementById("staffReport");
  if (allowed.includes("reports")) {
    report.innerHTML =
      '<div class="section-heading"><div><p class="eyebrow">KẾ TOÁN / BÁO CÁO</p><h1>Doanh thu đã thu</h1></div></div><div class="card"><form id="staffReportForm" class="toolbar"><label>Năm<input name="year" type="number" min="2000" max="2100" value="' +
      new Date().getFullYear() +
      '" required></label><label>Tháng / Quý<select name="period"><option value="year">Cả năm</option>' +
      [1, 2, 3, 4].map((q) => '<option value="q' + q + '">Quý ' + q + "</option>").join("") +
      Array.from(
        { length: 12 },
        (_, i) => '<option value="' + (i + 1) + '">Tháng ' + (i + 1) + "</option>",
      ).join("") +
      '</select></label><button class="btn btn-primary" type="submit">Xem báo cáo</button></form><div id="staffRevenue"></div></div>';
    report.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target,
        btn = f.querySelector("button");
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const year = Number(f.elements.year.value),
          period = f.elements.period.value,
          months =
            period === "year"
              ? Array.from({ length: 12 }, (_, i) => i + 1)
              : period.startsWith("q")
                ? [1, 2, 3].map((i) => (Number(period.slice(1)) - 1) * 3 + i)
                : [Number(period)];
        const rows = await Promise.all(
          months.map(async (m) => ({
            month: m,
            rows: await Garage.request(
              "/reports/revenue?month=" + year + "-" + String(m).padStart(2, "0"),
            ),
          })),
        );
        const totals = rows.map((r) => ({
            ...r,
            total: r.rows.reduce((s, v) => s + v.revenue, 0),
          })),
          max = Math.max(1, ...totals.map((r) => r.total));
        document.getElementById("staffRevenue").innerHTML =
          '<div class="care-list" role="img" aria-label="Doanh thu theo tháng">' +
          totals
            .map(
              (r) =>
                `<div><div class="summary-row"><span>Tháng ${r.month}</span><strong>${money(r.total)}</strong></div><div style="height:12px;background:var(--color-brand-soft);border-radius:6px"><div style="height:12px;width:${(r.total / max) * 100}%;background:var(--primary-color);border-radius:6px"></div></div></div>`,
            )
            .join("") +
          "</div><p><strong>Tổng: " +
          money(totals.reduce((s, r) => s + r.total, 0)) +
          '</strong></p><p class="panel-note">Tính theo thời điểm thu tiền, múi giờ Việt Nam; không cộng phiếu chưa thanh toán.</p>';
      } catch (err) {
        Garage.toast(err.message, "error");
      } finally {
        btn.disabled = false;
      }
    };
    report.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true }));
  }
  document.querySelector("main").onclick = async (e) => {
    const btn = e.target.closest("[data-staff]");
    if (!btn) return;
    const a = btn.dataset.staff,
      id = Number(btn.dataset.id);
    if (a === "intake") return vehicleForm();
    if (a === "edit") return vehicleForm(vehicles.find((v) => v.id === id));
    if (a === "service") {
      btn.disabled = true;
      try {
        await Garage.startService(id);
      } catch (error) {
        Garage.toast(error.message, "error");
      } finally {
        btn.disabled = false;
      }
      return;
    }
    if (["deliver", "return", "booking"].includes(a)) {
      btn.disabled = true;
      try {
        await Garage.request(a === "booking" ? "/bookings/" + id : "/vehicles/" + id, {
          method: "PUT",
          body: {
            status: a === "deliver" ? "delivered" : a === "return" ? "waiting" : btn.dataset.status,
          },
        });
        await load();
      } catch (err) {
        Garage.toast(err.message, "error");
      } finally {
        btn.disabled = false;
      }
    }
  };
  document.getElementById("staffRefresh").onclick = () => {
    load();
    Garage.changed();
  };
  Garage.subscribe(load);
  Promise.resolve(user)
    .then((me) => {
      localStorage.setItem("user", JSON.stringify(me));
      allowed = Garage.permissionsFor(me);
      document.querySelectorAll(".nav-item").forEach((n) => {
        n.hidden = !allowed.includes(n.dataset.permission);
        n.disabled = n.hidden;
      });
      if (!Garage.workspace?.active) document.querySelector(".nav-item:not([hidden])")?.click();
      return load();
    })
    .catch((e) => {
      document.getElementById("staffError").hidden = false;
      document.getElementById("staffError").textContent = e.message;
    });
});
