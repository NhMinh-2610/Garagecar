/* Định dạng biển số dùng chung; khóa lưu trữ không có dấu phân cách. */
Garage.normalizeLicensePlate = (value) =>
  String(value || "")
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
Garage.formatLicensePlate = (value) => {
  const normalized = Garage.normalizeLicensePlate(value);
  const match = normalized.match(/^(\d{2}[A-Z]{1,2})(\d{4,5})$/);
  if (!match)
    return String(value || "")
      .trim()
      .toUpperCase();
  const number = match[2];
  return `${match[1]}-${number.length === 5 ? number.slice(0, 3) + "." + number.slice(3) : number}`;
};
Garage.matchesLicensePlate = (plate, query) => {
  const normalized = Garage.normalizeLicensePlate(query);
  return Boolean(normalized) && Garage.normalizeLicensePlate(plate).includes(normalized);
};
Garage.bindLicensePlateInput = (input) => {
  if (!input || input.dataset.plateFormat) return;
  input.dataset.plateFormat = "true";
  input.placeholder = "30A-123.45";
  input.autocomplete = "off";
  input.maxLength = 15;
  input.value = Garage.formatLicensePlate(input.value);
  input.addEventListener("blur", () => {
    input.value = Garage.formatLicensePlate(input.value);
  });
};

/* Gửi biểu mẫu dialog: chặn gửi lặp và giữ dữ liệu khi lưu thất bại. */
Garage.bindDialogForm = (dialog, save, onSaved, { focusError = false } = {}) => {
  const form = dialog.querySelector("form");
  const submitButton = form.querySelector('[type="submit"]');
  const errorMessage = dialog.querySelector(".care-error");
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submitButton.disabled || !form.reportValidity()) return;
    submitButton.disabled = true;
    submitButton.setAttribute("aria-busy", "true");
    try {
      const result = await save(form);
      dialog.close();
      await onSaved?.(result);
    } catch (error) {
      errorMessage.textContent = error.message;
      if (focusError) errorMessage.focus();
    } finally {
      submitButton.disabled = false;
      submitButton.removeAttribute("aria-busy");
    }
  };
};
