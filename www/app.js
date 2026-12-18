"use strict";

const API = window.APP_CONFIG.API_BASE_URL.replace(/\/$/, "");
const FACILITOPLAY = "https://facilitoplay.com";
const results = document.getElementById("results");
const discovery = document.getElementById("discovery-catalog");
const catalogToolbar = document.querySelector(".catalog-toolbar");
const message = document.getElementById("message");
const modal = document.getElementById("detail-modal");
const modalContent = document.getElementById("modal-content");
let currentItems = [];
let activeFilter = "all";
let lastFocused = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setFilter(filter) {
  activeFilter = filter;
  document.querySelectorAll(".catalog-filter").forEach(button => {
    const active = button.dataset.filter === filter;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  renderCatalog();
}

function renderCatalog() {
  results.replaceChildren();
  const filtered = currentItems.filter(item =>
    activeFilter === "all" || item.type === activeFilter
  );
  if (!filtered.length) {
    if (currentItems.length) message.textContent = "No hay contenido en esta categoría dentro de los resultados.";
    return;
  }

  const groups = activeFilter === "all"
    ? [
        { type: "movie", title: "Películas", items: filtered.filter(x => x.type === "movie") },
        { type: "tv", title: "Series", items: filtered.filter(x => x.type === "tv") }
      ]
    : [{ type: activeFilter, title: activeFilter === "movie" ? "Películas" : "Series", items: filtered }];

  groups.forEach(group => {
    if (!group.items.length) return;
    const shelf = el("section", "catalog-shelf");
    const heading = el("div", "shelf-heading");
    heading.append(el("h3", "", group.title), el("span", "shelf-count", String(group.items.length)));
    const rail = el("div", "movie-rail");
    group.items.forEach(item => rail.appendChild(createCard(item)));
    shelf.append(heading, rail);
    results.appendChild(shelf);
  });
}

function createCard(item) {
  const card = el("article", "movie-card");
  const button = el("button", "movie-open");
  button.type = "button";
  button.setAttribute("aria-label", "Ver detalles de " + item.title);

  const posterWrap = el("span", "movie-poster-wrap");
  const img = document.createElement("img");
  img.src = item.poster || "";
  img.alt = item.title || "Póster";
  img.loading = "lazy";
  img.onerror = () => { img.style.visibility = "hidden"; };
  const playMark = el("span", "poster-play", "▶");
  posterWrap.append(img, playMark);

  const type = el("span", "movie-type", item.type === "tv" ? "SERIE" : "PELÍCULA");
  const title = el("span", "movie-title", item.title || "Sin título");
  const metaParts = [item.year, item.rating ? `★ ${item.rating}` : null].filter(Boolean);
  const meta = el("span", "movie-meta", metaParts.join(" · "));
  button.append(posterWrap, type, title);
  if (metaParts.length) button.appendChild(meta);
  button.addEventListener("click", () => showDetails(item.id, item.type, button));
  card.appendChild(button);
  return card;
}


function createShelf(title, items, eyebrow = "") {
  const shelf = el("section", "catalog-shelf discovery-shelf");
  const heading = el("div", "shelf-heading");
  const titleWrap = el("div", "shelf-title-wrap");
  if (eyebrow) titleWrap.appendChild(el("span", "shelf-eyebrow", eyebrow));
  titleWrap.appendChild(el("h3", "", title));
  heading.append(titleWrap, el("span", "shelf-count", String(items.length)));
  const rail = el("div", "movie-rail");
  items.forEach(item => rail.appendChild(createCard(item)));
  shelf.append(heading, rail);
  return shelf;
}

async function apiGet(path) {
  const response = await fetch(`${API}${path}`);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || body.error || "Error de catálogo");
  }
  return response.json();
}

async function loadDiscovery() {
  if (!discovery) return;
  discovery.hidden = false;
  discovery.replaceChildren(el("p", "discovery-loading", "Cargando tendencias y recomendaciones…"));
  try {
    const requests = await Promise.all([
      apiGet("/api/catalogo?type=movie&category=trending"),
      apiGet("/api/catalogo?type=movie&category=popular"),
      apiGet("/api/catalogo?type=movie&category=top_rated"),
      apiGet("/api/catalogo?type=tv&category=trending"),
      apiGet("/api/catalogo?type=tv&category=popular"),
      apiGet("/api/generos?type=movie")
    ]);
    discovery.replaceChildren();
    const definitions = [
      ["Tendencias de películas", requests[0].results, "LO MÁS VISTO ESTA SEMANA"],
      ["Películas populares", requests[1].results, "PARA DESCUBRIR"],
      ["Las mejor valoradas", requests[2].results, "FAVORITAS DEL PÚBLICO"],
      ["Series en tendencia", requests[3].results, "NO TE PIERDAS"],
      ["Series populares", requests[4].results, "UN CAPÍTULO MÁS"]
    ];
    definitions.forEach(([title, items, eyebrow]) => {
      if (items?.length) discovery.appendChild(createShelf(title, items, eyebrow));
    });

    const genres = (requests[5].genres || []).filter(genre => genre.name && genre.id).slice(0, 12);
    if (genres.length) {
      const genreSection = el("section", "genre-section");
      genreSection.append(el("span", "shelf-eyebrow", "EXPLORA POR CATEGORÍA"), el("h3", "", "¿Qué te apetece ver?"));
      const chips = el("div", "genre-chips");
      genres.forEach(genre => {
        const button = el("button", "genre-chip", genre.name);
        button.type = "button";
        button.addEventListener("click", () => loadGenre(genre.id, genre.name));
        chips.appendChild(button);
      });
      genreSection.appendChild(chips);
      discovery.appendChild(genreSection);
    }
    message.textContent = "Catálogos actualizados desde TMDB.";
  } catch (error) {
    discovery.replaceChildren(el("p", "discovery-error", error.message.includes("tmdb_not_configured")
      ? "El catálogo de descubrimiento necesita configurar TMDB en el Worker de staging."
      : "No se pudieron cargar los catálogos. Puedes intentar una búsqueda."));
    message.textContent = "Servicio de catálogos temporalmente no disponible.";
  }
}

async function loadGenre(genreId, genreName, type = "movie") {
  discovery.hidden = false;
  discovery.replaceChildren(el("p", "discovery-loading", `Cargando películas de ${genreName}…`));
  results.replaceChildren();
  currentItems = [];
  try {
    const data = await apiGet(`/api/catalogo?type=${type}&category=genre&genre=${encodeURIComponent(genreId)}`);
    discovery.replaceChildren(createShelf(`${type === "tv" ? "Series" : "Películas"} de ${genreName}`, data.results || [], "EXPLORA ESTE GÉNERO"));
    message.textContent = `${data.results?.length || 0} títulos encontrados en ${genreName}.`;
  } catch {
    discovery.replaceChildren(el("p", "discovery-error", "No se pudo cargar este género."));
  }
}



async function loadDiscoveryType(type) {
  const label = type === "tv" ? "series" : "películas";
  discovery.hidden = false;
  catalogToolbar.hidden = true;
  results.replaceChildren();
  discovery.replaceChildren(el("p", "discovery-loading", `Cargando ${label}…`));
  currentItems = [];
  try {
    const [trending, popular, topRated, genreData] = await Promise.all([
      apiGet(`/api/catalogo?type=${type}&category=trending`),
      apiGet(`/api/catalogo?type=${type}&category=popular`),
      apiGet(`/api/catalogo?type=${type}&category=top_rated`),
      apiGet(`/api/generos?type=${type}`)
    ]);
    discovery.replaceChildren();
    const shelves = [
      [`Tendencias de ${label}`, trending.results, "LO MÁS VISTO ESTA SEMANA"],
      [`${type === "tv" ? "Series" : "Películas"} populares`, popular.results, "PARA DESCUBRIR"],
      ["Las mejor valoradas", topRated.results, "FAVORITAS DEL PÚBLICO"]
    ];
    shelves.forEach(([title, items, eyebrow]) => {
      if (items?.length) discovery.appendChild(createShelf(title, items, eyebrow));
    });
    const genres = (genreData.genres || []).filter(genre => genre.name && genre.id).slice(0, 12);
    if (genres.length) {
      const genreSection = el("section", "genre-section");
      genreSection.append(el("span", "shelf-eyebrow", "EXPLORA POR CATEGORÍA"), el("h3", "", `Géneros de ${label}`));
      const chips = el("div", "genre-chips");
      genres.forEach(genre => {
        const button = el("button", "genre-chip", genre.name);
        button.type = "button";
        button.addEventListener("click", () => loadGenre(genre.id, genre.name, type));
        chips.appendChild(button);
      });
      genreSection.appendChild(chips);
      discovery.appendChild(genreSection);
    }
    message.textContent = `Catálogo de ${label} actualizado.`;
  } catch {
    discovery.replaceChildren(el("p", "discovery-error", "No se pudo cargar esta categoría. Comprueba que TMDB esté configurado en staging."));
  }
}

function showHome() {
  currentItems = [];
  activeFilter = "all";
  results.replaceChildren();
  discovery.hidden = false;
  catalogToolbar.hidden = true;
  message.textContent = "Explora tendencias, películas populares y series.";
  loadDiscovery();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function searchMovies() {
  const query = document.getElementById("search").value.trim();
  if (query.length < 2) {
    message.textContent = "Escribe al menos 2 caracteres.";
    return;
  }

  message.textContent = "Buscando contenido...";
  discovery.hidden = true;
  catalogToolbar.hidden = false;
  results.replaceChildren();
  currentItems = [];

  try {
    const response = await fetch(`${API}/api/buscar?q=${encodeURIComponent(query)}`);
    if (!response.ok) throw new Error("Error de búsqueda");
    const data = await response.json();
    currentItems = (data.results || []).filter(item => item && item.id && ["movie", "tv"].includes(item.type));

    if (!currentItems.length) {
      message.textContent = "No encontramos resultados. Intenta con otro título.";
      return;
    }
    message.textContent = `${currentItems.length} resultados encontrados`;
    setFilter("all");
  } catch (error) {
    message.textContent = "No se pudo conectar. Comprueba tu conexión a internet.";
  }
}

function openModal() {
  lastFocused = document.activeElement;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  const close = modal.querySelector(".modal-close");
  close.focus();
}

function closeModal() {
  if (modal.hidden) return;
  const frame = modalContent.querySelector("iframe");
  if (frame) frame.src = "about:blank";
  modalContent.replaceChildren();
  modal.hidden = true;
  document.body.classList.remove("modal-open");
  if (lastFocused && typeof lastFocused.focus === "function") lastFocused.focus();
}

function createPlayer(container, type, id, season, episode, title) {
  const player = el("section", "player-section");
  const top = el("div", "player-heading");
  top.append(el("div", "player-live-dot"), el("h3", "", title));
  const frameBox = el("div", "player-frame");
  const iframe = document.createElement("iframe");
  iframe.src = type === "tv"
    ? `${FACILITOPLAY}/e/serie/${id}/${season}/${episode}`
    : `${FACILITOPLAY}/e/pelicula/${id}`;
  iframe.title = title;
  iframe.allow = "autoplay; fullscreen; picture-in-picture";
  iframe.allowFullscreen = true;
  iframe.loading = "eager";
  frameBox.appendChild(iframe);
  const close = el("button", "player-close", "Cerrar reproductor");
  close.type = "button";
  close.addEventListener("click", () => {
    iframe.src = "about:blank";
    player.remove();
  });
  player.append(top, frameBox, close);
  container.appendChild(player);
  player.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function showDetails(id, type, trigger) {
  modalContent.replaceChildren(el("p", "loading-details", "Cargando información…"));
  openModal();

  try {
    const response = await fetch(`${API}/api/detalle?id=${encodeURIComponent(id)}&type=${type}`);
    if (!response.ok) throw new Error("Error al cargar detalles");
    const item = await response.json();
    modalContent.replaceChildren();

    const layout = el("div", "detail-layout");
    const poster = document.createElement("img");
    poster.className = "detail-poster";
    poster.src = item.poster || "";
    poster.alt = item.title || "Póster";
    poster.onerror = () => { poster.style.visibility = "hidden"; };

    const info = el("div", "detail-info");
    const eyebrow = el("span", "detail-eyebrow", type === "tv" ? "SERIE" : "PELÍCULA");
    const title = el("h2", "", item.title || "Sin título");
    title.id = "modal-title";
    const overview = el("p", "description", item.overview || "No hay descripción disponible.");
    info.append(eyebrow, title, overview);

    if (type === "movie") {
      const play = el("button", "play-button", "▶  Reproducir película");
      play.type = "button";
      play.addEventListener("click", () => {
        const old = modalContent.querySelector(".player-section");
        if (old) old.remove();
        createPlayer(modalContent, "movie", id, 1, 1, item.title || "Película");
      });
      info.appendChild(play);
    }

    layout.append(poster, info);
    modalContent.appendChild(layout);
    if (type === "tv") createSeriesControls(modalContent, item);
  } catch (error) {
    modalContent.replaceChildren(el("p", "loading-details", "No se pudieron cargar los detalles. Intenta nuevamente."));
  }
}

function createSeriesControls(container, item) {
  const seasons = item.seasons || [];
  if (!seasons.length) {
    container.appendChild(el("p", "series-empty", "No hay temporadas disponibles."));
    return;
  }

  const section = el("section", "series-controls");
  section.appendChild(el("h3", "", "Elige dónde continuar"));
  const fields = el("div", "episode-fields");
  const seasonField = el("div", "episode-field");
  const seasonLabel = el("label", "", "Temporada");
  const seasonSelect = document.createElement("select");
  seasonSelect.setAttribute("aria-label", "Temporada");
  const episodeField = el("div", "episode-field");
  const episodeLabel = el("label", "", "Episodio");
  const episodeSelect = document.createElement("select");
  episodeSelect.setAttribute("aria-label", "Episodio");

  seasons.forEach(season => {
    const option = document.createElement("option");
    option.value = season.number;
    option.textContent = season.name || `Temporada ${season.number}`;
    seasonSelect.appendChild(option);
  });

  function loadEpisodes() {
    episodeSelect.replaceChildren();
    const selected = seasons.find(s => String(s.number) === seasonSelect.value);
    const count = selected?.episodes || 1;
    for (let i = 1; i <= count; i++) {
      const option = document.createElement("option");
      option.value = String(i);
      option.textContent = `Episodio ${i}`;
      episodeSelect.appendChild(option);
    }
  }

  seasonSelect.addEventListener("change", loadEpisodes);
  loadEpisodes();
  seasonField.append(seasonLabel, seasonSelect);
  episodeField.append(episodeLabel, episodeSelect);
  fields.append(seasonField, episodeField);

  const play = el("button", "play-button", "▶  Reproducir episodio");
  play.type = "button";
  play.addEventListener("click", () => {
    const old = container.querySelector(".player-section");
    if (old) old.remove();
    createPlayer(container, "tv", item.id, seasonSelect.value, episodeSelect.value,
      `${item.title} · T${seasonSelect.value} E${episodeSelect.value}`);
  });
  section.append(fields, play);
  container.appendChild(section);
}

document.querySelector(".brand").addEventListener("click", event => { event.preventDefault(); showHome(); });
document.querySelector(".nav-link[href=\"#main-content\"]").addEventListener("click", event => { event.preventDefault(); showHome(); });
document.getElementById("searchBtn").addEventListener("click", searchMovies);
document.getElementById("search").addEventListener("keydown", event => {
  if (event.key === "Enter") searchMovies();
});

document.querySelectorAll(".catalog-filter").forEach(button => {
  button.addEventListener("click", () => setFilter(button.dataset.filter));
});
document.querySelectorAll(".nav-link[data-filter]").forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();
    loadDiscoveryType(link.dataset.filter);
    document.getElementById("catalog-title").scrollIntoView({ behavior: "smooth" });
  });
});
modal.querySelectorAll("[data-close-modal]").forEach(node => node.addEventListener("click", closeModal));
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeModal();
});

loadDiscovery();
