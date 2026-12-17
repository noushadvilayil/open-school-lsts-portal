"use strict";

const FEE_PER_STUDENT = 150; // ₹150 per participant

const CATEGORY_CLASSES = {
  "KIDS 1": ["LKG"],
  "KIDS 2": ["UKG"],
  "SUB JUNIOR": ["Grade 1", "Grade 2"],
  "JUNIOR": ["Grade 3", "Grade 4"],
  "SENIOR": ["Grade 5", "Grade 6", "Grade 7"]
};

const TALENT_AREAS = [
  { name: "Leadership Talent", icon: "🌟", className: "talent-leadership" },
  { name: "Innovative Talent", icon: "💡", className: "talent-innovative" },
  { name: "Technical Talent", icon: "⚙️", className: "talent-technical" }
];

const DEFAULT_STUDENTS = [];

const AUTH_ACCOUNTS = {
  school: {
    username: "User",
    password: "12345",
    role: "school",
    label: "🏫 School User",
    bannerTitle: "OPEN SCHOOL LITTLE SCHOLAR REGISTRATION PORTAL"
  },
  admin: {
    username: "Admin",
    password: "12345",
    role: "admin",
    label: "🛡️ Admin",
    bannerTitle: "ADMINISTRATION • ALL SCHOOL REGISTRATIONS"
  }
};

let selectedLoginRole = "school";
let currentAuthRole = null;

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    showToast("Storage limit reached; recent receipt image could not be cached.", true);
  }
}

let studentDirectory = loadJson("lsts_students", DEFAULT_STUDENTS);
let participants = loadJson("lsts_participants", []);
let paymentRecords = loadJson("lsts_payments", []);
let marksMap = loadJson("lsts_marks", {});
let tabSortByRank = false;
let selectedStudentAdms = [];
let showingPaymentList = false;
let currentReceiptDataUrl = null;
let currentReceiptName = "";

// Helpers
function formatCurrentDate() {
  return new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function updateCurrentDateDisplay() {
  const formatted = formatCurrentDate();
  const dashDate = document.getElementById("dashboardDateText");
  if (dashDate) dashDate.textContent = formatted;
}

function showToast(message, isError = false) {
  const container = document.getElementById("toastContainer");
  const toast = document.createElement("div");
  toast.className = "toast" + (isError ? " toast-error" : "");
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3200);
}

function createCell(text, className = "") {
  const td = document.createElement("td");
  if (className) td.className = className;
  td.textContent = text;
  return td;
}

function createPillCell(text, pillClass) {
  const td = document.createElement("td");
  const span = document.createElement("span");
  span.className = pillClass;
  span.textContent = text;
  td.appendChild(span);
  return td;
}

function getTalentBadgeClass(talentArea) {
  const match = TALENT_AREAS.find(t => t.name === talentArea);
  return match ? `talent-pill ${match.className}` : "talent-pill";
}

function getParticipantTalentArea(participant) {
  if (participant.talentArea) return participant.talentArea;
  if (participant.cls) return `${participant.cls} / ${participant.div || "-"}`;
  return "-";
}

function updateSidebarUnpaidBadge() {
  const badge = document.getElementById("sidebarUnpaidBadge");
  if (!badge) return;
  const unpaidCount = participants.filter(p => !p.paid).length;
  badge.textContent = String(unpaidCount);
  badge.classList.toggle("hidden", unpaidCount === 0);
}

function toggleSidebar(forceState) {
  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebarBackdrop");
  const shouldOpen = typeof forceState === "boolean"
    ? forceState
    : !sidebar.classList.contains("open");
  sidebar.classList.toggle("open", shouldOpen);
  backdrop.classList.toggle("open", shouldOpen);
}

function showSection(section) {
  if (currentAuthRole === "admin" && section !== "admin") return;
  if (currentAuthRole === "school" && section === "admin") return;

  const sections = ["dashboard", "assign", "payment", "tabulation", "admin"];
  sections.forEach(name => {
    document.getElementById(`section-${name}`).classList.toggle("hidden", name !== section);
    const nav = document.getElementById(`nav-${name}`);
    if (nav) nav.classList.toggle("active", name === section);
  });

  toggleSidebar(false);

  if (section === "dashboard") renderDashboard();
  if (section === "assign") {
    renderStudentDirectory();
    renderRegisteredTable();
  }
  if (section === "payment") {
    showingPaymentList = false;
    document.getElementById("paymentCreateView").classList.remove("hidden");
    document.getElementById("paymentHistoryView").classList.add("hidden");
    document.getElementById("togglePaymentListBtn").textContent = "📜 Payment List";
    document.getElementById("paymentModeHint").textContent =
      `Select unpaid participants below to calculate ₹${FEE_PER_STUDENT}/participant remittance`;
    renderPaymentTable();
    renderPaymentHistory();
  }
  if (section === "tabulation") renderTabulationTable();
  if (section === "admin") renderAdminRegistrations();
}

// Authentication
function selectLoginRole(role) {
  selectedLoginRole = role === "admin" ? "admin" : "school";
  document.getElementById("tabSchoolLogin").classList.toggle("active", selectedLoginRole === "school");
  document.getElementById("tabAdminLogin").classList.toggle("active", selectedLoginRole === "admin");
  document.getElementById("tabSchoolLogin").setAttribute("aria-selected", String(selectedLoginRole === "school"));
  document.getElementById("tabAdminLogin").setAttribute("aria-selected", String(selectedLoginRole === "admin"));

  const desc = document.getElementById("loginRoleDesc");
  const submitBtn = document.getElementById("loginSubmitBtn");
  if (selectedLoginRole === "admin") {
    desc.innerHTML = "Sign in as <strong>Admin</strong> to view all school registrations.";
    submitBtn.textContent = "Sign In to Admin View";
  } else {
    desc.innerHTML = "Sign in as a <strong>School / User</strong> to register participants and submit fee receipts.";
    submitBtn.textContent = "Sign In to School Portal";
  }

  document.getElementById("loginError").classList.add("hidden");
  document.getElementById("loginUsername").focus();
}

function handleLoginSubmit(e) {
  e.preventDefault();
  const username = document.getElementById("loginUsername").value.trim();
  const password = document.getElementById("loginPassword").value;
  const account = AUTH_ACCOUNTS[selectedLoginRole];
  const errorBox = document.getElementById("loginError");

  const validUsername = username.toLowerCase() === account.username.toLowerCase();
  const validPassword = password === account.password;

  if (!validUsername || !validPassword) {
    errorBox.textContent = selectedLoginRole === "admin"
      ? "Invalid Admin username or password."
      : "Invalid School / User username or password.";
    errorBox.classList.remove("hidden");
    return;
  }

  errorBox.classList.add("hidden");
  try {
    sessionStorage.setItem("lsts_auth_role", account.role);
  } catch {
    // Ignore sessionStorage restrictions
  }
  document.getElementById("loginForm").reset();
  applyAuthRole(account.role);
  showToast(`Welcome, ${account.username}!`);
}

function applyAuthRole(role) {
  const account = AUTH_ACCOUNTS[role];
  if (!account) return;
  currentAuthRole = role;

  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("portalShell").classList.remove("hidden");
  document.getElementById("activeRolePill").textContent = account.label;
  document.getElementById("bannerTitle").textContent = account.bannerTitle;

  const isAdmin = role === "admin";
  document.querySelectorAll(".school-only-nav").forEach(el => el.classList.toggle("hidden", isAdmin));
  document.querySelectorAll(".admin-only-nav").forEach(el => el.classList.toggle("hidden", !isAdmin));

  if (isAdmin) {
    showSection("admin");
  } else {
    showSection("dashboard");
  }
}

function handleLogout() {
  currentAuthRole = null;
  try {
    sessionStorage.removeItem("lsts_auth_role");
  } catch {
    // Ignore
  }
  document.getElementById("portalShell").classList.add("hidden");
  document.getElementById("loginScreen").classList.remove("hidden");
  document.getElementById("loginForm").reset();
  document.getElementById("loginError").classList.add("hidden");
  document.getElementById("loginPassword").type = "password";
  showToast("Logged out successfully.");
}

// Dashboard
function renderDashboard() {
  const total = participants.length;
  const paidCount = participants.filter(p => p.paid).length;
  const pendingCount = total - paidCount;
  const remittedTotal = paymentRecords.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  document.getElementById("statTotal").textContent = String(total);
  document.getElementById("statPaid").textContent = String(paidCount);
  document.getElementById("statPending").textContent = String(pendingCount);
  document.getElementById("statPendingAmount").textContent = `₹${pendingCount * FEE_PER_STUDENT} due`;
  document.getElementById("statRemitted").textContent = `₹${remittedTotal}`;
  document.getElementById("statReceiptsCount").textContent = `${paymentRecords.length} receipt(s) uploaded`;

  updateSidebarUnpaidBadge();

  // Key Talent Area Breakdown
  const talentContainer = document.getElementById("talentSummaryCards");
  talentContainer.innerHTML = "";
  TALENT_AREAS.forEach(area => {
    const count = participants.filter(p => p.talentArea === area.name).length;
    const paidInArea = participants.filter(p => p.talentArea === area.name && p.paid).length;

    const card = document.createElement("div");
    card.className = "talent-stat-card";

    const left = document.createElement("div");
    const title = document.createElement("div");
    title.className = "talent-stat-name";
    title.textContent = `${area.icon} ${area.name}`;
    const sub = document.createElement("div");
    sub.className = "talent-stat-sub";
    sub.textContent = `${paidInArea} paid • ${count - paidInArea} pending`;
    left.appendChild(title);
    left.appendChild(sub);

    const countEl = document.createElement("div");
    countEl.className = "talent-stat-count";
    countEl.textContent = String(count);

    card.appendChild(left);
    card.appendChild(countEl);
    talentContainer.appendChild(card);
  });

  // Category Summary
  const tbody = document.getElementById("dashboardSummaryBody");
  tbody.innerHTML = "";

  Object.entries(CATEGORY_CLASSES).forEach(([cat, classes]) => {
    const rows = participants.filter(p => p.exam === cat);
    const catPaid = rows.filter(p => p.paid).length;
    const catPending = rows.length - catPaid;

    const tr = document.createElement("tr");
    tr.appendChild(createCell(`LITTLE SCHOLAR ${cat}`));
    tr.appendChild(createCell(classes.join(", ")));
    tr.appendChild(createCell(String(rows.length)));
    tr.appendChild(createCell(String(catPaid), catPaid > 0 ? "status-paid" : ""));
    tr.appendChild(createCell(String(catPending), catPending > 0 ? "status-pending" : ""));
    tr.appendChild(createCell(`₹${catPending * FEE_PER_STUDENT}`));
    tbody.appendChild(tr);
  });
}

// Assign Students
function getFilteredDirectoryStudents() {
  const query = document.getElementById("studentSearchInput").value.trim().toLowerCase();
  return studentDirectory.filter(s =>
    s.name.toLowerCase().includes(query) || s.adm.toLowerCase().includes(query)
  );
}

function renderStudentDirectory() {
  const list = document.getElementById("studentList");
  const filtered = getFilteredDirectoryStudents();
  list.innerHTML = "";

  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "student-option";
    empty.style.color = "#64748b";
    empty.textContent = studentDirectory.length === 0
      ? "No students added yet. Enter Student Full Name and Admission / Reg No above and click 'Add to List'."
      : "No matching students found. Use Quick-Add above.";
    list.appendChild(empty);
  } else {
    filtered.forEach(s => {
      const isSelected = selectedStudentAdms.includes(s.adm);
      const div = document.createElement("div");
      div.className = "student-option" + (isSelected ? " selected" : "");

      const labelSpan = document.createElement("span");
      labelSpan.textContent = `${s.name} — ${s.adm}`;
      const statusSpan = document.createElement("span");
      statusSpan.textContent = isSelected ? "✓ Selected" : "+ Select";
      statusSpan.style.fontSize = "11px";
      statusSpan.style.fontWeight = "600";

      div.appendChild(labelSpan);
      div.appendChild(statusSpan);
      div.addEventListener("click", () => toggleStudentSelection(s.adm));
      list.appendChild(div);
    });
  }

  renderSelectedTags();
}

function toggleStudentSelection(adm) {
  if (selectedStudentAdms.includes(adm)) {
    selectedStudentAdms = selectedStudentAdms.filter(id => id !== adm);
  } else {
    selectedStudentAdms.push(adm);
  }
  renderStudentDirectory();
}

function selectAllFilteredStudents() {
  const visible = getFilteredDirectoryStudents();
  if (visible.length === 0) return;
  visible.forEach(s => {
    if (!selectedStudentAdms.includes(s.adm)) {
      selectedStudentAdms.push(s.adm);
    }
  });
  renderStudentDirectory();
}

function clearSelectedStudents() {
  selectedStudentAdms = [];
  renderStudentDirectory();
}

function renderSelectedTags() {
  const box = document.getElementById("selectedTags");
  const counter = document.getElementById("selectedCounter");
  counter.textContent = `${selectedStudentAdms.length} selected`;
  box.innerHTML = "";

  if (selectedStudentAdms.length === 0) {
    const hint = document.createElement("span");
    hint.className = "empty-hint";
    hint.textContent = "No students selected yet...";
    box.appendChild(hint);
    return;
  }

  selectedStudentAdms.forEach(adm => {
    const student = studentDirectory.find(s => s.adm === adm);
    if (!student) return;

    const tag = document.createElement("span");
    tag.className = "tag";
    tag.appendChild(document.createTextNode(`${student.name} (${student.adm}) `));

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.setAttribute("aria-label", `Remove ${student.name}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => toggleStudentSelection(adm));

    tag.appendChild(removeBtn);
    box.appendChild(tag);
  });
}

function addOpenSchoolStudent() {
  const nameInput = document.getElementById("newStudentName");
  const admInput = document.getElementById("newStudentAdm");
  const name = nameInput.value.trim().toUpperCase();
  const adm = admInput.value.trim().toUpperCase();

  if (!name || !adm) {
    showToast("Please enter both Student Name and Admission/Reg No.", true);
    return;
  }
  if (studentDirectory.some(s => s.adm === adm)) {
    showToast("Admission No already exists in directory.", true);
    return;
  }

  studentDirectory.unshift({ adm, name });
  saveJson("lsts_students", studentDirectory);
  selectedStudentAdms.push(adm);
  nameInput.value = "";
  admInput.value = "";
  renderStudentDirectory();
  showToast(`Added ${name} (${adm}) and selected for registration.`);
}

function resetAssignForm() {
  document.getElementById("schoolNameInput").value = "";
  document.getElementById("schoolPlaceInput").value = "";
  document.getElementById("examSelect").value = "";
  document.getElementById("talentAreaSelect").value = "";
  document.getElementById("studentSearchInput").value = "";
  selectedStudentAdms = [];
  renderStudentDirectory();
}

function saveParticipants() {
  const schoolName = document.getElementById("schoolNameInput").value.trim();
  const schoolPlace = document.getElementById("schoolPlaceInput").value.trim();
  const exam = document.getElementById("examSelect").value;
  const talentArea = document.getElementById("talentAreaSelect").value;

  if (!schoolName || !schoolPlace || !exam || !talentArea || selectedStudentAdms.length === 0) {
    showToast(
      "Please enter Name of the School, Place of School, Scholar Exam, Key Talent Area, and select at least one student.",
      true
    );
    return;
  }

  let addedCount = 0;
  let skippedCount = 0;

  selectedStudentAdms.forEach(adm => {
    const student = studentDirectory.find(s => s.adm === adm);
    if (!student) return;
    const exists = participants.some(p => p.adm === adm && p.exam === exam);
    if (!exists) {
      participants.push({
        adm: student.adm,
        name: student.name,
        schoolName,
        schoolPlace,
        exam,
        talentArea,
        paid: false,
        utr: ""
      });
      addedCount++;
    } else {
      skippedCount++;
    }
  });

  saveJson("lsts_participants", participants);
  selectedStudentAdms = [];
  renderStudentDirectory();
  renderRegisteredTable();
  renderDashboard();

  if (addedCount > 0) {
    const extra = skippedCount > 0 ? ` (${skippedCount} already registered skipped)` : "";
    showToast(`${addedCount} participant(s) added!${extra} Go to Little Scholar Payment to remit ₹${addedCount * FEE_PER_STUDENT}.`);
  } else {
    showToast("Selected student(s) are already registered for this exam.", true);
  }
}

function removeParticipant(adm, exam) {
  const target = participants.find(p => p.adm === adm && p.exam === exam);
  if (!target) return;
  if (target.paid) {
    showToast("Paid participants cannot be removed.", true);
    return;
  }
  participants = participants.filter(p => !(p.adm === adm && p.exam === exam));
  delete marksMap[`${adm}|${exam}`];
  saveJson("lsts_participants", participants);
  saveJson("lsts_marks", marksMap);
  renderRegisteredTable();
  renderDashboard();
  showToast(`Removed ${target.name} from ${exam}.`);
}

function renderRegisteredTable() {
  const tbody = document.getElementById("registeredTableBody");
  const query = document.getElementById("registeredSearch").value.trim().toLowerCase();
  const examFilter = document.getElementById("registeredExamFilter").value;
  const talentFilter = document.getElementById("registeredTalentFilter").value;

  const filtered = participants.filter(p => {
    const talent = getParticipantTalentArea(p);
    const school = p.schoolName || "";
    const place = p.schoolPlace || p.zone || "";
    const matchesExam = examFilter === "ALL" || p.exam === examFilter;
    const matchesTalent = talentFilter === "ALL" || talent === talentFilter;
    const matchesQuery = !query ||
      p.name.toLowerCase().includes(query) ||
      p.adm.toLowerCase().includes(query) ||
      school.toLowerCase().includes(query) ||
      place.toLowerCase().includes(query) ||
      talent.toLowerCase().includes(query);
    return matchesExam && matchesTalent && matchesQuery;
  });

  tbody.innerHTML = "";
  if (filtered.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 8;
    td.style.textAlign = "center";
    td.style.color = "#64748b";
    td.textContent = participants.length === 0
      ? "No participants registered yet."
      : "No participants match the current filter.";
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  filtered.forEach(p => {
    const talent = getParticipantTalentArea(p);
    const tr = document.createElement("tr");
    tr.appendChild(createCell(p.adm));
    tr.appendChild(createCell(p.name));
    tr.appendChild(createCell(p.schoolName || "-"));
    tr.appendChild(createCell(p.schoolPlace || p.zone || "-"));
    tr.appendChild(createCell(`LITTLE SCHOLAR ${p.exam}`));
    tr.appendChild(createPillCell(talent, getTalentBadgeClass(talent)));
    tr.appendChild(createPillCell(
      p.paid ? `Paid (${p.utr})` : "Pending",
      p.paid ? "status-pill status-paid" : "status-pill status-pending"
    ));

    const actionTd = document.createElement("td");
    if (!p.paid) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-danger-sm";
      delBtn.textContent = "Remove";
      delBtn.addEventListener("click", () => removeParticipant(p.adm, p.exam));
      actionTd.appendChild(delBtn);
    } else {
      actionTd.textContent = "Locked";
      actionTd.style.color = "#64748b";
      actionTd.style.fontSize = "12px";
    }
    tr.appendChild(actionTd);
    tbody.appendChild(tr);
  });
}

function exportParticipantsCsv() {
  if (participants.length === 0) {
    showToast("No participants to export.", true);
    return;
  }
  const headers = [
    "Adm No",
    "Student Name",
    "Name of School",
    "Place of School",
    "Exam",
    "Key Talent Area",
    "Status",
    "UTR"
  ];
  const escapeCsv = val => `"${String(val ?? "").replace(/"/g, '""')}"`;
  const lines = [
    headers.map(escapeCsv).join(","),
    ...participants.map(p => [
      p.adm,
      p.name,
      p.schoolName || "",
      p.schoolPlace || p.zone || "",
      `LITTLE SCHOLAR ${p.exam}`,
      getParticipantTalentArea(p),
      p.paid ? "Paid" : "Pending",
      p.utr || ""
    ].map(escapeCsv).join(","))
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "open-school-lsts-participants.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast("Exported registered participants CSV.");
}

// Payment Section
function renderPaymentTable() {
  const filter = document.getElementById("paymentExamFilter").value;
  const filtered = participants.filter(p => filter === "ALL" || p.exam === filter);
  const tbody = document.getElementById("paymentTableBody");
  const selectAll = document.getElementById("selectAllPay");
  selectAll.checked = false;
  tbody.innerHTML = "";

  if (filtered.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 7;
    td.style.textAlign = "center";
    td.style.color = "#64748b";
    td.textContent = "No participants found for this exam.";
    tr.appendChild(td);
    tbody.appendChild(tr);
    updateTotalAmount();
    return;
  }

  filtered.forEach(p => {
    const talent = getParticipantTalentArea(p);
    const schoolLabel = p.schoolName
      ? `${p.schoolName}${p.schoolPlace ? ` (${p.schoolPlace})` : ""}`
      : (p.zone || "-");
    const tr = document.createElement("tr");
    const checkTd = document.createElement("td");
    checkTd.className = "col-check";

    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.className = "pay-check";
    cb.value = `${p.adm}|${p.exam}`;
    cb.disabled = Boolean(p.paid);
    cb.addEventListener("change", updateTotalAmount);
    checkTd.appendChild(cb);

    tr.appendChild(checkTd);
    tr.appendChild(createCell(p.adm));
    tr.appendChild(createCell(p.name));
    tr.appendChild(createCell(schoolLabel));
    tr.appendChild(createCell(`LITTLE SCHOLAR ${p.exam}`));
    tr.appendChild(createPillCell(talent, getTalentBadgeClass(talent)));
    tr.appendChild(createPillCell(
      p.paid ? "Paid" : "Unpaid",
      p.paid ? "status-pill status-paid" : "status-pill status-pending"
    ));
    tbody.appendChild(tr);
  });

  updateTotalAmount();
}

function toggleAllPay(master) {
  document.querySelectorAll(".pay-check:not(:disabled)").forEach(cb => {
    cb.checked = master.checked;
  });
  updateTotalAmount();
}

function selectAllUnpaidRows() {
  const unpaid = document.querySelectorAll(".pay-check:not(:disabled)");
  if (unpaid.length === 0) {
    showToast("No unpaid participants in the current view.", true);
    return;
  }
  const allChecked = Array.from(unpaid).every(cb => cb.checked);
  unpaid.forEach(cb => {
    cb.checked = !allChecked;
  });
  document.getElementById("selectAllPay").checked = !allChecked;
  updateTotalAmount();
}

function updateTotalAmount() {
  const count = document.querySelectorAll(".pay-check:checked").length;
  const total = count * FEE_PER_STUDENT;
  const unitLabel = count === 1 ? "student" : "students";
  document.getElementById("totalAmountBanner").textContent =
    `Total Amount : ₹${total} /- (${count} ${unitLabel} selected)`;
  document.getElementById("payAmount").value = total;
}

function handleReceiptFileChange(event) {
  const file = event.target.files[0];
  const previewBox = document.getElementById("receiptPreviewBox");
  currentReceiptDataUrl = null;
  currentReceiptName = "";
  previewBox.innerHTML = "";

  if (!file) {
    previewBox.classList.add("hidden");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    showToast("Receipt file must be under 5MB.", true);
    event.target.value = "";
    previewBox.classList.add("hidden");
    return;
  }

  currentReceiptName = file.name;
  previewBox.classList.remove("hidden");
  const info = document.createElement("div");
  info.textContent = `Selected: ${file.name} (${Math.round(file.size / 1024)} KB)`;
  previewBox.appendChild(info);

  if (file.type.startsWith("image/")) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = document.createElement("img");
      img.src = reader.result;
      img.alt = "Receipt preview";
      previewBox.appendChild(img);
      if (file.size <= 500 * 1024) {
        currentReceiptDataUrl = reader.result;
      }
    };
    reader.readAsDataURL(file);
  }
}

function submitPayment(e) {
  e.preventDefault();
  const checked = Array.from(document.querySelectorAll(".pay-check:checked")).map(cb => cb.value);
  if (checked.length === 0) {
    showToast("Please select at least one unpaid student.", true);
    return;
  }

  const file = document.getElementById("receiptFile").files[0];
  if (!file) {
    showToast("Please upload a payment receipt.", true);
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    showToast("Receipt file must be under 5MB.", true);
    return;
  }

  const paidBy = document.getElementById("paidBy").value.trim();
  const utr = document.getElementById("utrNo").value.trim();
  const payDate = document.getElementById("payDate").value;
  const amount = checked.length * FEE_PER_STUDENT;

  const paidStudents = [];
  participants.forEach(p => {
    if (checked.includes(`${p.adm}|${p.exam}`)) {
      p.paid = true;
      p.utr = utr;
      paidStudents.push(`${p.name} (${p.adm} • ${p.exam} • ${getParticipantTalentArea(p)})`);
    }
  });

  paymentRecords.unshift({
    id: `PAY-${Date.now()}`,
    date: payDate,
    utr,
    paidBy,
    amount,
    students: paidStudents,
    receiptName: currentReceiptName || file.name,
    receiptDataUrl: currentReceiptDataUrl,
    status: "Pending Admin Verification"
  });

  saveJson("lsts_participants", participants);
  saveJson("lsts_payments", paymentRecords);

  document.getElementById("receiptForm").reset();
  document.getElementById("payDate").valueAsDate = new Date();
  document.getElementById("receiptPreviewBox").classList.add("hidden");
  document.getElementById("receiptPreviewBox").innerHTML = "";
  currentReceiptDataUrl = null;
  currentReceiptName = "";

  renderPaymentTable();
  renderPaymentHistory();
  renderRegisteredTable();
  renderDashboard();

  showToast(`Payment receipt (${utr}) submitted for ₹${amount}!`);
}

function togglePaymentView() {
  showingPaymentList = !showingPaymentList;
  document.getElementById("paymentCreateView").classList.toggle("hidden", showingPaymentList);
  document.getElementById("paymentHistoryView").classList.toggle("hidden", !showingPaymentList);
  document.getElementById("togglePaymentListBtn").textContent = showingPaymentList
    ? "← Back to Make Payment"
    : "📜 Payment List";
  document.getElementById("paymentModeHint").textContent = showingPaymentList
    ? "Showing submitted payment receipts & UTR records"
    : `Select unpaid participants below to calculate ₹${FEE_PER_STUDENT}/participant remittance`;
  if (showingPaymentList) renderPaymentHistory();
}

function renderPaymentHistory() {
  const tbody = document.getElementById("paymentHistoryBody");
  tbody.innerHTML = "";

  if (paymentRecords.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 7;
    td.style.textAlign = "center";
    td.style.color = "#64748b";
    td.textContent = "No payment receipts submitted yet.";
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  paymentRecords.forEach(rec => {
    const tr = document.createElement("tr");
    tr.appendChild(createCell(rec.date));
    tr.appendChild(createCell(rec.utr));
    tr.appendChild(createCell(rec.paidBy));
    tr.appendChild(createCell(`${rec.students.length} student(s)`));
    tr.appendChild(createCell(`₹${rec.amount}`));

    const receiptTd = document.createElement("td");
    const viewBtn = document.createElement("button");
    viewBtn.type = "button";
    viewBtn.className = "btn-link-sm";
    viewBtn.textContent = "View Details";
    viewBtn.addEventListener("click", () => openReceiptModal(rec));
    receiptTd.appendChild(viewBtn);
    tr.appendChild(receiptTd);

    tr.appendChild(createPillCell(rec.status, "status-pill status-pending"));
    tbody.appendChild(tr);
  });
}

function openReceiptModal(record) {
  const modal = document.getElementById("receiptModal");
  const body = document.getElementById("modalBody");
  body.innerHTML = "";

  const fields = [
    ["UTR / Transaction ID", record.utr],
    ["Payment Date", record.date],
    ["Paid By", record.paidBy],
    ["Amount", `₹${record.amount} /-`],
    ["Status", record.status],
    ["Receipt File", record.receiptName]
  ];

  fields.forEach(([label, val]) => {
    const p = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = `${label}: `;
    p.appendChild(strong);
    p.appendChild(document.createTextNode(val));
    body.appendChild(p);
  });

  const listTitle = document.createElement("p");
  listTitle.style.marginTop = "10px";
  const listStrong = document.createElement("strong");
  listStrong.textContent = "Covered Participants:";
  listTitle.appendChild(listStrong);
  body.appendChild(listTitle);

  const ul = document.createElement("ul");
  ul.style.paddingLeft = "18px";
  ul.style.marginTop = "4px";
  record.students.forEach(s => {
    const li = document.createElement("li");
    li.textContent = s;
    ul.appendChild(li);
  });
  body.appendChild(ul);

  if (record.receiptDataUrl) {
    const img = document.createElement("img");
    img.src = record.receiptDataUrl;
    img.alt = "Uploaded payment receipt";
    body.appendChild(img);
  }

  modal.classList.remove("hidden");
}

function closeReceiptModal() {
  document.getElementById("receiptModal").classList.add("hidden");
}

// Mark Tabulation Sheet (School User)
function getParticipantKey(p) {
  return `${p.adm}|${p.exam}`;
}

function getMarkEntry(key) {
  const existing = marksMap[key];
  return existing
    ? {
        written: existing.written ?? "",
        talent: existing.talent ?? "",
        viva: existing.viva ?? "",
        absent: Boolean(existing.absent)
      }
    : { written: "", talent: "", viva: "", absent: false };
}

function clampMark(raw, max) {
  if (raw === "" || raw === null || raw === undefined) return "";
  const num = Number(raw);
  if (Number.isNaN(num)) return "";
  return Math.max(0, Math.min(max, Math.round(num * 10) / 10));
}

function computeMarkMetrics(entry) {
  if (entry.absent) {
    return {
      evaluated: true,
      absent: true,
      total: null,
      pct: "AB",
      grade: "AB",
      gradeClass: "grade-pill grade-ab"
    };
  }

  const hasAny = entry.written !== "" || entry.talent !== "" || entry.viva !== "";
  if (!hasAny) {
    return {
      evaluated: false,
      absent: false,
      total: null,
      pct: "-",
      grade: "-",
      gradeClass: "grade-pill grade-ab"
    };
  }

  const total = Math.round(
    (Number(entry.written || 0) + Number(entry.talent || 0) + Number(entry.viva || 0)) * 10
  ) / 10;

  let grade = "F";
  let gradeClass = "grade-pill grade-fail";
  if (total >= 90) {
    grade = "A+";
    gradeClass = "grade-pill grade-top";
  } else if (total >= 80) {
    grade = "A";
    gradeClass = "grade-pill grade-top";
  } else if (total >= 70) {
    grade = "B+";
    gradeClass = "grade-pill";
  } else if (total >= 60) {
    grade = "B";
    gradeClass = "grade-pill";
  } else if (total >= 50) {
    grade = "C";
    gradeClass = "grade-pill";
  } else if (total >= 40) {
    grade = "D";
    gradeClass = "grade-pill";
  }

  return {
    evaluated: true,
    absent: false,
    total,
    pct: `${total}%`,
    grade,
    gradeClass
  };
}

function getFilteredTabulationParticipants() {
  const query = document.getElementById("tabSearchInput").value.trim().toLowerCase();
  const examFilter = document.getElementById("tabExamFilter").value;
  const talentFilter = document.getElementById("tabTalentFilter").value;

  return participants.filter(p => {
    const talent = getParticipantTalentArea(p);
    const school = p.schoolName || "";
    const matchesExam = examFilter === "ALL" || p.exam === examFilter;
    const matchesTalent = talentFilter === "ALL" || talent === talentFilter;
    const matchesQuery = !query ||
      p.name.toLowerCase().includes(query) ||
      p.adm.toLowerCase().includes(query) ||
      school.toLowerCase().includes(query);
    return matchesExam && matchesTalent && matchesQuery;
  });
}

function computeRankMap(list) {
  const scored = list
    .map(p => {
      const key = getParticipantKey(p);
      const metrics = computeMarkMetrics(getMarkEntry(key));
      return { key, metrics };
    })
    .filter(item => item.metrics.evaluated && !item.metrics.absent && item.metrics.total !== null)
    .sort((a, b) => b.metrics.total - a.metrics.total);

  const rankMap = {};
  let currentRank = 0;
  let lastScore = null;
  scored.forEach((item, idx) => {
    if (lastScore === null || item.metrics.total < lastScore) {
      currentRank = idx + 1;
      lastScore = item.metrics.total;
    }
    rankMap[item.key] = currentRank;
  });
  return rankMap;
}

function updateTabulationSummaryAndRanks(filtered) {
  const rankMap = computeRankMap(filtered);
  let evaluatedCount = 0;
  let scoredTotals = [];

  filtered.forEach(p => {
    const key = getParticipantKey(p);
    const metrics = computeMarkMetrics(getMarkEntry(key));
    if (metrics.evaluated && !metrics.absent && metrics.total !== null) {
      evaluatedCount++;
      scoredTotals.push(metrics.total);
    }
  });

  const highest = scoredTotals.length ? Math.max(...scoredTotals) : 0;
  const avg = scoredTotals.length
    ? (scoredTotals.reduce((a, b) => a + b, 0) / scoredTotals.length).toFixed(1)
    : "0.0";

  document.getElementById("tabStatCandidates").textContent = String(filtered.length);
  document.getElementById("tabStatEvaluated").textContent = String(evaluatedCount);
  document.getElementById("tabStatHighest").textContent = `${highest} / 100`;
  document.getElementById("tabStatAverage").textContent = avg;

  document.querySelectorAll("#tabulationTableBody tr[data-key]").forEach(row => {
    const key = row.dataset.key;
    const rankCell = row.querySelector("[data-col='rank']");
    if (!rankCell) return;
    const rank = rankMap[key];
    rankCell.innerHTML = "";
    const badge = document.createElement("span");
    badge.className = "rank-badge" + (rank && rank <= 3 ? ` rank-${rank}` : "");
    badge.textContent = rank ? `#${rank}` : "-";
    rankCell.appendChild(badge);
  });
}

function createMarkInput(value, max, disabled, onChange) {
  const input = document.createElement("input");
  input.type = "number";
  input.min = "0";
  input.max = String(max);
  input.step = "0.5";
  input.className = "mark-input";
  input.placeholder = "0";
  input.value = value === "" ? "" : String(value);
  input.disabled = disabled;
  input.addEventListener("input", onChange);
  input.addEventListener("blur", () => {
    if (input.value !== "") {
      const clamped = clampMark(input.value, max);
      input.value = clamped === "" ? "" : String(clamped);
    }
  });
  return input;
}

function renderTabulationTable() {
  const tbody = document.getElementById("tabulationTableBody");
  let filtered = getFilteredTabulationParticipants();
  tbody.innerHTML = "";

  if (participants.length === 0) {
    updateTabulationSummaryAndRanks([]);
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 13;
    const wrap = document.createElement("div");
    wrap.className = "tab-empty-wrap";
    wrap.appendChild(document.createTextNode("No participants registered yet. "));
    const goBtn = document.createElement("button");
    goBtn.type = "button";
    goBtn.className = "btn btn-teal";
    goBtn.style.marginLeft = "8px";
    goBtn.textContent = "➕ Add Participants First";
    goBtn.addEventListener("click", () => showSection("assign"));
    wrap.appendChild(goBtn);
    td.appendChild(wrap);
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  if (filtered.length === 0) {
    updateTabulationSummaryAndRanks([]);
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 13;
    td.style.textAlign = "center";
    td.style.color = "#64748b";
    td.textContent = "No participants match the selected filter.";
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  if (tabSortByRank) {
    const rankMap = computeRankMap(filtered);
    filtered = [...filtered].sort((a, b) => {
      const ra = rankMap[getParticipantKey(a)] ?? Number.MAX_SAFE_INTEGER;
      const rb = rankMap[getParticipantKey(b)] ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });
  }

  filtered.forEach(p => {
    const key = getParticipantKey(p);
    const entry = getMarkEntry(key);
    const metrics = computeMarkMetrics(entry);
    const talent = getParticipantTalentArea(p);

    const tr = document.createElement("tr");
    tr.dataset.key = key;

    const rankTd = document.createElement("td");
    rankTd.dataset.col = "rank";
    tr.appendChild(rankTd);

    tr.appendChild(createCell(p.adm));
    tr.appendChild(createCell(p.name));
    tr.appendChild(createCell(p.schoolName || "-"));
    tr.appendChild(createCell(`LITTLE SCHOLAR ${p.exam}`));
    tr.appendChild(createPillCell(talent, getTalentBadgeClass(talent)));

    const totalTd = createCell(metrics.absent ? "AB" : (metrics.total === null ? "-" : String(metrics.total)));
    totalTd.style.fontWeight = "700";
    const pctTd = createCell(metrics.pct);
    const gradeTd = document.createElement("td");
    const gradeSpan = document.createElement("span");
    gradeSpan.className = metrics.gradeClass;
    gradeSpan.textContent = metrics.grade;
    gradeTd.appendChild(gradeSpan);

    const refreshRow = () => {
      const current = getMarkEntry(key);
      const m = computeMarkMetrics(current);
      totalTd.textContent = m.absent ? "AB" : (m.total === null ? "-" : String(m.total));
      pctTd.textContent = m.pct;
      gradeSpan.className = m.gradeClass;
      gradeSpan.textContent = m.grade;
      saveJson("lsts_marks", marksMap);
      updateTabulationSummaryAndRanks(getFilteredTabulationParticipants());
    };

    const writtenTd = document.createElement("td");
    const writtenInput = createMarkInput(entry.written, 50, entry.absent, e => {
      const current = getMarkEntry(key);
      current.written = clampMark(e.target.value, 50);
      marksMap[key] = current;
      refreshRow();
    });
    writtenTd.appendChild(writtenInput);

    const talentTd = document.createElement("td");
    const talentInput = createMarkInput(entry.talent, 30, entry.absent, e => {
      const current = getMarkEntry(key);
      current.talent = clampMark(e.target.value, 30);
      marksMap[key] = current;
      refreshRow();
    });
    talentTd.appendChild(talentInput);

    const vivaTd = document.createElement("td");
    const vivaInput = createMarkInput(entry.viva, 20, entry.absent, e => {
      const current = getMarkEntry(key);
      current.viva = clampMark(e.target.value, 20);
      marksMap[key] = current;
      refreshRow();
    });
    vivaTd.appendChild(vivaInput);

    const absentTd = document.createElement("td");
    absentTd.className = "col-check no-print";
    const absentCb = document.createElement("input");
    absentCb.type = "checkbox";
    absentCb.checked = entry.absent;
    absentCb.setAttribute("aria-label", `Mark ${p.name} absent`);
    absentCb.addEventListener("change", () => {
      const current = getMarkEntry(key);
      current.absent = absentCb.checked;
      marksMap[key] = current;
      writtenInput.disabled = current.absent;
      talentInput.disabled = current.absent;
      vivaInput.disabled = current.absent;
      refreshRow();
    });
    absentTd.appendChild(absentCb);

    tr.appendChild(writtenTd);
    tr.appendChild(talentTd);
    tr.appendChild(vivaTd);
    tr.appendChild(totalTd);
    tr.appendChild(pctTd);
    tr.appendChild(gradeTd);
    tr.appendChild(absentTd);
    tbody.appendChild(tr);
  });

  updateTabulationSummaryAndRanks(filtered);
}

function toggleTabulationRankSort() {
  tabSortByRank = !tabSortByRank;
  document.getElementById("tabSortRankBtn").textContent = tabSortByRank
    ? "📋 Default Order"
    : "🏆 Sort by Rank";
  renderTabulationTable();
}

function saveTabulationMarks() {
  saveJson("lsts_marks", marksMap);
  showToast("Mark tabulation sheet saved!");
}

function exportTabulationCsv() {
  const filtered = getFilteredTabulationParticipants();
  if (filtered.length === 0) {
    showToast("No tabulation rows to export.", true);
    return;
  }

  const rankMap = computeRankMap(filtered);
  const rows = tabSortByRank
    ? [...filtered].sort((a, b) => (rankMap[getParticipantKey(a)] ?? 999999) - (rankMap[getParticipantKey(b)] ?? 999999))
    : filtered;

  const headers = [
    "Rank",
    "Adm No",
    "Student Name",
    "Name of School",
    "Place of School",
    "Exam",
    "Key Talent Area",
    "Written (50)",
    "Talent Assessment (30)",
    "Viva (20)",
    "Total (100)",
    "Percentage",
    "Grade",
    "Attendance"
  ];
  const escapeCsv = val => `"${String(val ?? "").replace(/"/g, '""')}"`;

  const lines = [
    headers.map(escapeCsv).join(","),
    ...rows.map(p => {
      const key = getParticipantKey(p);
      const entry = getMarkEntry(key);
      const m = computeMarkMetrics(entry);
      const rank = rankMap[key] ? `#${rankMap[key]}` : "-";
      return [
        rank,
        p.adm,
        p.name,
        p.schoolName || "",
        p.schoolPlace || p.zone || "",
        `LITTLE SCHOLAR ${p.exam}`,
        getParticipantTalentArea(p),
        entry.absent ? "AB" : entry.written,
        entry.absent ? "AB" : entry.talent,
        entry.absent ? "AB" : entry.viva,
        entry.absent ? "AB" : (m.total === null ? "" : m.total),
        m.pct,
        m.grade,
        entry.absent ? "Absent" : "Present"
      ].map(escapeCsv).join(",");
    })
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "open-school-lsts-mark-tabulation.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast("Exported Mark Tabulation CSV.");
}

// Admin View - All School Registrations
function renderAdminRegistrations() {
  const uniqueSchools = Array.from(
    new Set(participants.map(p => p.schoolName).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const paidCount = participants.filter(p => p.paid).length;
  const pendingCount = participants.length - paidCount;

  document.getElementById("adminStatSchools").textContent = String(uniqueSchools.length);
  document.getElementById("adminStatTotal").textContent = String(participants.length);
  document.getElementById("adminStatPaid").textContent = String(paidCount);
  document.getElementById("adminStatPaidAmount").textContent = `₹${paidCount * FEE_PER_STUDENT} collected`;
  document.getElementById("adminStatPending").textContent = String(pendingCount);
  document.getElementById("adminStatPendingAmount").textContent = `₹${pendingCount * FEE_PER_STUDENT} pending`;

  const schoolFilterEl = document.getElementById("adminSchoolFilter");
  const prevSchoolVal = schoolFilterEl.value;
  schoolFilterEl.innerHTML = '<option value="ALL">All Schools</option>';
  uniqueSchools.forEach(school => {
    const opt = document.createElement("option");
    opt.value = school;
    opt.textContent = school;
    schoolFilterEl.appendChild(opt);
  });
  schoolFilterEl.value = uniqueSchools.includes(prevSchoolVal) ? prevSchoolVal : "ALL";

  const query = document.getElementById("adminSearchInput").value.trim().toLowerCase();
  const selectedSchool = schoolFilterEl.value;
  const selectedExam = document.getElementById("adminExamFilter").value;
  const selectedStatus = document.getElementById("adminStatusFilter").value;

  const filtered = participants.filter(p => {
    const school = p.schoolName || "";
    const place = p.schoolPlace || p.zone || "";
    const talent = getParticipantTalentArea(p);
    const matchesSchool = selectedSchool === "ALL" || school === selectedSchool;
    const matchesExam = selectedExam === "ALL" || p.exam === selectedExam;
    const matchesStatus = selectedStatus === "ALL" ||
      (selectedStatus === "PAID" && p.paid) ||
      (selectedStatus === "PENDING" && !p.paid);
    const matchesQuery = !query ||
      school.toLowerCase().includes(query) ||
      place.toLowerCase().includes(query) ||
      p.name.toLowerCase().includes(query) ||
      p.adm.toLowerCase().includes(query) ||
      (p.utr || "").toLowerCase().includes(query) ||
      talent.toLowerCase().includes(query);
    return matchesSchool && matchesExam && matchesStatus && matchesQuery;
  });

  const tbody = document.getElementById("adminRegistrationsBody");
  tbody.innerHTML = "";

  if (filtered.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 9;
    td.style.textAlign = "center";
    td.style.color = "#64748b";
    td.textContent = participants.length === 0
      ? "No school registrations available yet."
      : "No registrations match the selected filters.";
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  filtered.forEach((p, idx) => {
    const talent = getParticipantTalentArea(p);
    const tr = document.createElement("tr");
    tr.appendChild(createCell(String(idx + 1)));
    tr.appendChild(createCell(p.adm));
    tr.appendChild(createCell(p.name));
    tr.appendChild(createCell(p.schoolName || "-"));
    tr.appendChild(createCell(p.schoolPlace || p.zone || "-"));
    tr.appendChild(createCell(`LITTLE SCHOLAR ${p.exam}`));
    tr.appendChild(createPillCell(talent, getTalentBadgeClass(talent)));
    tr.appendChild(createPillCell(
      p.paid ? `Paid (${p.utr})` : "Pending",
      p.paid ? "status-pill status-paid" : "status-pill status-pending"
    ));

    const receiptTd = document.createElement("td");
    const matchingRec = p.paid && p.utr
      ? paymentRecords.find(r => r.utr === p.utr)
      : null;
    if (matchingRec) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-link-sm";
      btn.textContent = "View";
      btn.addEventListener("click", () => openReceiptModal(matchingRec));
      receiptTd.appendChild(btn);
    } else {
      receiptTd.textContent = "-";
      receiptTd.style.color = "#94a3b8";
    }
    tr.appendChild(receiptTd);
    tbody.appendChild(tr);
  });
}

// Event Wiring
document.addEventListener("DOMContentLoaded", () => {
  updateCurrentDateDisplay();
  document.getElementById("payDate").valueAsDate = new Date();

  document.querySelectorAll("[data-login-role]").forEach(tab => {
    tab.addEventListener("click", () => selectLoginRole(tab.dataset.loginRole));
  });

  document.getElementById("togglePasswordBtn").addEventListener("click", () => {
    const input = document.getElementById("loginPassword");
    input.type = input.type === "password" ? "text" : "password";
  });

  document.getElementById("loginForm").addEventListener("submit", handleLoginSubmit);
  document.getElementById("logoutBtn").addEventListener("click", handleLogout);

  document.getElementById("menuToggleBtn").addEventListener("click", () => toggleSidebar());
  document.getElementById("sidebarBackdrop").addEventListener("click", () => toggleSidebar(false));

  document.querySelectorAll("[data-section]").forEach(el => {
    el.addEventListener("click", () => showSection(el.dataset.section));
  });

  document.querySelectorAll("[data-nav]").forEach(el => {
    el.addEventListener("click", () => showSection(el.dataset.nav));
  });

  document.getElementById("nav-little-scholar").addEventListener("click", () => {
    const submenu = document.getElementById("littleScholarSubmenu");
    const isHidden = submenu.classList.toggle("hidden");
    document.getElementById("nav-little-scholar").setAttribute("aria-expanded", String(!isHidden));
  });

  document.getElementById("studentSearchInput").addEventListener("input", renderStudentDirectory);
  document.getElementById("selectAllFilteredBtn").addEventListener("click", selectAllFilteredStudents);
  document.getElementById("clearSelectedBtn").addEventListener("click", clearSelectedStudents);
  document.getElementById("addStudentBtn").addEventListener("click", addOpenSchoolStudent);

  ["newStudentName", "newStudentAdm"].forEach(id => {
    document.getElementById(id).addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        addOpenSchoolStudent();
      }
    });
  });

  document.getElementById("saveParticipantsBtn").addEventListener("click", saveParticipants);
  document.getElementById("resetAssignFormBtn").addEventListener("click", resetAssignForm);

  document.getElementById("registeredSearch").addEventListener("input", renderRegisteredTable);
  document.getElementById("registeredExamFilter").addEventListener("change", renderRegisteredTable);
  document.getElementById("registeredTalentFilter").addEventListener("change", renderRegisteredTable);
  document.getElementById("exportCsvBtn").addEventListener("click", exportParticipantsCsv);

  document.getElementById("togglePaymentListBtn").addEventListener("click", togglePaymentView);
  document.getElementById("paymentExamFilter").addEventListener("change", renderPaymentTable);
  document.getElementById("searchPaymentBtn").addEventListener("click", renderPaymentTable);
  document.getElementById("selectAllUnpaidBtn").addEventListener("click", selectAllUnpaidRows);
  document.getElementById("selectAllPay").addEventListener("change", e => toggleAllPay(e.target));
  document.getElementById("receiptFile").addEventListener("change", handleReceiptFileChange);
  document.getElementById("receiptForm").addEventListener("submit", submitPayment);

  document.getElementById("tabSearchInput").addEventListener("input", renderTabulationTable);
  document.getElementById("tabExamFilter").addEventListener("change", renderTabulationTable);
  document.getElementById("tabTalentFilter").addEventListener("change", renderTabulationTable);
  document.getElementById("tabSortRankBtn").addEventListener("click", toggleTabulationRankSort);
  document.getElementById("saveTabulationBtn").addEventListener("click", saveTabulationMarks);
  document.getElementById("printTabulationBtn").addEventListener("click", () => window.print());
  document.getElementById("exportTabulationCsvBtn").addEventListener("click", exportTabulationCsv);

  document.getElementById("adminSearchInput").addEventListener("input", renderAdminRegistrations);
  document.getElementById("adminSchoolFilter").addEventListener("change", renderAdminRegistrations);
  document.getElementById("adminExamFilter").addEventListener("change", renderAdminRegistrations);
  document.getElementById("adminStatusFilter").addEventListener("change", renderAdminRegistrations);
  document.getElementById("adminExportCsvBtn").addEventListener("click", exportParticipantsCsv);

  document.querySelectorAll("[data-copy]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const value = btn.dataset.copy;
      try {
        await navigator.clipboard.writeText(value);
        showToast(`Copied ${value} to clipboard.`);
      } catch {
        showToast(`Value: ${value}`);
      }
    });
  });

  document.getElementById("closeModalBtn").addEventListener("click", closeReceiptModal);
  document.getElementById("receiptModal").addEventListener("click", e => {
    if (e.target.id === "receiptModal") closeReceiptModal();
  });

  let savedRole = null;
  try {
    savedRole = sessionStorage.getItem("lsts_auth_role");
  } catch {
    savedRole = null;
  }

  if (savedRole && AUTH_ACCOUNTS[savedRole]) {
    applyAuthRole(savedRole);
  } else {
    selectLoginRole("school");
  }
});
