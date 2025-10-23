// Config: point to Google Sheets "Published CSV" URLs.
// How to get these: File -> Share -> Publish to web -> select sheet -> CSV
const CONFIG = {
  racesCsv: "https://docs.google.com/spreadsheets/d/1l9jwzfWLfL2E7JlJHls561lOlL-mjexAv21T_-XbwhI/edit?usp=sharing",
  teamCsv: "https://docs.google.com/spreadsheets/d/1zSS6CW1NyB5VxKvZ8qihrLlo0-bdCBRXi3eNPQ1rnwk/edit?usp=sharing"
  parksCsv: "https://docs.google.com/spreadsheets/d/1_3ttds3qdJeBjp4sTc1H6KT0_x5N3fOAfAiQN4gmuO8/edit?usp=sharing"
};

// Globals
let map;
let teamsLayer, parksLayer;
let teamsCluster, parksCluster;
let teamsData = [], parksData = [];
let currentFilters = { county: "", minRiders: 0, mtbYes: true, mtbNo: true, mtbUnk: true, q: "" };

function initMap() {
  map = L.map('map', { zoomControl: true }).setView([35.8, -86.35], 7);

  const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);

  teamsCluster = L.markerClusterGroup({ disableClusteringAtZoom: 12 });
  parksCluster = L.markerClusterGroup({ disableClusteringAtZoom: 12 });

  teamsLayer = L.layerGroup().addTo(map);
  parksLayer = L.layerGroup().addTo(map);

  const overlays = {
    "NICA Teams": teamsCluster,
    "Tennessee State Parks": parksCluster
  };
  L.control.layers(null, overlays, { position: "topleft", collapsed: true }).addTo(map);
}

function parseNumber(v, d=0) {
  const n = parseFloat(v);
  return isNaN(n) ? d : n;
}

function normalizeMTB(v) {
  const s = String(v || "").trim().toLowerCase();
  if (s === "yes") return "Yes";
  if (s === "no") return "No";
  return "Unknown";
}

function markerIcon(color="blue") {
  const url = `https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-${color}.png`;
  const shadow = 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png';
  return new L.Icon({
    iconUrl: url, shadowUrl: shadow, iconSize: [25,41], iconAnchor: [12,41], popupAnchor: [1,-34], shadowSize: [41,41]
  });
}

function parkCircleColor(status) {
  if (status === "Yes") return "#3fb950";
  if (status === "No") return "#f85149";
  return "#808080";
}

function buildTeamsMarkers(rows) {
  teamsCluster.clearLayers();
  rows.forEach(r => {
    const lat = parseNumber(r.latitude, null);
    const lon = parseNumber(r.longitude, null);
    if (lat == null || lon == null) return;
    const riders = parseInt(r.riders_registered || 0, 10) || 0;
    const html = `<div style="font-size:12px;line-height:1.3;">
      <b>${r.team_name || ""}</b><br>
      ${(r.city || "")}${r.county ? ", " + r.county : ""}<br>
      Riders: ${riders}<br>
      ${r.coach_contact ? "Coach: " + r.coach_contact + "<br>" : ""}
      ${r.website ? `<a href="${r.website}" target="_blank">${r.website.replace(/^https?:\/\//,"")}</a><br>` : ""}
      ${r.notes || ""}
    </div>`;
    const m = L.marker([lat, lon], { icon: markerIcon("blue"), title: r.team_name || "NICA Team" }).bindPopup(html);
    teamsCluster.addLayer(m);
  });
  teamsLayer.addLayer(teamsCluster);
}

function buildParksMarkers(rows) {
  parksCluster.clearLayers();
  rows.forEach(r => {
    const lat = parseNumber(r.latitude, null);
    const lon = parseNumber(r.longitude, null);
    if (lat == null || lon == null) return;
    const status = normalizeMTB(r.mtb_trails_open);
    const miles = r.trail_miles_mtb ? `${r.trail_miles_mtb} miles MTB` : "";
    const html = `<div style="font-size:12px;line-height:1.3;">
      <b>${r.park_name || ""}</b><br>
      MTB trails open: ${status}<br>
      ${miles}<br>
      ${r.website ? `<a href="${r.website}" target="_blank">${r.website.replace(/^https?:\/\//,"")}</a><br>` : ""}
      ${r.notes || ""}
    </div>`;
    const c = L.circleMarker([lat, lon], {
      radius: 7, color: parkCircleColor(status), fillColor: parkCircleColor(status), fillOpacity: 0.85, weight: 1.2, title: r.park_name || "State Park"
    }).bindPopup(html);
    parksCluster.addLayer(c);
  });
  parksLayer.addLayer(parksCluster);
}

function applyFilters() {
  const county = currentFilters.county.toLowerCase();
  const q = currentFilters.q.toLowerCase();
  const minR = parseInt(currentFilters.minRiders || 0, 10) || 0;

  const teamsFiltered = teamsData.filter(r => {
    const riders = parseInt(r.riders_registered || 0, 10) || 0;
    const inCounty = !county || (String(r.county || "").toLowerCase().includes(county));
    const meetsRiders = riders >= minR;
    const inQ = !q || String(r.team_name || "").toLowerCase().includes(q);
    return inCounty && meetsRiders && inQ;
  });

  const parksFiltered = parksData.filter(r => {
    const status = normalizeMTB(r.mtb_trails_open);
    const statusOk = (status === "Yes" && currentFilters.mtbYes) ||
                     (status === "No" && currentFilters.mtbNo) ||
                     (status === "Unknown" && currentFilters.mtbUnk);
    const inCounty = !county || String(r.county || "").toLowerCase().includes(county);
    const inQ = !q || String(r.park_name || "").toLowerCase().includes(q);
    return statusOk && inCounty && inQ;
  });

  buildTeamsMarkers(teamsFiltered);
  buildParksMarkers(parksFiltered);

  // Metrics
  const ridersSum = teamsFiltered.reduce((a,b)=> a + (parseInt(b.riders_registered||0,10)||0), 0);
  document.getElementById("m-teams").textContent = teamsFiltered.length;
  document.getElementById("m-riders").textContent = ridersSum;
  document.getElementById("m-parks").textContent = parksFiltered.length;
  document.getElementById("m-yes").textContent = parksFiltered.filter(p=> normalizeMTB(p.mtb_trails_open)==="Yes").length;
  document.getElementById("m-no").textContent  = parksFiltered.filter(p=> normalizeMTB(p.mtb_trails_open)==="No").length;
  document.getElementById("m-unk").textContent = parksFiltered.filter(p=> normalizeMTB(p.mtb_trails_open)==="Unknown").length;

  // Update URL params for share
  const params = new URLSearchParams();
  if (currentFilters.county) params.set("county", currentFilters.county);
  if (minR > 0) params.set("min", String(minR));
  if (q) params.set("q", q);
  if (!currentFilters.mtbYes) params.set("yes", "0");
  if (!currentFilters.mtbNo) params.set("no", "0");
  if (!currentFilters.mtbUnk) params.set("unk", "0");
  history.replaceState(null, "", "?" + params.toString());
}

function populateCountyFilter() {
  // County optional: if you add county column to parks too, we can combine.
  const counties = new Set();
  teamsData.forEach(r => { if (r.county) counties.add(String(r.county).trim()); });
  parksData.forEach(r => { if (r.county) counties.add(String(r.county).trim()); });
  const sorted = Array.from(counties).filter(Boolean).sort();
  const sel = document.getElementById("f-county");
  sorted.forEach(c => {
    const opt = document.createElement("option");
    opt.value = c; opt.textContent = c;
    sel.appendChild(opt);
  });
}

function bindUI() {
  document.getElementById("f-county").addEventListener("change", e => {
    currentFilters.county = e.target.value;
    applyFilters();
  });
  document.getElementById("f-minriders").addEventListener("input", e => {
    currentFilters.minRiders = e.target.value;
    applyFilters();
  });
  document.getElementById("f-mtb-yes").addEventListener("change", e => { currentFilters.mtbYes = e.target.checked; applyFilters(); });
  document.getElementById("f-mtb-no").addEventListener("change", e => { currentFilters.mtbNo = e.target.checked; applyFilters(); });
  document.getElementById("f-mtb-unk").addEventListener("change", e => { currentFilters.mtbUnk = e.target.checked; applyFilters(); });
  document.getElementById("f-search").addEventListener("input", e => { currentFilters.q = e.target.value; applyFilters(); });

  document.getElementById("btn-reset").addEventListener("click", () => {
    currentFilters = { county: "", minRiders: 0, mtbYes: true, mtbNo: true, mtbUnk: true, q: "" };
    document.getElementById("f-county").value = "";
    document.getElementById("f-minriders").value = "";
    document.getElementById("f-mtb-yes").checked = true;
    document.getElementById("f-mtb-no").checked = true;
    document.getElementById("f-mtb-unk").checked = true;
    document.getElementById("f-search").value = "";
    applyFilters();
  });

  document.getElementById("btn-share").addEventListener("click", async () => {
    const url = location.href;
    try {
      await navigator.clipboard.writeText(url);
      alert("Link copied to clipboard");
    } catch(e) {
      prompt("Copy this link", url);
    }
  });

  document.getElementById("btn-print").addEventListener("click", () => window.print());

  // Show data endpoints
  document.getElementById("src-teams").textContent = CONFIG.teamsCsv;
  document.getElementById("src-parks").textContent = CONFIG.parksCsv;
}

function loadCsv(url) {
  return new Promise((resolve, reject) => {
    Papa.parse(url, {
      download: true, header: true, dynamicTyping: false, skipEmptyLines: true,
      complete: (results) => resolve(results.data),
      error: (err) => reject(err)
    });
  });
}

function readUrlParams() {
  const p = new URLSearchParams(location.search);
  if (p.get("county")) currentFilters.county = p.get("county");
  if (p.get("min")) currentFilters.minRiders = parseInt(p.get("min"), 10) || 0;
  if (p.get("q")) currentFilters.q = p.get("q");
  if (p.get("yes")==="0") currentFilters.mtbYes = false;
  if (p.get("no")==="0") currentFilters.mtbNo = false;
  if (p.get("unk")==="0") currentFilters.mtbUnk = false;

  // set UI to match
  document.getElementById("f-county").value = currentFilters.county;
  document.getElementById("f-minriders").value = currentFilters.minRiders || "";
  document.getElementById("f-search").value = currentFilters.q || "";
  document.getElementById("f-mtb-yes").checked = currentFilters.mtbYes;
  document.getElementById("f-mtb-no").checked = currentFilters.mtbNo;
  document.getElementById("f-mtb-unk").checked = currentFilters.mtbUnk;
}

async function boot() {
  initMap();
  bindUI();

  try {
    const [teams, parks] = await Promise.all([
      loadCsv(CONFIG.teamsCsv),
      loadCsv(CONFIG.parksCsv)
    ]);

    // Normalize columns for robustness, including optional 'county' on parks
    teamsData = teams.map(r => ({
      team_name: r.team_name || r.Team || r.name || "",
      city: r.city || r.City || "",
      county: r.county || r.County || "",
      latitude: r.latitude || r.lat || r.Latitude || "",
      longitude: r.longitude || r.lon || r.lng || r.Longitude || "",
      riders_registered: r.riders_registered || r.riders || "",
      coach_contact: r.coach_contact || r.contact || "",
      website: r.website || r.URL || "",
      notes: r.notes || ""
    }));

    parksData = parks.map(r => ({
      park_name: r.park_name || r.name || r.Park || "",
      county: r.county || r.County || "", // optional
      latitude: r.latitude || r.lat || r.Latitude || "",
      longitude: r.longitude || r.lon || r.lng || r.Longitude || "",
      mtb_trails_open: r.mtb_trails_open || r.mtb || r.MTB || "",
      trail_miles_mtb: r.trail_miles_mtb || r.miles || "",
      website: r.website || r.URL || "",
      notes: r.notes || ""
    }));

    populateCountyFilter();
    readUrlParams();
    applyFilters();
  } catch (e) {
    alert("Failed to load data. Check your Google Sheets publish URLs in app.js");
    console.error(e);
  }
}

document.addEventListener("DOMContentLoaded", boot);
