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
   Read Token From URL
============================ */
function getTokenFromURL() {
  const params = new URLSearchParams(window.location.search);
  return params.get("token");
}

/* ============================
   Validate Token
============================ */
async function validateToken() {
  const token = getTokenFromURL();
  if (!token) {
    showError("קישור לא תקין");
    return null;
  }

  const snap = await db.ref("tokens/" + token).once("value");
  if (!snap.exists()) {
    showError("הקישור אינו פעיל");
    return null;
  }

  const data = snap.val();
  if (Date.now() > data.expires) {
    showError("הקישור פג תוקף");
    return null;
  }

  return token;
}

/* ============================
   UI Helpers
============================ */
function showScreen(id) {
  document.querySelectorAll(".ext-card").forEach(c => c.classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
}

function showError(msg) {
  document.getElementById("extErrorMsg").innerText = msg;
  showScreen("screen-ext-error");
}
/* ============================
   Save External Pickup
============================ */
async function saveExternalPickup(token) {
  const name = document.getElementById("extName").value.trim();
  const phone = document.getElementById("extPhone").value.trim();
  const address = document.getElementById("extAddress").value.trim();
  const area = document.getElementById("extArea").value;

  if (!name || !phone || !address || !area) {
    alert("נא למלא את כל השדות");
    return;
  }

  const geo = await geocodeAddress(address, area);

  const pickup = {
    name,
    phone,
    address,
    area,
    status: "new",
    driver: "",
    external: true,
    createdAt: Date.now(),
    lat: geo ? geo.lat : null,
    lng: geo ? geo.lng : null
  };

  db.ref("pickups").push(pickup).then(() => {
    // מחיקת הטוקן לאחר שימוש
    db.ref("tokens/" + token).remove();
    showScreen("screen-ext-thanks");
  });
}

/* ============================
   Geocoding (same as main app)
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
   Start External Flow
============================ */
async function startExternalFlow() {
  const token = await validateToken();
  if (!token) return;

  // שמירת הטוקן לשימוש בהמשך
  window._activeToken = token;

  showScreen("screen-ext-form");
}

/* ============================
   Submit External Form
============================ */
function submitExternalForm() {
  const token = window._activeToken;
  if (!token) {
    showError("שגיאה פנימית — אין טוקן פעיל");
    return;
  }

  saveExternalPickup(token);
}

/* ============================
   Auto-start on Page Load
============================ */
window.addEventListener("load", () => {
  startExternalFlow();
});
/* ============================
   END OF FILE
============================ */