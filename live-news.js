/* Celestial Universe — live agency updates (public GitHub Pages edition)
   Fetches at page open from public APIs:
   - Spaceflight News API (agency & industry headlines)
   - NASA APOD (Astronomy Picture of the Day)
   - The Space Devs Launch Library (upcoming launches)
   Falls back gracefully: the dated briefing snapshot above stays untouched. */
(function () {
  "use strict";
  var AGENCIES = ["All", "NASA", "ISRO", "ESA", "Others"];
  var KEYWORDS = {
    NASA: ["nasa", "artemis", "james webb", "jwst", "hubble", "perseverance", "curiosity", "voyager", "spacex crew", "iss"],
    ISRO: ["isro", "gaganyaan", "chandrayaan", "aditya", "pslv", "gslv", "lvm3", "india"],
    ESA: ["esa", "european space agency", "ariane", "juice", "euclid", "sentinel", "galileo"]
  };
  var state = { articles: [], filter: "All", apod: null, launches: [] };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function agencyOf(a) {
    var hay = ((a.title || "") + " " + (a.summary || "") + " " + (a.news_site || "")).toLowerCase();
    for (var k in KEYWORDS) {
      for (var i = 0; i < KEYWORDS[k].length; i++) {
        if (hay.indexOf(KEYWORDS[k][i]) !== -1) return k;
      }
    }
    return "Others";
  }
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) +
      " · " + d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  }

  var css = document.createElement("style");
  css.textContent =
    "#cu-live{max-width:1180px;margin:0 auto;padding:56px 20px;font-family:inherit;color:#e8ecff}" +
    "#cu-live h2{font-size:clamp(26px,4vw,40px);letter-spacing:.08em;margin:0 0 6px}" +
    "#cu-live .cu-sub{opacity:.75;margin:0 0 18px;line-height:1.55}" +
    "#cu-live .cu-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:14px 0 20px}" +
    "#cu-live button{background:rgba(90,120,255,.14);color:#e8ecff;border:1px solid rgba(140,170,255,.45);border-radius:999px;padding:8px 16px;cursor:pointer;font:inherit;font-size:14px}" +
    "#cu-live button.cu-on{background:#5a78ff;color:#fff}" +
    "#cu-live .cu-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px}" +
    "#cu-live .cu-card{background:rgba(16,22,52,.72);border:1px solid rgba(140,170,255,.28);border-radius:16px;overflow:hidden;display:flex;flex-direction:column}" +
    "#cu-live .cu-card img{width:100%;height:150px;object-fit:cover;display:block;background:#0a0f2a}" +
    "#cu-live .cu-body{padding:14px 16px 16px;display:flex;flex-direction:column;gap:8px;flex:1}" +
    "#cu-live .cu-tag{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#9db4ff}" +
    "#cu-live .cu-title{font-size:16px;line-height:1.4;margin:0}" +
    "#cu-live .cu-sum{font-size:13.5px;line-height:1.55;opacity:.82;margin:0;flex:1}" +
    "#cu-live .cu-meta{font-size:12px;opacity:.65}" +
    "#cu-live a{color:#9db4ff}" +
    "#cu-live .cu-status{font-size:13px;opacity:.8}" +
    "#cu-live .cu-apod{display:grid;grid-template-columns:minmax(260px,1fr) 1.2fr;gap:18px;align-items:start;margin:0 0 26px;background:rgba(16,22,52,.72);border:1px solid rgba(140,170,255,.28);border-radius:16px;padding:16px}" +
    "#cu-live .cu-apod img{width:100%;border-radius:12px;display:block}" +
    "@media(max-width:640px){#cu-live .cu-apod{grid-template-columns:1fr}}";
  document.head.appendChild(css);

  var section = document.createElement("section");
  section.id = "cu-live";
  section.setAttribute("aria-label", "Live space agency updates");
  section.innerHTML =
    "<h2>🛰 LIVE AGENCY FEED</h2>" +
    "<p class='cu-sub'>Daily updates fetched live when you open this page — NASA, ISRO, ESA and the wider space world: missions, launches and discoveries. " +
    "Headlines via Spaceflight News, picture of the day from NASA, launch schedule from The Space Devs. The dated briefing above remains as a snapshot.</p>" +
    "<div class='cu-bar' id='cu-filters'></div>" +
    "<div id='cu-apod'></div>" +
    "<p class='cu-status' id='cu-status'>Contacting mission control…</p>" +
    "<div class='cu-grid' id='cu-grid'></div>" +
    "<h3 style='letter-spacing:.08em;margin:34px 0 12px'>🚀 UPCOMING LAUNCHES</h3>" +
    "<div class='cu-grid' id='cu-launches'></div>";

  function mount() {
    /* Place the live feed at the end of the main content, before the footer.
       (Inserting after the Mission Control heading landed after the footer,
       because that heading's section wraps most of the page.) */
    var main = document.querySelector("main");
    if (main) { main.appendChild(section); return; }
    var footer = document.querySelector("footer");
    if (footer && footer.parentNode) { footer.parentNode.insertBefore(section, footer); return; }
    document.body.appendChild(section);
  }

  function renderFilters() {
    var bar = section.querySelector("#cu-filters");
    bar.innerHTML = "";
    AGENCIES.forEach(function (name) {
      var b = document.createElement("button");
      b.textContent = name;
      if (state.filter === name) b.className = "cu-on";
      b.onclick = function () { state.filter = name; renderFilters(); renderArticles(); };
      bar.appendChild(b);
    });
    var r = document.createElement("button");
    r.textContent = "↻ Refresh live feed";
    r.onclick = load;
    bar.appendChild(r);
  }

  function renderArticles() {
    var grid = section.querySelector("#cu-grid");
    var list = state.articles.filter(function (a) {
      return state.filter === "All" || agencyOf(a) === state.filter;
    }).slice(0, 12);
    if (!list.length) {
      grid.innerHTML = "<p class='cu-status'>No " + esc(state.filter) +
        " headlines in the latest batch. Try All, or check the agency directly: " +
        "<a href='https://www.nasa.gov/news/' target='_blank' rel='noopener'>NASA</a> · " +
        "<a href='https://www.isro.gov.in/Press.html' target='_blank' rel='noopener'>ISRO</a> · " +
        "<a href='https://www.esa.int/News' target='_blank' rel='noopener'>ESA</a></p>";
      return;
    }
    grid.innerHTML = list.map(function (a) {
      return "<article class='cu-card'>" +
        (a.image_url ? "<img loading='lazy' src='" + esc(a.image_url) + "' alt=''>" : "") +
        "<div class='cu-body'><span class='cu-tag'>" + esc(agencyOf(a)) + " · " + esc(a.news_site || "Space news") + "</span>" +
        "<h3 class='cu-title'>" + esc(a.title) + "</h3>" +
        "<p class='cu-sum'>" + esc((a.summary || "").slice(0, 220)) + "</p>" +
        "<span class='cu-meta'>" + esc(fmtDate(a.published_at)) + "</span>" +
        "<a href='" + esc(a.url) + "' target='_blank' rel='noopener'>Read at source →</a></div></article>";
    }).join("");
  }

  function renderApod() {
    var el = section.querySelector("#cu-apod");
    if (!state.apod) { el.innerHTML = ""; return; }
    var a = state.apod;
    el.innerHTML = "<div class='cu-apod'>" +
      (a.media_type === "image" ? "<img src='" + esc(a.url) + "' alt='" + esc(a.title) + "'>" : "") +
      "<div><span class='cu-tag'>NASA · Astronomy Picture of the Day · " + esc(a.date) + "</span>" +
      "<h3 class='cu-title' style='font-size:20px;margin:8px 0'>" + esc(a.title) + "</h3>" +
      "<p class='cu-sum'>" + esc((a.explanation || "").slice(0, 520)) + "…</p>" +
      "<p><a href='https://apod.nasa.gov/apod/astropix.html' target='_blank' rel='noopener'>Full APOD at NASA →</a></p></div></div>";
  }

  function renderLaunches() {
    var el = section.querySelector("#cu-launches");
    if (!state.launches.length) {
      el.innerHTML = "<p class='cu-status'>Launch schedule unavailable right now — the briefing above still applies.</p>";
      return;
    }
    el.innerHTML = state.launches.slice(0, 6).map(function (l) {
      var provider = (l.launch_service_provider && l.launch_service_provider.name) || "Launch provider TBA";
      var pad = (l.pad && l.pad.location && l.pad.location.name) || "";
      return "<article class='cu-card'><div class='cu-body'>" +
        "<span class='cu-tag'>" + esc(provider) + "</span>" +
        "<h3 class='cu-title'>" + esc(l.name || "Upcoming launch") + "</h3>" +
        "<span class='cu-meta'>NET " + esc(fmtDate(l.net)) + (pad ? " · " + esc(pad) : "") + "</span>" +
        "</div></article>";
    }).join("");
  }

  function getJSON(url) {
    return fetch(url, { headers: { "Accept": "application/json" } }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  function load() {
    var status = section.querySelector("#cu-status");
    status.textContent = "Contacting mission control…";
    var news = getJSON("https://api.spaceflightnewsapi.net/v4/articles/?limit=40&ordering=-published_at")
      .then(function (d) { state.articles = d.results || []; return true; })
      .catch(function () { return false; });
    var apod = getJSON("https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY")
      .then(function (d) { state.apod = d; return true; })
      .catch(function () { return false; });
    var launches = getJSON("https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=6&mode=list")
      .then(function (d) { state.launches = d.results || []; return true; })
      .catch(function () { return false; });
    Promise.all([news, apod, launches]).then(function (ok) {
      renderFilters(); renderArticles(); renderApod(); renderLaunches();
      var now = new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
      status.textContent = ok[0]
        ? "Live feed updated " + now + " · " + state.articles.length + " latest headlines loaded."
        : "Live feed could not be reached just now — showing the dated briefing above. Tap Refresh to retry.";
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { mount(); renderFilters(); load(); });
  } else { mount(); renderFilters(); load(); }
})();
