/* Vehicle registration and ownership: account links are always explicit IDs. */
document.addEventListener("DOMContentLoaded", async () => {
  if (!(await Garage.whenAllowed("reception"))) return;
  const byId = (id) => document.getElementById(id);
  const esc = Garage.escape;
  const canWorkshop = await Garage.whenAllowed("workshop");
  Garage.bindLicensePlateInput(document.getElementById("licensePlate"));
  Garage.bindLicensePlateInput(document.getElementById("editLicensePlate"));
  let vehicles = [],
    customers = [],
    brands = [];
  async function load(context = {}) {
    const canRender = Garage.refreshGuard(context);
    try {
      const data = await Garage.request("/vehicles");
      if (!canRender()) return;
      vehicles = data;
      render();
    } catch (error) {
      showToast(error.message, "error");
    }
  }
  function render() {
    const search = byId("vehicleSearch").value.toLowerCase();
    const labels = {
      waiting: "Chờ sửa",
      repairing: "Đang sửa",
      completed: "Chờ giao xe",
      delivered: "Đã giao xe",
    };
    byId("receptionTable").querySelector("tbody").innerHTML =
      vehicles
        .filter(
          (v) =>
            Garage.matchesLicensePlate(v.licensePlate, search) ||
            [v.licensePlate, v.customerName, v.phone, v.carBrand]
              .join(" ")
              .toLowerCase()
              .includes(search),
        )
        .map((v) => {
          const unpaid = v.repairTickets.some((t) => t.status !== "paid");
          return `<tr><td>${esc(Garage.formatLicensePlate(v.licensePlate))}</td><td>${esc(v.customerName)}<br><small>${esc(v.phone)} · ${v.customerId ? "Đã liên kết tài khoản" : "Khách vãng lai / chưa liên kết"}</small></td>
                <td>${esc(v.carBrand)} ${esc(v.carModel || "")}</td><td>${Garage.date(v.receivedDate)?.toLocaleDateString("vi-VN") || "—"}</td>
                <td><span class="badge badge-${v.status === "repairing" ? "working" : "pending"}">${v.status === "completed" && unpaid ? "Chờ thanh toán" : labels[v.status]}</span></td>
                <td><div class="vehicle-actions">
                ${v.status !== "delivered" && v.status !== "completed" && !unpaid && canWorkshop ? `<button class="btn btn-sm btn-primary" data-action="repair" data-id="${v.id}">Mở hồ sơ dịch vụ</button>` : ""}
                ${v.status === "completed" && !unpaid ? `<button class="btn btn-sm btn-success" data-action="deliver" data-id="${v.id}">Giao xe</button>` : ""}
                ${v.status === "delivered" ? `<button class="btn btn-sm btn-success" data-action="receive" data-id="${v.id}">Tiếp nhận lại</button>` : ""}
                <button class="btn btn-sm btn-secondary" data-action="edit" data-id="${v.id}">Sửa thông tin</button>
                ${!v.repairTickets.length ? `<button class="btn btn-sm btn-quiet-danger" data-action="delete" data-id="${v.id}" aria-label="Xóa xe ${esc(Garage.formatLicensePlate(v.licensePlate))}">Xóa</button>` : ""}</div></td>
                <td><button class="btn btn-sm" data-action="history" data-id="${v.id}">Lịch sử (${v.repairTickets.length})</button></td></tr>
                <tr id="vehicle-history-${v.id}" hidden><td colspan="7">${v.repairTickets.map((t) => `<p>#${t.id} · ${esc(t.mechanicName)} · ${{ draft: "Chờ sửa", working: "Đang sửa", completed: "Chờ thanh toán", paid: "Đã thanh toán" }[t.status]} · ${formatCurrency(t.totalAmount)}</p>`).join("") || "Chưa có lịch sử sửa chữa."}</td></tr>`;
        })
        .join("") || '<tr><td colspan="7" class="empty-state">Không có xe phù hợp</td></tr>';
  }
  async function choices(editing = null) {
    const [users, data, catalog] = await Promise.all([
      Garage.request("/auth/users"),
      Garage.request("/settings/brands"),
      Garage.request("/maintenance/catalog"),
    ]);
    customers = users.filter((u) => u.role === "customer");
    brands = [...data];
    for (const entry of catalog.brands || []) {
      if (!brands.some((b) => b.name.toLowerCase() === entry.brand.toLowerCase()))
        brands.push({ name: entry.brand });
    }
    for (const id of ["customerSelect", "editCustomerSelect"]) {
      byId(id).replaceChildren(
        new Option("Khách vãng lai / chưa liên kết", ""),
        ...customers.map((c) => new Option(c.fullName + " — " + c.email, c.id)),
      );
    }
    for (const id of ["brandSelect", "editBrandSelect"]) {
      byId(id).replaceChildren(
        new Option("-- Chọn hiệu xe --", ""),
        ...brands.map((b) => new Option(b.name, b.name)),
      );
      if (editing && !brands.some((b) => b.name === editing.carBrand))
        byId(id).add(new Option(editing.carBrand, editing.carBrand));
      const model = byId(id === "brandSelect" ? "modelSelect" : "editModelSelect");
      let list = byId(id + "Models");
      if (!list) {
        list = document.createElement("datalist");
        list.id = id + "Models";
        model.after(list);
        model.setAttribute("list", list.id);
      }
      model.placeholder = "Chọn gợi ý hoặc nhập dòng xe khác";
      const suggestions = () => {
        const entry = (catalog.brands || []).find(
          (b) => b.brand.toLowerCase() === byId(id).value.toLowerCase(),
        );
        list.replaceChildren(...(entry?.models || []).map((name) => new Option(name, name)));
      };
      byId(id).onchange = () => {
        model.value = "";
        suggestions();
      };
      if (editing) byId(id).value = editing.carBrand;
      suggestions();
    }
  }
  byId("btnNewReception").onclick = async () => {
    try {
      await choices();
      byId("receptionForm").reset();
      byId("receptionError").textContent = "";
      byId("receptionError").hidden = true;
      byId("receptionModal").showModal();
    } catch (error) {
      showToast(error.message, "error");
    }
  };
  byId("closeReceptionModal").onclick = () => byId("receptionModal").close();
  byId("closeEditModal").onclick = () => {
    byId("editVehicleModal").style.display = "none";
  };
  for (const [select, input] of [
    ["customerSelect", byId("receptionForm").elements.customerName],
    ["editCustomerSelect", byId("editCustomerName")],
  ]) {
    byId(select).onchange = (event) => {
      const customer = customers.find((c) => c.id === Number(event.target.value));
      if (customer) input.value = customer.fullName;
    };
  }
  for (const [formId, editing] of [
    ["receptionForm", false],
    ["editVehicleForm", true],
  ]) {
    byId(formId).onsubmit = async (event) => {
      event.preventDefault();
      const form = event.target;
      const button = form.querySelector('[type="submit"]');
      const get = (name, id) => (editing ? byId(id).value : form.elements[name].value);
      const data = {
        licensePlate: Garage.normalizeLicensePlate(get("licensePlate", "editLicensePlate")),
        customerName: get("customerName", "editCustomerName"),
        phone: get("phone", "editPhone"),
        address: get("address", "editAddress"),
        customerId: Number(byId(editing ? "editCustomerSelect" : "customerSelect").value) || null,
        carBrand: byId(editing ? "editBrandSelect" : "brandSelect").value,
        carModel: byId(editing ? "editModelSelect" : "modelSelect").value,
      };
      if (!data.carBrand) {
        showToast("Chọn hiệu xe trong danh mục.", "warning");
        return;
      }
      if (button) button.disabled = true;
      if (!editing) {
        byId("receptionError").textContent = "";
        byId("receptionError").hidden = true;
      }
      try {
        await Garage.request("/vehicles" + (editing ? "/" + byId("editVehicleId").value : ""), {
          method: editing ? "PUT" : "POST",
          body: data,
        });
        if (editing) byId("editVehicleModal").style.display = "none";
        else byId("receptionModal").close();
        showToast("Đã lưu thông tin xe.", "success");
        await load();
      } catch (error) {
        if (editing) showToast(error.message, "error");
        else {
          byId("receptionError").textContent = error.message;
          byId("receptionError").hidden = false;
          byId("receptionError").focus();
        }
      } finally {
        if (button) button.disabled = false;
      }
    };
  }
  byId("vehicleSearch").oninput = render;
  byId("receptionTable").onclick = async (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const vehicle = vehicles.find((v) => v.id === Number(button.dataset.id));
    const action = button.dataset.action;
    if (action === "history") {
      const row = byId("vehicle-history-" + vehicle.id);
      row.hidden = !row.hidden;
      return;
    }
    try {
      if (action === "edit") {
        await choices(vehicle);
        for (const [id, key] of [
          ["editVehicleId", "id"],
          ["editCustomerName", "customerName"],
          ["editPhone", "phone"],
          ["editAddress", "address"],
          ["editLicensePlate", "licensePlate"],
          ["editBrandSelect", "carBrand"],
          ["editModelSelect", "carModel"],
          ["editCustomerSelect", "customerId"],
        ]) {
          byId(id).value =
            key === "licensePlate" ? Garage.formatLicensePlate(vehicle[key]) : vehicle[key] || "";
        }
        byId("editVehicleModal").style.display = "block";
        return;
      }
      if (action === "repair") {
        button.disabled = true;
        try {
          await Garage.startService(vehicle.id);
        } finally {
          button.disabled = false;
        }
        return;
      }
      if (
        !confirm(
          {
            deliver: "Xác nhận đã giao xe cho khách?",
            receive: "Tiếp nhận xe cho lần sửa mới?",
            delete: "Xóa xe chưa có lịch sử sửa chữa?",
          }[action],
        )
      )
        return;
      await Garage.request(
        "/vehicles/" + vehicle.id,
        action === "delete"
          ? { method: "DELETE" }
          : { method: "PUT", body: { status: action === "deliver" ? "delivered" : "waiting" } },
      );
      showToast("Đã cập nhật xe.", "success");
      await load();
    } catch (error) {
      showToast(error.message, "error");
    }
  };
  Garage.subscribe(load);
  load();
});
