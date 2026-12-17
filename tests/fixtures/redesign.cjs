/* Isolated browser QA data. Never imported by the application. */
const fs = require("node:fs");
const path = require("node:path");
const catalog = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../be/data/maintenance_catalog.json"), "utf8"),
);
const names = {
  admin: "Nguyễn Minh Anh",
  advisor: "Trần Hoàng Nam",
  accountant: "Lê Thu Hà",
  mechanic: "Phạm Đức Long",
  customer: "Nguyễn Ngọc Linh",
};
const userFor = (role) => ({
  id: { admin: 1, advisor: 2, accountant: 3, mechanic: 4, customer: 5 }[role],
  role,
  fullName: names[role],
  username: role,
  email: `${role}@example.test`,
  isActive: true,
  disabledPermissions: [],
});
const users = Object.keys(names).map(userFor);
const vehicles = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1,
  licensePlate: `${30 + i}A${12345 + i}`,
  customerId: 5,
  customerName: ["Nguyễn Ngọc Linh", "Trần Tuấn Anh", "Lê Phương Thảo"][i % 3],
  phone: "0901234567",
  carBrand: ["Toyota", "Mazda", "VinFast"][i % 3],
  carModel: ["Corolla Cross", "CX-5", "VF 8"][i % 3],
  receivedDate: "2026-12-03T02:30:00Z",
  status: ["waiting", "repairing", "completed", "delivered"][i % 4],
  repairTickets: [],
}));
const inventory = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1,
  name: ["Dầu động cơ tổng hợp 5W-30", "Lọc dầu động cơ", "Má phanh trước", "Lọc gió điều hòa"][
    i % 4
  ],
  sku: `AP-${1000 + i}`,
  manufacturer: "Phụ tùng chính hãng",
  quantity: [24, 12, 3, 0][i % 4],
  unitPrice: 180000 + i * 20000,
  fitments: [],
  highVoltage: false,
  createdAt: "2026-12-01T08:00:00Z",
}));
const wages = [
  { id: 1, name: "Thay dầu & lọc dầu động cơ", price: 150000 },
  { id: 2, name: "Kiểm tra hệ thống phanh", price: 250000 },
  { id: 3, name: "Bảo dưỡng điều hòa", price: 350000 },
];
const mechanics = [
  {
    id: 1,
    userId: 4,
    fullName: names.mechanic,
    phone: "0901234567",
    specialty: "Chẩn đoán & Bảo dưỡng",
    status: "active",
    openTickets: 2,
  },
];
const repairs = Array.from({ length: 9 }, (_, i) => ({
  id: i + 1,
  vehicleId: i + 1,
  vehicle: vehicles[i],
  mechanicId: 1,
  mechanicName: names.mechanic,
  status: ["working", "draft", "completed", "paid"][i % 4],
  totalAmount: 1250000 + i * 250000,
  createdAt: "2026-12-02T03:00:00Z",
  completedAt: i % 4 >= 2 ? "2026-12-03T04:00:00Z" : null,
  paidAt: i % 4 === 3 ? "2026-12-03T05:00:00Z" : null,
  items: [
    {
      id: i * 2 + 1,
      taskName: "Thay dầu động cơ & kiểm tra rò rỉ",
      partName: inventory[0].name,
      partId: 1,
      quantity: 4,
      partPrice: 180000,
      laborPrice: 150000,
      totalPrice: 870000,
      isCompleted: i % 4 !== 1,
    },
    {
      id: i * 2 + 2,
      taskName: "Kiểm tra má phanh & vệ sinh hệ thống",
      partName: "---",
      quantity: 1,
      partPrice: 0,
      laborPrice: 250000,
      totalPrice: 250000,
      isCompleted: i % 4 >= 2,
    },
  ],
}));
const visits = Array.from({ length: 7 }, (_, i) => ({
  id: i + 1,
  vehicleId: i + 1,
  licensePlate: vehicles[i].licensePlate,
  customerName: vehicles[i].customerName,
  carBrand: vehicles[i].carBrand,
  carModel: vehicles[i].carModel,
  concern: [
    "Bảo dưỡng định kỳ 40.000 km; kiểm tra tiếng kêu khi phanh.",
    "Kiểm tra điều hòa làm lạnh yếu.",
    "Kiểm tra tổng quát trước hành trình dài.",
  ][i % 3],
  initialInspection: "Đã kiểm tra ngoại thất và ghi nhận tình trạng tiếp nhận.",
  diagnosis: "Kiểm tra dầu, lọc và hệ thống phanh.",
  status: [
    "intake",
    "diagnosis",
    "awaiting_approval",
    "ready",
    "in_workshop",
    "qc_passed",
    "closed",
  ][i],
  mechanicId: 1,
  mechanicName: names.mechanic,
  vehicleStatus: i === 6 ? "delivered" : vehicles[i].status,
  ticketId: i >= 4 ? i + 1 : null,
  ticketStatus: i === 6 ? "paid" : i >= 4 ? "working" : null,
  createdAt: "2026-12-03T01:00:00Z",
  qcAt: i >= 5 ? "2026-12-03T05:00:00Z" : null,
  quotes:
    i >= 2
      ? [
          {
            id: 100 + i,
            stage: "final",
            revision: 1,
            status: i === 2 ? "pending" : "approved",
            totalAmount: 1120000,
            items: repairs[0].items,
          },
        ]
      : [],
}));
const bookings = Array.from({ length: 10 }, (_, i) => ({
  id: i + 1,
  customerName: vehicles[i].customerName,
  phone: "0901234567",
  preferredDate: "2026-12-04",
  service: ["maintenance", "repair", "spa"][i % 3],
  note: "Kiểm tra xe trước chuyến đi cuối tuần.",
  status: i < 4 ? "pending" : "confirmed",
  createdAt: "2026-12-03T01:00:00Z",
}));
const thread = {
  id: 10,
  customerId: 5,
  customerName: names.customer,
  vehicleId: 1,
  licensePlate: vehicles[0].licensePlate,
  carBrand: "Toyota",
  carModel: "Corolla Cross",
  advisorId: 2,
  advisorName: names.advisor,
  status: "open",
  unreadCount: 2,
  lastMessage: "Garage đã nhận yêu cầu kiểm tra của bạn.",
};
const operations = {
  shifts: [
    {
      id: 1,
      userId: 4,
      startsAt: "2026-12-04T01:00:00Z",
      endsAt: "2026-12-04T10:00:00Z",
      bay: "Khoang sửa chữa 02",
      status: "scheduled",
      note: "Bảo dưỡng định kỳ",
    },
  ],
  certificates: [
    {
      id: 1,
      userId: 4,
      kind: "diagnostics",
      issuer: "Trung tâm đào tạo kỹ thuật",
      certificateNumber: "KT-2026-014",
      validFrom: "2026-01-01",
      validUntil: "2027-12-31",
      status: "active",
    },
  ],
  leave: [
    {
      id: 1,
      userId: 4,
      fromDate: "2026-12-10",
      toDate: "2026-12-10",
      reason: "Công việc gia đình",
      status: "pending",
    },
  ],
};
const expenses = [
  {
    id: 1,
    documentNumber: "PC-202612-001",
    payee: "Nhà cung cấp phụ tùng",
    category: "parts",
    amount: 4500000,
    status: "submitted",
    createdBy: 3,
    createdByName: names.accountant,
    createdAt: "2026-12-03T02:00:00Z",
    note: "Bổ sung vật tư bảo dưỡng tháng 12",
  },
];
const messages = [
  {
    id: 1,
    senderId: 5,
    senderName: names.customer,
    senderRole: "customer",
    content: "Chào garage, xe của tôi có tiếng kêu nhẹ khi phanh. Nhờ anh kiểm tra giúp.",
    createdAt: "2026-12-03T02:00:00Z",
  },
  {
    id: 2,
    senderId: 2,
    senderName: names.advisor,
    senderRole: "advisor",
    content:
      "Chào chị Linh. Garage đã nhận yêu cầu và sẽ kiểm tra hệ thống phanh trong lượt bảo dưỡng hôm nay.",
    createdAt: "2026-12-03T02:05:00Z",
  },
];
const overview = {
  pendingCount: 2,
  outstanding: 4750000,
  readyCount: 2,
  awaitingQc: 0,
  paidCount: 2,
  receivedMonth: 12500000,
  spentMonth: 4500000,
  netMonth: 8000000,
  submittedCount: 1,
  approvedCount: 0,
  approvalCount: 1,
  actionCount: 3,
  month: "2026-12",
};

function dataFor(url, role, method, body = {}) {
  const p = url.pathname.replace(/^\/api/, "");
  if (p === "/auth/me") return userFor(role);
  if (p === "/auth/login") return { token: "visual-fixture", user: userFor("customer") };
  if (p === "/auth/register") return userFor("customer");
  if (p === "/bookings" && method === "POST") return { ...body, id: 42 };
  if (["/vehicles", "/vehicles/my-vehicles", "/maintenance/vehicles"].includes(p)) return vehicles;
  if (["/repairs", "/repairs/my-repairs", "/repairs/my-tasks"].includes(p)) return repairs;
  if (/^\/repairs\/\d+$/.test(p)) return repairs.find((x) => x.id === Number(p.split("/")[2]));
  if (/^\/vehicles\/\d+/.test(p)) return vehicles[0];
  if (p === "/inventory") return inventory;
  if (p === "/mechanics") return mechanics;
  if (["/auth/users", "/auth/customer-lookup", "/service/employees"].includes(p)) return users;
  if (p === "/settings/wages") return wages;
  if (p === "/settings/brands")
    return [
      { id: 1, name: "Toyota" },
      { id: 2, name: "Mazda" },
      { id: 3, name: "VinFast" },
    ];
  if (p === "/settings/params") return { max_cars_per_day: "30" };
  if (p === "/bookings") return bookings;
  if (p === "/service/visits") return visits;
  if (p === "/service/resources") return { vehicles, mechanics, inventory, wages };
  if (p === "/maintenance/catalog") return catalog;
  if (p === "/maintenance/profiles") return [];
  if (p === "/maintenance/reminders")
    return [
      {
        id: 1,
        status: "published",
        summary: {
          licensePlate: vehicles[0].licensePlate,
          component: "engine_oil",
          action: "replace",
          status: "soon",
          dueKm: 40000,
          dueDate: "2026-12-20",
          note: "Đối chiếu hồ sơ bảo dưỡng đã xác minh.",
        },
      },
    ];
  if (/^\/maintenance\/vehicles\/\d+$/.test(p))
    return { state: "missing_vehicle_details", care: null, profile: null, rules: [], records: [] };
  if (p === "/finance/overview") return overview;
  if (p === "/finance/ledger")
    return {
      items: url.searchParams.get("kind") === "receipts" ? [] : expenses,
      total: 1,
      page: 1,
      pageSize: 10,
      hasMore: false,
    };
  if (["/finance/expenses", "/finance/receipts"].includes(p)) return [];
  if (p === "/hr/operations") return operations;
  if (p === "/advisor/followups") return [];
  if (p === "/reports/revenue")
    return [
      { brand: "Toyota", revenue: 7500000, count: 4 },
      { brand: "Mazda", revenue: 3250000, count: 2 },
      { brand: "VinFast", revenue: 1750000, count: 1 },
    ];
  if (p === "/messaging/conversations") return { items: [thread], totalUnread: 2, hasMore: false };
  if (p === "/messaging/advisors") return [userFor("advisor")];
  if (/\/messaging\/conversations\/\d+\/messages$/.test(p))
    return method === "POST"
      ? {
          ...body,
          id: 3,
          senderId: userFor(role).id,
          senderName: names[role],
          createdAt: new Date().toISOString(),
        }
      : { conversation: thread, items: messages, customerReadId: 0, staffReadId: 2 };
  if (/\/messaging\/conversations\/\d+\/read$/.test(p)) return { read: true };
  if (/\/evidence$|\/movements$/.test(p)) return [];
  throw new Error(`Unhandled visual fixture: ${method} ${p}`);
}
module.exports = { dataFor, userFor };
