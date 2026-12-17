document.addEventListener("DOMContentLoaded", async () => {
  // Both finance roles use the same data and controls.
  if (!(await Garage.whenAllowed("finance"))) return;
  const byId = (id) => document.getElementById(id);
  const user = await Garage.permissionsReady;
  const host = byId("finance-section");
  if (!host) return;
  host.innerHTML = `<div class="section-heading">
              <div>
                <p class="eyebrow">AUTOPRO · QUẢN LÝ GARAGE</p>
                <h1>Tài chính · Thu tiền</h1>
                <p class="section-description">
                  Đối chiếu phiếu, ghi nhận tiền đã nhận và tra cứu lịch sử thu.
                </p>
              </div>
            </div>
            <div class="metrics">
              <div class="metric">
                <span>Phiếu chờ thu</span>
                <strong id="financePending">—</strong>
                <small>Chỉ gồm phiếu đã sửa xong</small>
              </div>
              <div class="metric">
                <span>Tổng chờ thu</span>
                <strong id="financeOutstanding">—</strong>
                <small>Chưa ghi nhận vào doanh thu</small>
              </div>
              <div class="metric">
                <span>Đã thu trong tháng</span>
                <strong id="financeMonth">—</strong>
                <small>Theo ngày thanh toán</small>
              </div>
              <div class="metric">
                <span>Phiếu đã thu</span>
                <strong id="financePaidCount">—</strong>
                <small>Tổng phiếu đã thanh toán</small>
              </div>
            </div>
            <div class="finance-layout">
              <div class="card finance-entry">
                <h3>Lập phiếu thu</h3>
                <p class="muted">Kiểm tra khách hàng và số tiền trước khi xác nhận.</p>
                <div class="form-group">
                  <label
                    >Chọn phiếu đã hoàn thành<select id="paymentSelect">
                      <option value="">Chọn phiếu sửa</option>
                    </select>
                  </label>
                </div>
                <div id="financeSelectionSummary" class="finance-selection-summary" aria-live="polite"></div>
                <div class="notice finance-payment-note">
                  <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><use href="/static/shared/icons.svg#info"></use></svg> Chỉ xác nhận sau khi garage đã nhận đủ
                  tiền. Phiếu đã thu được khóa chỉnh sửa.
                </div>
              </div>
              <div class="card invoice-box">
                <div class="invoice-header">
                  <span class="eyebrow">AUTOPRO / PHIẾU THU</span>
                  <h3>Chi tiết thanh toán</h3>
                  <p></p>
                </div>
                <div class="invoice-details">
                  <p class="empty-state">Chọn phiếu để xem chi tiết.</p>
                </div>
                <div class="invoice-actions">
                  <button class="btn btn-success" id="confirmPayment">Xác nhận thu tiền</button>
                </div>
              </div>
            </div>
            <div class="card">
              <div class="card-heading">
                <div>
                  <h3>Lịch sử thu tiền</h3>
                  <p class="muted">Có thể xem và in lại phiếu đã thu.</p>
                </div>
                <input
                  id="paymentSearch"
                  type="search"
                  placeholder="Tìm mã phiếu, biển số, khách hàng…"
                  aria-label="Tìm phiếu thu"
                />
              </div>
              <div class="table-responsive">
                <table data-page-size="8" class="data-table" id="paymentHistory">
                  <thead>
                    <tr>
                      <th>Phiếu</th>
                      <th>Khách hàng / Xe</th>
                      <th>Ngày thu</th>
                      <th>Số tiền</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colspan="5" class="empty-state">Đang tải dữ liệu…</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>`;
  const select = byId("paymentSelect");
  const button = byId("confirmPayment");
  const paymentControls = document.createElement("div");
  paymentControls.className = "form-grid payment-controls";
  paymentControls.innerHTML =
    '<label class="form-group">Phương thức thu<select id="receiptMethod"><option value="cash">Tiền mặt</option><option value="bank">Chuyển khoản</option><option value="card">Thẻ</option></select></label><label class="form-group">Mã giao dịch<input id="receiptReference" maxlength="100" aria-describedby="receiptReferenceHelp"></label><p id="receiptReferenceHelp" class="field-help">Bắt buộc có mã giao dịch khi thu qua ngân hàng hoặc thẻ.</p>';
  host.querySelector(".finance-payment-note").before(paymentControls);
  const details = document.querySelector(".invoice-details");
  const print = document.createElement("button");
  print.className = "btn btn-secondary";
  print.textContent = "In phiếu";
  print.onclick = () => window.print();
  button.after(print);
  let all = [],
    visits = [],
    selectedId = null;
  const esc = Garage.escape;
  function preview(ticket = null) {
    button.disabled =
      !ticket ||
      ticket.status === "paid" ||
      (ticket.serviceVisitId &&
        !ticket.qcAt &&
        !visits.some((v) => v.id === ticket.serviceVisitId && v.qcAt));
    print.disabled = !ticket || ticket.status !== "paid";
    byId("financeSelectionSummary").innerHTML = ticket
      ? `<span>${ticket.status === "paid" ? "Số tiền đã thu" : "Số tiền cần thu"}</span><strong>${formatCurrency(ticket.totalAmount)}</strong><small>Phiếu #${ticket.id} · ${esc(Garage.formatLicensePlate(ticket.vehicle.licensePlate))}</small>`
      : "<span>Số tiền cần thu</span><strong>—</strong><small>Chọn phiếu để kiểm tra số tiền thanh toán.</small>";
    details.innerHTML = ticket
      ? `<div class="summary-row"><span>Phiếu sửa</span><strong>#${ticket.id}</strong></div>
            <div class="summary-row"><span>Khách hàng</span><strong>${esc(ticket.vehicle.customerName)}</strong></div>
            <div class="summary-row"><span>Biển số</span><strong>${esc(Garage.formatLicensePlate(ticket.vehicle.licensePlate))}</strong></div>
            <div class="table-responsive"><table><thead><tr><th>Hạng mục</th><th>SL</th><th>Thành tiền</th></tr></thead><tbody>
            ${ticket.items.map((i) => `<tr><td>${esc(i.taskName)}</td><td>${i.quantity}</td><td>${formatCurrency(i.totalPrice)}</td></tr>`).join("")}</tbody></table></div>
            <div class="summary-row invoice-total"><strong>Tổng thanh toán</strong><strong>${formatCurrency(ticket.totalAmount)}</strong></div>
            <p><span class="badge ${ticket.status === "paid" ? "badge-done" : "badge-warning"}">${ticket.status === "paid" ? "Đã thu tiền" : "Chưa thu tiền"}</span>
            ${ticket.paidAt ? Garage.date(ticket.paidAt).toLocaleString("vi-VN") : ""}</p>${ticket.serviceVisitId && !ticket.qcAt && !visits.some((v) => v.id === ticket.serviceVisitId && v.qcAt) ? '<p class="notice">Cần nghiệm thu tại mục Cố vấn & Báo giá trước khi thu tiền.</p>' : ""}`
      : '<p class="empty-state">Chọn phiếu đã hoàn thành để xem chi tiết và thu tiền.</p>';
  }
  function renderHistory() {
    const search = byId("paymentSearch").value.toLowerCase();
    const rows = all
      .filter(
        (r) =>
          r.status === "paid" &&
          [
            r.id,
            r.vehicle?.licensePlate,
            Garage.formatLicensePlate(r.vehicle?.licensePlate),
            r.vehicle?.customerName,
          ]
            .join(" ")
            .toLowerCase()
            .includes(search),
      )
      .sort((a, b) => Garage.date(b.paidAt) - Garage.date(a.paidAt));
    byId("paymentHistory").querySelector("tbody").innerHTML =
      rows
        .map(
          (r) => `<tr><td>#${r.id}</td>
            <td><strong>${esc(r.vehicle.customerName)}</strong><br><small>${esc(Garage.formatLicensePlate(r.vehicle.licensePlate))}</small></td>
            <td>${r.paidAt ? Garage.date(r.paidAt).toLocaleString("vi-VN") : "Chưa có ngày thu"}</td><td><strong>${formatCurrency(r.totalAmount)}</strong></td>
            <td><button class="btn btn-sm" data-invoice="${r.id}">Xem / In lại</button></td></tr>`,
        )
        .join("") || '<tr><td colspan="5" class="empty-state">Chưa có phiếu thu phù hợp.</td></tr>';
  }
  async function load(context = {}) {
    const canRender = Garage.refreshGuard(context);
    try {
      const [data, serviceVisits, totals] = await Promise.all([
        Garage.request("/repairs"),
        Garage.request("/service/visits"),
        Garage.request("/finance/overview"),
      ]);
      renderOverview(totals);
      if (!canRender()) return;
      visits = Array.isArray(serviceVisits) ? serviceVisits : [];
      all = data;
      const pending = all.filter((r) => r.status === "completed");
      const value = select.value;
      select.replaceChildren(
        new Option(pending.length ? "-- Chọn phiếu chờ thu --" : "Không có phiếu chờ thu", ""),
        ...pending.map(
          (r) =>
            new Option(
              "#" +
                r.id +
                " — " +
                Garage.formatLicensePlate(r.vehicle.licensePlate) +
                " — " +
                formatCurrency(r.totalAmount),
              r.id,
            ),
        ),
      );
      select.value = value;
      preview(all.find((r) => r.id === selectedId));
      renderHistory();
      byId("financeLoadError").hidden = true;
    } catch (error) {
      byId("financeLoadError").textContent = "Chưa đồng bộ tài chính: " + error.message;
      byId("financeLoadError").hidden = false;
    }
  }
  select.onchange = () => {
    selectedId = Number(select.value) || null;
    preview(all.find((r) => r.id === selectedId));
  };
  window.openPaymentForTicket = async (id) => {
    document.querySelector('.nav-item[data-target="finance-section"]')?.click();
    await load();
    selectedId = Number(id);
    const ticket = all.find((r) => r.id === selectedId);
    if (!ticket || !["completed", "paid"].includes(ticket.status)) {
      showToast("Phiếu chưa sẵn sàng để thu tiền.", "warning");
      return;
    }
    select.value = ticket.status === "completed" ? String(id) : "";
    preview(ticket);
    document.querySelector(".invoice-box").scrollIntoView({ behavior: "smooth", block: "center" });
  };
  byId("paymentSearch").oninput = renderHistory;
  byId("paymentHistory").onclick = (event) => {
    const action = event.target.closest("[data-invoice]");
    if (!action) return;
    selectedId = Number(action.dataset.invoice);
    select.value = "";
    preview(all.find((r) => r.id === selectedId));
    document.querySelector(".invoice-box").scrollIntoView({ behavior: "smooth", block: "center" });
  };
  button.onclick = async () => {
    if (!selectedId || !confirm("Xác nhận garage đã nhận đủ tiền cho phiếu #" + selectedId + "?"))
      return;
    button.disabled = true;
    try {
      const method = byId("receiptMethod").value,
        reference = byId("receiptReference").value.trim();
      await Garage.request("/repairs/" + selectedId, {
        method: "PUT",
        body: {
          status: "paid",
          ...(method !== "cash" || reference
            ? { paymentMethod: method, paymentReference: reference }
            : {}),
        },
      });
      byId("receiptReference").value = "";
      showToast("Đã ghi nhận thu tiền.", "success");
      await refresh();
    } catch (error) {
      showToast(error.message, "error");
      await load();
    }
  };
  // Shared expense ledger and task notifications. No dependency on HR access.
  const ops = document.createElement("section");
  ops.id = "financeOps-section";
  ops.className = "professional-workspace";
  ops.innerHTML = `<div class="section-heading"><div><p class="eyebrow">AUTOPRO · TÀI CHÍNH</p><h1>Đề nghị chi & Sổ thu</h1><p class="section-description">Lập đề nghị → quản trị duyệt → ghi nhận đã chi. Người lập không tự duyệt.</p></div><button class="btn btn-primary" data-finance-action="create">＋ Lập đề nghị chi</button></div><div class="operations-tabs" role="tablist" aria-label="Sổ tài chính"><button type="button" role="tab" aria-selected="true" data-ledger="expenses">Đề nghị chi</button><button type="button" role="tab" aria-selected="false" data-ledger="receipts">Sổ phiếu thu</button></div><div class="operations-filter"><label>Trạng thái<select id="expenseStatus"><option value="all">Tất cả trạng thái</option><option value="submitted">Chờ duyệt</option><option value="approved">Đã duyệt · Chờ chi</option><option value="paid">Đã chi</option><option value="rejected">Bị từ chối</option><option value="cancelled">Đã hủy</option></select></label><label>Tìm chứng từ<input type="search" id="financeLedgerSearch" maxlength="200" placeholder="Mã chứng từ, người nhận, người lập…"></label></div><p id="financeLedgerError" class="inline-message error" role="alert" hidden></p><div class="card"><p id="financeLedgerHint" class="panel-note"></p><div class="table-responsive"><table data-no-pagination="true"><thead id="financeLedgerHead"></thead><tbody id="financeLedgerBody"></tbody></table></div><div class="care-pagination"><button class="btn btn-sm" id="financeLedgerPrevious" type="button">Trang trước</button><span id="financeLedgerPage" role="status"></span><button class="btn btn-sm" id="financeLedgerNext" type="button">Trang sau</button></div></div>`;
  host.after(ops);
  const opsNav = document.createElement("button");
  opsNav.className = "nav-item";
  opsNav.dataset.target = ops.id;
  opsNav.dataset.permission = "finance";
  opsNav.textContent = "Đề nghị chi & Sổ thu";
  opsNav.onclick = () => Garage.navigate(ops.id);
  document.querySelector("#sidebar nav").append(opsNav);
  const labels = {
    submitted: "Chờ duyệt",
    approved: "Đã duyệt · Chờ chi",
    paid: "Đã chi",
    rejected: "Bị từ chối",
    cancelled: "Đã hủy",
    cash: "Tiền mặt",
    bank: "Chuyển khoản",
    card: "Thẻ",
    parts: "Phụ tùng",
    tools: "Dụng cụ",
    rent: "Thuê mặt bằng",
    utilities: "Điện / nước",
    other: "Khác",
  };
  const money = formatCurrency;
  const time = (value) =>
    value ? Garage.date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—";
  const action = (name, label, id) =>
    `<button type="button" class="btn btn-sm" data-finance-action="${name}" data-id="${id}">${label}</button>`;
  const ledgerState = { kind: "expenses", status: "all", query: "", page: 1 };
  let ledgerRows = [],
    ledgerRequest = 0,
    searchTimer;
  function openExpenses(status = "all") {
    ledgerState.kind = "expenses";
    ledgerState.status = status;
    ledgerState.page = 1;
    ledgerState.query = "";
    byId("expenseStatus").value = status;
    byId("financeLedgerSearch").value = "";
    Garage.navigate(ops.id);
    return loadLedger();
  }
  async function loadLedger(context = {}) {
    const requestId = ++ledgerRequest;
    const guard = Garage.refreshGuard(context);
    const params = new URLSearchParams({
      kind: ledgerState.kind,
      status: ledgerState.status,
      q: ledgerState.query,
      page: ledgerState.page,
      pageSize: 10,
    });
    try {
      const data = await Garage.request("/finance/ledger?" + params);
      if (requestId !== ledgerRequest || !guard()) return;
      const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize));
      if (data.page > lastPage) {
        ledgerState.page = lastPage;
        return loadLedger(context);
      }
      ledgerRows = data.items;
      const expense = ledgerState.kind === "expenses";
      ops
        .querySelectorAll("[data-ledger]")
        .forEach((b) =>
          b.setAttribute("aria-selected", String(b.dataset.ledger === ledgerState.kind)),
        );
      byId("expenseStatus").closest("label").hidden = !expense;
      byId("financeLedgerSearch").placeholder = expense
        ? "Mã chứng từ, người nhận, người lập…"
        : "Biển số, khách hàng, mã giao dịch, người thu…";
      byId("financeLedgerHint").textContent = expense
        ? "Chỉ khoản đã ghi chi mới được tính vào tiền đã chi. Duyệt đề nghị chưa làm phát sinh dòng tiền."
        : "Phiếu thu có người nhận và phương thức thực tế. Phiếu cũ chưa có chứng từ vẫn tra cứu tại Lịch sử thu tiền.";
      const headers = expense
        ? ["Chứng từ / Người nhận", "Số tiền", "Trạng thái / Lịch sử", "Thao tác"]
        : [
            "Phiếu thu / Phiếu sửa",
            "Khách hàng / Xe",
            "Số tiền / Phương thức",
            "Người thu / Thời điểm",
            "Thao tác",
          ];
      byId("financeLedgerHead").innerHTML =
        `<tr>${headers.map((x) => `<th>${x}</th>`).join("")}</tr>`;
      byId("financeLedgerBody").innerHTML =
        ledgerRows
          .map((x) =>
            expense
              ? `<tr data-expense="${x.id}"><td><strong>${esc(x.documentNumber)}</strong><small>${esc(x.payee)} · ${esc(labels[x.category] || x.category)}</small><small>${esc(x.note)}</small></td><td>${money(x.amount)}</td><td><strong>${esc(labels[x.status])}</strong><small>Lập: ${esc(x.createdByName || "#" + x.createdBy)} · ${esc(time(x.createdAt))}</small>${x.approvedBy ? `<small>Duyệt: ${esc(x.approvedByName || "#" + x.approvedBy)} · ${esc(time(x.approvedAt))}</small>` : ""}${x.decidedBy && ["rejected", "cancelled"].includes(x.status) ? `<small>Quyết định: ${esc(x.decidedByName || "#" + x.decidedBy)} · ${esc(time(x.decidedAt))}</small>` : ""}${x.decisionNote ? `<small>Lý do / ghi chú: ${esc(x.decisionNote)}</small>` : ""}${x.paidBy ? `<small>Chi: ${esc(x.paidByName || "#" + x.paidBy)} · ${esc(time(x.paidAt))} · ${esc(labels[x.method])} · ${esc(x.reference || "—")}</small>` : ""}</td><td><div class="actions">${x.status === "submitted" ? (user.role === "admin" && x.createdBy !== user.id ? action("approve", "Duyệt", x.id) + action("reject", "Từ chối", x.id) : "") + (x.createdBy === user.id || user.role === "admin" ? action("cancel", "Hủy đề nghị", x.id) : "") : x.status === "approved" ? action("pay", "Ghi nhận đã chi", x.id) : ""}</div></td></tr>`
              : `<tr><td>PT-${x.id} / #${x.ticketId}</td><td>${esc(x.customerName)}<small>${esc(Garage.formatLicensePlate(x.licensePlate))}</small></td><td>${money(x.amount)}<small>${esc(labels[x.method])} · ${esc(x.reference || "—")}</small></td><td>${esc(x.receivedByName || "#" + x.receivedBy)}<small>${esc(time(x.createdAt))}</small></td><td>${action("receipt", "Xem phiếu", x.ticketId)}</td></tr>`,
          )
          .join("") || `<tr><td colspan="${headers.length}">Không có chứng từ phù hợp.</td></tr>`;
      byId("financeLedgerPage").textContent =
        `Trang ${data.page} / ${Math.max(1, Math.ceil(data.total / data.pageSize))} · ${data.total} chứng từ`;
      byId("financeLedgerPrevious").disabled = data.page <= 1;
      byId("financeLedgerNext").disabled = !data.hasMore;
      byId("financeLedgerError").hidden = true;
    } catch (error) {
      if (requestId !== ledgerRequest) return;
      byId("financeLedgerError").textContent = "Chưa đồng bộ sổ tài chính: " + error.message;
      byId("financeLedgerError").hidden = false;
    }
  }
  ops.querySelectorAll("[data-ledger]").forEach(
    (b) =>
      (b.onclick = () => {
        ledgerState.kind = b.dataset.ledger;
        ledgerState.page = 1;
        loadLedger();
      }),
  );
  byId("expenseStatus").onchange = (event) => {
    ledgerState.status = event.target.value;
    ledgerState.page = 1;
    loadLedger();
  };
  byId("financeLedgerSearch").oninput = (event) => {
    ledgerState.query = event.target.value;
    ledgerState.page = 1;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadLedger, 250);
  };
  byId("financeLedgerPrevious").onclick = () => {
    ledgerState.page--;
    loadLedger();
  };
  byId("financeLedgerNext").onclick = () => {
    ledgerState.page++;
    loadLedger();
  };
  const notification = document.createElement("details");
  notification.className = "finance-notifications";
  notification.innerHTML = `<summary aria-label="Việc tài chính cần xử lý"><svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><use href="/static/shared/icons.svg#wallet"></use></svg><span class="finance-notification-label">Thu chi</span><span id="financeActionCount" role="status">—</span></summary><div class="finance-notification-panel"><strong>Việc tài chính cần xử lý</strong><p>Cập nhật từ hệ thống, tối đa mỗi 20 giây khi trang đang mở.</p><button class="btn" data-finance-go="collect">Sẵn sàng thu: <b id="financeReadyCount">—</b></button><p>Chờ nghiệm thu: <b id="financeQcCount">—</b></p><button class="btn" data-finance-go="submitted">Chi chờ duyệt: <b id="financeSubmittedCount">—</b></button><button class="btn" data-finance-go="approved">Đã duyệt chờ chi: <b id="financeApprovedCount">—</b></button><small id="financeNotificationStatus" role="status">Đang tải…</small></div>`;
  document.querySelector(".topbar").append(notification);
  const overview = document.createElement("div");
  overview.className = "finance-overview card";
  overview.innerHTML = `<div class="card-heading"><h3>Dòng tiền tháng <span id="financePeriod"></span></h3></div><div class="care-summary"><div><strong id="financeSpent">—</strong><span>Đã chi trong tháng</span></div><div><strong id="financeNet">—</strong><span>Thu trừ chi trong tháng</span></div></div><p class="field-help">Theo ngày thực thu / chi, múi giờ Việt Nam. Chênh lệch dòng tiền không phải lợi nhuận kế toán.</p><p id="financeLoadError" class="inline-message error" role="alert" hidden></p>`;
  host.querySelector(".metrics").after(overview);
  const refreshButton = document.createElement("button");
  refreshButton.type = "button";
  refreshButton.id = "financeRefresh";
  refreshButton.className = "btn btn-secondary";
  refreshButton.textContent = "Làm mới tài chính";
  host.querySelector(".section-heading").append(refreshButton);
  function renderOverview(totals) {
    for (const [id, key, currency] of [
      ["financePending", "pendingCount"],
      ["financeOutstanding", "outstanding", true],
      ["financeMonth", "receivedMonth", true],
      ["financePaidCount", "paidCount"],
      ["financeSpent", "spentMonth", true],
      ["financeNet", "netMonth", true],
      ["financeActionCount", "actionCount"],
      ["financeReadyCount", "readyCount"],
      ["financeQcCount", "awaitingQc"],
      ["financeSubmittedCount", "submittedCount"],
      ["financeApprovedCount", "approvedCount"],
    ]) {
      byId(id).textContent = currency ? money(totals[key]) : String(totals[key]);
    }
    byId("financePeriod").textContent = totals.month;
    byId("financeNotificationStatus").textContent =
      "Đồng bộ lúc " + new Date().toLocaleTimeString("vi-VN");
    notification
      .querySelector("summary")
      .setAttribute("aria-label", `Thu chi: ${totals.actionCount} việc cần xử lý`);
  }
  notification.onclick = (event) => {
    const b = event.target.closest("[data-finance-go]");
    if (!b) return;
    notification.open = false;
    if (b.dataset.financeGo === "collect") Garage.navigate(host.id);
    else openExpenses(b.dataset.financeGo);
  };
  function dialog(title, body, save) {
    const d = document.createElement("dialog");
    d.className = "care-dialog finance-dialog";
    d.innerHTML = `<div class="card-heading"><h3>${esc(title)}</h3><button type="button" class="btn-icon" data-close aria-label="Đóng">×</button></div><form>${body}<p class="care-error text-red" role="alert"></p><button type="submit" class="btn btn-primary">Xác nhận</button></form>`;
    document.body.append(d);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.onclose = () => d.remove();
    Garage.bindDialogForm(d, (f) => save(Object.fromEntries(new FormData(f))), refresh);
    d.showModal();
    d.querySelector("input,textarea,select")?.focus();
  }
  const input = (label, name, extra = "") =>
    `<label class="form-group">${label}<input name="${name}" required ${extra}></label>`;
  const note = (required = false) =>
    `<label class="form-group">${required ? "Lý do (bắt buộc)" : "Ghi chú quyết định (tùy chọn)"}<textarea name="note" rows="3" maxlength="2000" ${required ? 'required minlength="3"' : ""}></textarea></label>`;
  ops.onclick = (event) => {
    const b = event.target.closest("[data-finance-action]");
    if (!b) return;
    const type = b.dataset.financeAction,
      id = Number(b.dataset.id);
    const post = (path, body) => Garage.request(path, { method: "POST", body });
    if (type === "receipt") return window.openPaymentForTicket(id);
    if (type === "create")
      return dialog(
        "Lập đề nghị chi",
        `<p class="field-help">Kế toán lập đề nghị để quản trị duyệt. Người lập không tự duyệt chứng từ.</p><label class="form-group">Nhóm chi<select name="category">${["parts", "tools", "rent", "utilities", "other"].map((k) => `<option value="${k}">${labels[k]}</option>`).join("")}</select></label>` +
          input("Người nhận / Nhà cung cấp", "payee", 'maxlength="200"') +
          input("Số chứng từ / hóa đơn", "documentNumber", 'minlength="3" maxlength="100"') +
          input(
            "Số tiền (đ)",
            "amount",
            'type="number" min="0.01" max="999999999999.99" step="0.01"',
          ) +
          note(true),
        (f) => post("/finance/expenses", { ...f, amount: f.amount }),
      );
    const expense = ledgerRows.find((x) => x.id === id);
    if (!expense) return;
    const context = `<div class="workflow-context"><strong>${esc(expense.documentNumber)} · ${money(expense.amount)}</strong><p>${esc(expense.payee)} · ${esc(expense.note)}</p></div>`;
    if (type === "pay")
      return dialog(
        "Ghi nhận đã chi tiền",
        context +
          `<p class="notice">Chỉ ghi sổ sau khi thực tế đã chi tiền. Thao tác này không chuyển tiền qua ngân hàng.</p><label class="form-group">Phương thức<select name="method"><option value="cash">Tiền mặt</option><option value="bank">Chuyển khoản</option><option value="card">Thẻ</option></select></label><label class="form-group">Mã giao dịch (bắt buộc với ngân hàng/thẻ)<input name="reference" maxlength="100"></label>`,
        (f) => post(`/finance/expenses/${id}/pay`, f),
      );
    dialog(
      type === "approve"
        ? "Duyệt đề nghị chi"
        : type === "reject"
          ? "Từ chối đề nghị chi"
          : "Hủy đề nghị chi",
      context + note(type !== "approve"),
      (f) => post(`/finance/expenses/${id}/${type}`, f),
    );
  };
  async function refresh(context = {}) {
    await Promise.allSettled([load(context), loadLedger(context)]);
  }
  byId("financeRefresh").onclick = () => refresh();
  Garage.finance = { refresh, openExpenses };
  // Only the badge and totals refresh during editing; drafts and filters stay intact.
  setInterval(async () => {
    if (document.hidden) return;
    try {
      renderOverview(await Garage.request("/finance/overview", { silent: true }));
    } catch {
      byId("financeNotificationStatus").textContent =
        "Mất đồng bộ · Bấm Làm mới tài chính để thử lại";
    }
  }, 20000);
  Garage.subscribe(refresh);
  preview();
  refresh();
});
