/* ============================
   Firebase Init
============================ */
const firebaseConfig = {
  apiKey: "AIzaSyDXlUPGlw5QuPambtsP_5EJ0UoIyvmkVXM",
  authDomain: "isufim-46305.firebaseapp.com",
  projectId: "isufim-46305",
  storageBucket: "isufim-46305.firebasestorage.app",
  messagingSenderId: "892057086406",
  appId: "1:892057086406:web:60fd500d3a0f8c45ee2ac7",
  measurementId: "G-MEW5KBYLNQ"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

/* ============================
   Global State
============================ */
const ADMIN_PASS = "1234";

const volunteers = {
  "1634": { name: "אילן טויביס" },
  "4821": { name: "מרים גלזמן" }
};

let state = {
  role: null,
  currentVolunteer: null,
  pickups: [],
  map: null,
  markers: [],
  filters: { area: "", status: "", driver: "" }
};

/* ============================
   UI Helpers
============================ */
function showScreen(id) {
  document.querySelectorAll(".card").forEach(c => c.classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
}
/* ============================
   Status Helpers
============================ */
function statusLabel(s) {
  return {
    new: "🟦 איסוף חדש",
    assigned: "🟧 שובץ נהג לאיסוף",
    canceled: "🔴 האיסוף בוטל"
  }[s] || "לא ידוע";
}

function statusClass(s) {
  return {
    new: "status-badge status-new",
    assigned: "status-badge status-assigned",
    canceled: "status-badge status-canceled"
  }[s] || "status-badge";
}

/* ============================
   Geocoding
============================ */
async function geocodeAddress(address, area) {
  const full = `${address} ${area} אשקלון, ישראל`;
  const url = "https://nominatim.openstreetmap.org/search?format=json&q=" + encodeURIComponent(full);

  try {
    const res = await fetch(url, { headers: { "User-Agent": "MDA-Isufim" } });
    const data = await res.json();
    if (data.length > 0) {
      return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
    }
  } catch (e) {}

  return null;
}

/* ============================
   Volunteer Login
============================ */
function volunteerLogin() {
  const code = document.getElementById("volCode").value.trim();
  if (!volunteers[code]) {
    alert("קוד לא קיים");
    return;
  }

  state.role = "volunteer";
  state.currentVolunteer = code;

  document.getElementById("volHello").innerText =
    "שלום " + volunteers[code].name;

  showScreen("screen-vol-form");
}

/* ============================
   Save Volunteer Pickup
============================ */
async function saveVolunteerPickup() {
  const phone = vPhone.value.trim();
  const address = vAddress.value.trim();
  const area = vArea.value;

  if (!phone || !address || !area) {
    alert("נא למלא הכל");
    return;
  }

  const geo = await geocodeAddress(address, area);

  const pickup = {
    code: state.currentVolunteer,
    name: volunteers[state.currentVolunteer].name,
    phone,
    address,
    area,
    status: "new",
    driver: "",
    external: false,
    createdAt: Date.now(),
    lat: geo ? geo.lat : null,
    lng: geo ? geo.lng : null
  };

  db.ref("pickups").push(pickup).then(() => {
    alert("נשמר!");
    vPhone.value = "";
    vAddress.value = "";
    vArea.value = "";
  });
}
/* ============================
   Volunteer Status Screen
============================ */
function loadVolunteerStatus() {
  db.ref("pickups")
    .orderByChild("code")
    .equalTo(state.currentVolunteer)
    .once("value")
    .then((snap) => {
      const arr = [];
      snap.forEach((ch) => arr.push(ch.val()));
      arr.sort((a, b) => a.createdAt - b.createdAt);

      const tbody = document.getElementById("volStatusTable");
      tbody.innerHTML = "";

      arr.forEach((p) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${new Date(p.createdAt).toLocaleString("he-IL")}</td>
          <td>${p.address}</td>
          <td>${p.area}</td>
          <td><span class="${statusClass(p.status)}">${statusLabel(p.status)}</span></td>
          <td>${p.driver || "-"}</td>
        `;
        tbody.appendChild(tr);
      });

      showScreen("screen-vol-status");
    });
}

/* ============================
   Admin Login
============================ */
function adminLogin() {
  const pass = document.getElementById("adminPass").value.trim();

  if (pass !== ADMIN_PASS) {
    alert("סיסמה שגויה");
    return;
  }

  state.role = "admin";
  showScreen("screen-admin-panel");

  initMap();
  subscribePickups();
  loadExistingTokens();
}

/* ============================
   Logout
============================ */
function logout() {
  state.role = null;
  state.currentVolunteer = null;
  state.pickups = [];
  state.markers = [];
  state.filters = { area: "", status: "", driver: "" };

  showScreen("screen-entry");
}

/* ============================
   Subscribe to Pickups
============================ */
function subscribePickups() {
  db.ref("pickups").on("value", (snap) => {
    const arr = [];
    snap.forEach((ch) => arr.push({ key: ch.key, ...ch.val() }));

    state.pickups = arr;

    updateFilters();
    renderTable();
    renderMap();
  });
}
/* ============================
   Filters (Area / Status / Driver)
============================ */
function updateFilters() {
  const areas = new Set();
  const drivers = new Set();

  state.pickups.forEach((p) => {
    if (p.area) areas.add(p.area);
    if (p.driver) drivers.add(p.driver);
  });

  const areaSelect = document.getElementById("filterArea");
  const driverSelect = document.getElementById("filterDriver");

  areaSelect.innerHTML = '<option value="">כל השכונות</option>';
  areas.forEach((a) => {
    areaSelect.innerHTML += `<option>${a}</option>`;
  });

  driverSelect.innerHTML = '<option value="">כל הנהגים</option>';
  drivers.forEach((d) => {
    driverSelect.innerHTML += `<option>${d}</option>`;
  });
}

function clearFilters() {
  state.filters = { area: "", status: "", driver: "" };

  document.getElementById("filterArea").value = "";
  document.getElementById("filterStatus").value = "";
  document.getElementById("filterDriver").value = "";

  renderTable();
  renderMap();
}

function filtered() {
  return state.pickups.filter((p) => {
    if (state.filters.area && p.area !== state.filters.area) return false;
    if (state.filters.status && p.status !== state.filters.status) return false;
    if (state.filters.driver && p.driver !== state.filters.driver) return false;
    return true;
  });
}

/* ============================
   Render Table
============================ */
function renderTable() {
  const tbody = document.getElementById("pickupTable");
  tbody.innerHTML = "";

  filtered().forEach((p) => {
    const tr = document.createElement("tr");

    tr.innerHTML = `
      <td>${p.name}</td>
      <td>${p.phone}</td>
      <td>${p.address}</td>
      <td>${p.area}</td>
      <td><span class="${statusClass(p.status)}">${statusLabel(p.status)}</span></td>
      <td>${p.driver || "-"}</td>
      <td>${p.external ? "מתנדב חוץ" : "מתנדב רשום"}</td>
      <td>
        <button onclick="assignDriver('${p.key}')">🚗 נהג</button>
        <button onclick="changeStatus('${p.key}')">🔁 סטטוס</button>
        <button onclick="deletePickup('${p.key}')">❌</button>
      </td>
    `;

    tbody.appendChild(tr);
  });
}

/* ============================
   Map Rendering
============================ */
function initMap() {
  if (state.map) return;

  state.map = L.map("map").setView([31.668, 34.571], 13);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(state.map);
}

function renderMap() {
  if (!state.map) return;

  state.markers.forEach((m) => state.map.removeLayer(m));
  state.markers = [];

  filtered().forEach((p) => {
    const lat = p.lat || 31.668;
    const lng = p.lng || 34.571;

    const marker = L.marker([lat, lng]).addTo(state.map);

    marker.bindPopup(`
      <b>${p.name}</b><br>
      ${p.address}<br>
      ${p.phone}<br>
      שכונה: ${p.area}<br>
      סטטוס: ${statusLabel(p.status)}<br>
      נהג: ${p.driver || "-"}
    `);

    state.markers.push(marker);
  });
}
/* ============================
   Assign Driver
============================ */
function assignDriver(key) {
  const name = prompt("שם הנהג:");
  if (!name) return;

  db.ref("pickups/" + key).update({ driver: name, status: "assigned" });
}

/* ============================
   Change Status
============================ */
function changeStatus(key) {
  const s = prompt("סטטוס חדש: new / assigned / canceled");
  if (!s) return;

  if (!["new", "assigned", "canceled"].includes(s)) {
    alert("סטטוס לא חוקי");
    return;
  }

  db.ref("pickups/" + key).update({ status: s });
}

/* ============================
   Delete Pickup
============================ */
function deletePickup(key) {
  if (!confirm("למחוק איסוף?")) return;
  db.ref("pickups/" + key).remove();
}

/* ============================
   Copy Pickup to WhatsApp
============================ */
function copyPickup(key) {
  const p = state.pickups.find((x) => x.key === key);
  if (!p) return;

  const text = `${p.name} | ${p.phone} | ${p.address} | ${p.area}`;
  navigator.clipboard.writeText(text);
  alert("הועתק!");
}

/* ============================
   One-Time Tokens (External Volunteers)
============================ */
function generateToken() {
  const token = Math.random().toString(36).substring(2, 10);
  const expires = Date.now() + 48 * 60 * 60 * 1000;

  db.ref("tokens/" + token).set({ expires });

  alert("קישור נוצר!");
  loadExistingTokens();
}

function loadExistingTokens() {
  db.ref("tokens").once("value").then((snap) => {
    const tbody = document.getElementById("tokenTable");
    tbody.innerHTML = "";

    snap.forEach((ch) => {
      const token = ch.key;
      const data = ch.val();

      const url = `https://shabat-boker.mozellosite.com/external?token=${token}`;

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${token}</td>
        <td>${new Date(data.expires).toLocaleString("he-IL")}</td>
        <td><button onclick="copyToken('${url}')">📋 העתק</button></td>
        <td><button onclick="deleteToken('${token}')">❌</button></td>
      `;
      tbody.appendChild(tr);
    });
  });
}

function copyToken(url) {
  navigator.clipboard.writeText(url);
  alert("הועתק!");
}

function deleteToken(token) {
  if (!confirm("למחוק קישור?")) return;
  db.ref("tokens/" + token).remove().then(loadExistingTokens);
}
/* ============================
   Apply Filters from UI
============================ */
function applyFilters() {
  state.filters.area = document.getElementById("filterArea").value;
  state.filters.status = document.getElementById("filterStatus").value;
  state.filters.driver = document.getElementById("filterDriver").value;

  renderTable();
  renderMap();
}

/* ============================
   Navigation Buttons
============================ */
function goToVolunteerForm() {
  showScreen("screen-vol-form");
}

function goToVolunteerStatus() {
  loadVolunteerStatus();
}

function goToAdminPanel() {
  showScreen("screen-admin-panel");
}

/* ============================
   END OF FILE
============================ */