
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";

import {
  getAuth,
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  getDocs,
  doc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// ============================================
// FIREBASE PROJECT 1: INSTITUTIONS
// ============================================

const institutionConfig = {
  apiKey: "AIzaSyCHdHqa5ovfS42qR7RXHbwAZ2j739QHbzg",
  authDomain: "gsc-2026-5a7de.firebaseapp.com",
  projectId: "gsc-2026-5a7de",
  storageBucket: "gsc-2026-5a7de.firebasestorage.app",
  messagingSenderId: "512967076358",
  appId: "1:512967076358:web:f877aa56161630e0e87187",
  measurementId: "G-47L3VR8NF3"
};

// ============================================
// FIREBASE PROJECT 2: STUDENTS
// ============================================

const studentConfig = {
  apiKey: "AIzaSyDm_Dgg8Ml4siNycDxcWxR3Z4sf4UuWU2A",
  authDomain: "gsc-2026-52ff6.firebaseapp.com",
  projectId: "gsc-2026-52ff6",
  storageBucket: "gsc-2026-52ff6.firebasestorage.app",
  messagingSenderId: "303161761980",
  appId: "1:303161761980:web:2261fdd7850151dbbb30b9",
  measurementId: "G-H8P0KTCMM9"
};

const ADMIN_EMAIL = "tafheemfarooq1310@gmail.com";

// Initialize two separate Firebase apps
const institutionApp = initializeApp(institutionConfig);
const studentApp = initializeApp(studentConfig, "studentProject");

const institutionAuth = getAuth(institutionApp);
const studentAuth = getAuth(studentApp);

const institutionDB = getFirestore(institutionApp);
const studentDB = getFirestore(studentApp);

// ============================================
// HTML ELEMENTS
// ============================================

const $ = id => document.getElementById(id);

const loginPanel = $("loginPanel");
const loginForm = $("loginForm");
const loginMessage = $("loginMessage");
const loginBtn = $("loginBtn");

const dashboard = $("dashboard");
const adminEmail = $("adminEmail");
const logoutBtn = $("logoutBtn");

const institutionSection = $("institutionSection");
const studentSection = $("studentSection");

const institutionTab = $("institutionTab");
const studentTab = $("studentTab");

// Institution elements
const institutionTable = $("institutionTable");
const totalCount = $("totalCount");
const displayCount = $("displayCount");
const searchInput = $("searchInput");
const statusMessage = $("statusMessage");

// Student elements
const studentTable = $("studentTable");
const studentSearch = $("studentSearch");
const studentStatusFilter = $("studentStatusFilter");
const studentStatusMessage = $("studentStatusMessage");

let institutionRecords = [];
let filteredInstitutions = [];

let studentRecords = [];
let filteredStudents = [];

// ============================================
// MESSAGES
// ============================================

function message(element, text, success = false) {
  element.textContent = text;
  element.style.color = success ? "green" : "#b42318";
}

// ============================================
// LOGIN
// ============================================

loginForm.addEventListener("submit", async event => {
  event.preventDefault();

  const email = $("email").value.trim();
  const password = $("password").value;

  loginBtn.disabled = true;
  loginBtn.textContent = "Signing in...";

  let institutionUser = null;
  let studentUser = null;

  try {
    if (email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      throw new Error("This email is not authorized as a GSC administrator.");
    }

    // Sign in to institution project
    const institutionCredential = await signInWithEmailAndPassword(
      institutionAuth, email, password
    );

    institutionUser = institutionCredential.user;

    if (!institutionUser.emailVerified) {
      await sendEmailVerification(institutionUser);
      await signOut(institutionAuth);

      message(loginMessage,
        "Institution admin email is not verified. Check your Gmail for a verification link.");
      return;
    }

    // Sign in to student project using the same credentials
    try {
      const studentCredential = await signInWithEmailAndPassword(
        studentAuth, email, password
      );

      studentUser = studentCredential.user;

    } catch (studentError) {
      await signOut(institutionAuth);

      if (
        studentError.code === "auth/user-not-found" ||
        studentError.code === "auth/invalid-credential"
      ) {
        throw new Error(
          "Institution login worked, but this admin account is not yet created in the student Firebase project (gsc-2026-52ff6). Create the same email and password there."
        );
      }

      throw studentError;
    }

    if (!studentUser.emailVerified) {
      await sendEmailVerification(studentUser);
      await signOut(studentAuth);
      await signOut(institutionAuth);

      message(loginMessage,
        "Student project admin email is not verified. Check your Gmail for its verification link.");
      return;
    }

    // Both projects authenticated
    loginPanel.classList.add("hidden");
    dashboard.classList.remove("hidden");
    logoutBtn.classList.remove("hidden");

    adminEmail.textContent = email;
    message(loginMessage, "Login successful!", true);

    await loadInstitutions();
    await loadStudents();

  } catch (error) {
    console.error("Login error:", error);

    if (institutionAuth.currentUser) {
      await signOut(institutionAuth);
    }

    if (studentAuth.currentUser) {
      await signOut(studentAuth);
    }

    message(loginMessage, error.message || "Login failed.");

  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = "Sign In";
  }
});

// ============================================
// SWITCH MANAGERS
// ============================================

institutionTab.addEventListener("click", () => {
  institutionSection.classList.remove("hidden");
  studentSection.classList.add("hidden");

  institutionTab.classList.add("active");
  studentTab.classList.remove("active");
});

studentTab.addEventListener("click", () => {
  studentSection.classList.remove("hidden");
  institutionSection.classList.add("hidden");

  studentTab.classList.add("active");
  institutionTab.classList.remove("active");
});

// ============================================
// DATE FORMAT
// ============================================

function formatDate(timestamp) {
  if (!timestamp) return "N/A";

  const date = timestamp.toDate
    ? timestamp.toDate()
    : new Date(timestamp);

  return isNaN(date.getTime())
    ? "N/A"
    : date.toLocaleString();
}

function timestampValue(timestamp) {
  if (!timestamp) return 0;
  if (timestamp.toMillis) return timestamp.toMillis();

  const date = new Date(timestamp);
  return isNaN(date.getTime()) ? 0 : date.getTime();
}

// ============================================
// INSTITUTION MANAGER
// ============================================

async function loadInstitutions() {
  message(statusMessage, "Loading institutions...", true);

  try {
    const snapshot = await getDocs(
      collection(institutionDB, "institutional_registrations")
    );

    institutionRecords = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    institutionRecords.sort((a, b) =>
      timestampValue(b.timestamp) - timestampValue(a.timestamp)
    );

    filteredInstitutions = [...institutionRecords];

    renderInstitutions();

    message(statusMessage,
      "Institution records loaded successfully.", true);

  } catch (error) {
    console.error(error);
    message(statusMessage, "Institution error: " + error.message);
  }
}

function renderInstitutions() {
  institutionTable.innerHTML = "";

  totalCount.textContent = institutionRecords.length;
  displayCount.textContent = filteredInstitutions.length;

  if (!filteredInstitutions.length) {
    institutionTable.innerHTML =
      `<tr><td colspan="7">No institutional registrations found.</td></tr>`;
    return;
  }

  filteredInstitutions.forEach(record => {
    const row = document.createElement("tr");

    const values = [
      record.officialName,
      record.institutionName,
      record.designation,
      record.email,
      record.phone,
      record.type,
      formatDate(record.timestamp)
    ];

    values.forEach(value => {
      const cell = document.createElement("td");
      cell.textContent = value || "N/A";
      row.appendChild(cell);
    });

    institutionTable.appendChild(row);
  });
}

searchInput.addEventListener("input", () => {
  const query = searchInput.value.toLowerCase().trim();

  filteredInstitutions = institutionRecords.filter(record =>
    Object.values(record).some(value => {
      if (value?.toDate) value = formatDate(value);
      return String(value ?? "").toLowerCase().includes(query);
    })
  );

  renderInstitutions();
});

$("refreshBtn").addEventListener("click", loadInstitutions);

// ============================================
// STUDENT MANAGER
// ============================================

async function loadStudents() {
  message(studentStatusMessage, "Loading student registrations...", true);

  try {
    const snapshot = await getDocs(
      collection(studentDB, "student_registrations")
    );

    studentRecords = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    studentRecords.sort((a, b) =>
      timestampValue(b.registeredAt) - timestampValue(a.registeredAt)
    );

    renderStudents();

    message(studentStatusMessage,
      "Student records loaded successfully.", true);

  } catch (error) {
    console.error(error);
    message(studentStatusMessage,
      "Student Firestore error: " + error.message);
  }
}

function renderStudents() {
  const query = studentSearch.value.toLowerCase().trim();
  const selectedStatus = studentStatusFilter.value;

  filteredStudents = studentRecords.filter(record => {
    const status = record.status || "Pending";

    const matchesStatus =
      selectedStatus === "All" || status === selectedStatus;

    const matchesSearch = [
      record.fullName,
      record.school,
      record.grade,
      record.email,
      record.phone,
      status
    ].some(value =>
      String(value ?? "").toLowerCase().includes(query)
    );

    return matchesStatus && matchesSearch;
  });

  $("studentTotal").textContent = studentRecords.length;

  $("studentPending").textContent =
    studentRecords.filter(r => (r.status || "Pending") === "Pending").length;

  $("studentApproved").textContent =
    studentRecords.filter(r => r.status === "Approved").length;

  $("studentRejected").textContent =
    studentRecords.filter(r => r.status === "Rejected").length;

  studentTable.innerHTML = "";

  if (!filteredStudents.length) {
    studentTable.innerHTML =
      `<tr><td colspan="8">No student registrations found.</td></tr>`;
    return;
  }

  filteredStudents.forEach(record => {
    const row = document.createElement("tr");
    const status = record.status || "Pending";

    const values = [
      record.fullName,
      record.school,
      record.grade,
      record.email,
      record.phone,
      formatDate(record.registeredAt)
    ];

    values.forEach(value => {
      const cell = document.createElement("td");
      cell.textContent = value || "N/A";
      row.appendChild(cell);
    });

    const statusCell = document.createElement("td");
    const badge = document.createElement("span");

    badge.className = "status-badge " + status.toLowerCase();
    badge.textContent = status;
    statusCell.appendChild(badge);
    row.appendChild(statusCell);

    const actionCell = document.createElement("td");
    const actions = document.createElement("div");
    actions.className = "action-buttons";

    if (status !== "Approved") {
      const approve = document.createElement("button");
      approve.className = "btn approve-btn";
      approve.textContent = "Approve";
      approve.addEventListener("click", () =>
        updateStudentStatus(record.id, "Approved")
      );
      actions.appendChild(approve);
    }

    if (status !== "Rejected") {
      const reject = document.createElement("button");
      reject.className = "btn reject-btn";
      reject.textContent = "Reject";
      reject.addEventListener("click", () =>
        updateStudentStatus(record.id, "Rejected")
      );
      actions.appendChild(reject);
    }

    actionCell.appendChild(actions);
    row.appendChild(actionCell);

    studentTable.appendChild(row);
  });
}

// UPDATE STUDENT STATUS
async function updateStudentStatus(id, newStatus) {
  const confirmed = confirm(
    `Are you sure you want to mark this student as ${newStatus}?`
  );

  if (!confirmed) return;

  try {
    message(studentStatusMessage, "Updating student status...", true);

    await updateDoc(
      doc(studentDB, "student_registrations", id),
      { status: newStatus }
    );

    const record = studentRecords.find(item => item.id === id);

    if (record) {
      record.status = newStatus;
    }

    renderStudents();

    message(studentStatusMessage,
      `Student status changed to ${newStatus}.`, true);

  } catch (error) {
    console.error(error);

    message(studentStatusMessage,
      "Could not update status: " + error.message);
  }
}

studentSearch.addEventListener("input", renderStudents);
studentStatusFilter.addEventListener("change", renderStudents);

$("studentRefreshBtn").addEventListener("click", loadStudents);

// ============================================
// EXPORT HELPERS
// ============================================

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

function convertCSV(data) {
  if (!data.length) return "";

  const headers = Object.keys(data[0]);

  return [
    headers.join(","),
    ...data.map(record =>
      headers.map(key =>
        `"${String(record[key] ?? "").replace(/"/g, '""')}"`
      ).join(",")
    )
  ].join("\n");
}

function exportRecords(data, filename) {
  if (!data.length) {
    alert("There are no records to export.");
    return;
  }

  downloadFile(
    JSON.stringify(data, null, 2),
    filename,
    "application/json"
  );
}

function exportExcel(data, filename, sheetName) {
  if (!data.length) {
    alert("There are no records to export.");
    return;
  }

  if (!window.XLSX) {
    alert("Excel library could not load. Check your internet connection.");
    return;
  }

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, filename);
}

// ============================================
// INSTITUTION EXPORTS
// ============================================

function institutionExportData() {
  return filteredInstitutions.map(record => ({
    "Official Name": record.officialName || "",
    "Institution Name": record.institutionName || "",
    "Designation": record.designation || "",
    "Email": record.email || "",
    "Phone": record.phone || "",
    "Type": record.type || "",
    "Registration Date": formatDate(record.timestamp)
  }));
}

$("excelBtn").addEventListener("click", () =>
  exportExcel(institutionExportData(),
    "GSC_Institution_Registrations.xlsx", "Institutions")
);

$("csvBtn").addEventListener("click", () =>
  downloadFile(convertCSV(institutionExportData()),
    "GSC_Institution_Registrations.csv", "text/csv")
);

$("jsonBtn").addEventListener("click", () =>
  exportRecords(institutionExportData(),
    "GSC_Institution_Registrations.json")
);

$("pdfBtn").addEventListener("click", () => window.print());

// ============================================
// STUDENT EXPORTS
// ============================================

function studentExportData() {
  return filteredStudents.map(record => ({
    "Full Name": record.fullName || "",
    "School": record.school || "",
    "Grade": record.grade || "",
    "Email": record.email || "",
    "Phone": record.phone || "",
    "Registration Date": formatDate(record.registeredAt),
    "Status": record.status || "Pending"
  }));
}

$("studentExcelBtn").addEventListener("click", () =>
  exportExcel(studentExportData(),
    "GSC_Student_Registrations.xlsx", "Students")
);

$("studentCsvBtn").addEventListener("click", () =>
  downloadFile(convertCSV(studentExportData()),
    "GSC_Student_Registrations.csv", "text/csv")
);

$("studentJsonBtn").addEventListener("click", () =>
  exportRecords(studentExportData(),
    "GSC_Student_Registrations.json")
);

$("studentPdfBtn").addEventListener("click", () => window.print());

// ============================================
// LOGOUT
// ============================================

logoutBtn.addEventListener("click", async () => {
  try {
    await Promise.all([
      signOut(institutionAuth),
      signOut(studentAuth)
    ]);

    institutionRecords = [];
    filteredInstitutions = [];
    studentRecords = [];
    filteredStudents = [];

    dashboard.classList.add("hidden");
    loginPanel.classList.remove("hidden");
    logoutBtn.classList.add("hidden");

    loginForm.reset();

    institutionTab.click();

    message(loginMessage, "You have logged out successfully.", true);

  } catch (error) {
    console.error(error);
    alert("Logout error: " + error.message);
  }
});
