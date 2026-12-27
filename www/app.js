
const API = window.APP_CONFIG.API_BASE_URL.replace(/\/$/, "");
const PLAYLATINSRC = "https://playlatinsrc.co";

const results = document.getElementById("results");
const message = document.getElementById("message");
const details = document.getElementById("details");

function crearElemento(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function crearReproductor(contenedor, tipo, id, temporada, episodio, titulo, imdbId, seasons = []) {
  const previous = document.querySelector(".player-overlay");
  if (previous) previous.remove();

  const player = crearElemento("section", "player-overlay");
  player.setAttribute("role", "dialog");
  player.setAttribute("aria-modal", "true");
  player.setAttribute("aria-label", "Reproductor");

  const topbar = crearElemento("div", "player-topbar");
  const headingWrap = crearElemento("div", "player-heading");
  const eyebrow = crearElemento("span", "player-eyebrow", tipo === "tv" ? "REPRODUCIENDO SERIE" : "REPRODUCIENDO PELÍCULA");
  const heading = crearElemento("h2", "player-title", titulo);
  headingWrap.append(eyebrow, heading);

  const close = crearElemento("button", "player-close", "✕");
  close.type = "button";
  close.setAttribute("aria-label", "Cerrar reproductor");

  const frameBox = crearElemento("div", "player-frame");
  const iframe = document.createElement("iframe");
  iframe.title = titulo;
  iframe.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
  iframe.allowFullscreen = true;
  iframe.loading = "eager";

  function cargarContenido(season, episode) {
    const label = tipo === "tv" ? `${tituloBase} · T${season} E${episode}` : tituloBase;
    heading.textContent = label;
    iframe.title = label;
    iframe.src = tipo === "tv"
      ? `${PLAYLATINSRC}/custom/serial/${encodeURIComponent(id)}/${season}/${episode}?color=%239147ff&autoplay=1&lang=latino`
      : `${PLAYLATINSRC}/custom/movie/${encodeURIComponent(id)}?color=%239147ff&autoplay=1&lang=latino`;
  }

  const tituloBase = tipo === "tv" ? (titulo.split(" - T")[0] || titulo) : titulo;
  let seasonSelect;
  let episodeSelect;
  let episodeBar;

  if (tipo === "tv" && seasons.length) {
    episodeBar = crearElemento("div", "player-episode-controls");
    const seasonGroup = crearElemento("label", "player-select-group");
    seasonGroup.appendChild(crearElemento("span", "", "Temporada"));
    seasonSelect = document.createElement("select");
    seasonSelect.setAttribute("aria-label", "Temporada");
    seasons.forEach(season => {
      const option = document.createElement("option");
      option.value = season.number;
      option.textContent = season.name || `Temporada ${season.number}`;
      seasonSelect.appendChild(option);
    });
    seasonGroup.appendChild(seasonSelect);

    const episodeGroup = crearElemento("label", "player-select-group");
    episodeGroup.appendChild(crearElemento("span", "", "Episodio"));
    episodeSelect = document.createElement("select");
    episodeSelect.setAttribute("aria-label", "Episodio");
    episodeGroup.appendChild(episodeSelect);

    function fillEpisodes(selectedEpisode = 1) {
      episodeSelect.innerHTML = "";
      const selectedSeason = seasons.find(s => String(s.number) === seasonSelect.value);
      const count = Number(selectedSeason?.episodes || 0);
      const total = Math.max(1, count);
      for (let n = 1; n <= total; n++) {
        const option = document.createElement("option");
        option.value = String(n);
        option.textContent = `Episodio ${n}`;
        episodeSelect.appendChild(option);
      }
      episodeSelect.value = String(Math.min(Number(selectedEpisode) || 1, total));
    }

    seasonSelect.value = String(temporada);
    fillEpisodes(episodio);
    seasonSelect.addEventListener("change", () => {
      fillEpisodes(1);
      cargarContenido(seasonSelect.value, episodeSelect.value);
    });
    episodeSelect.addEventListener("change", () => {
      cargarContenido(seasonSelect.value, episodeSelect.value);
    });
    episodeBar.append(seasonGroup, episodeGroup);
  }

  frameBox.appendChild(iframe);
  const playerBody = crearElemento("div", "player-body");
  if (episodeBar) playerBody.appendChild(episodeBar);
  playerBody.appendChild(frameBox);
  topbar.append(headingWrap, close);
  player.append(topbar, playerBody);

  function cerrar() {
    iframe.src = "about:blank";
    player.remove();
    document.body.classList.remove("player-open");
    document.removeEventListener("keydown", onKeyDown);
  }
  function onKeyDown(event) {
    if (event.key === "Escape") cerrar();
  }
  close.addEventListener("click", cerrar);
  document.addEventListener("keydown", onKeyDown);

  document.body.appendChild(player);
  document.body.classList.add("player-open");
  cargarContenido(temporada, episodio);
  close.focus();
}

function crearTarjeta(item) {
  const card = crearElemento("article", "movie");

  const img = document.createElement("img");
  img.src = item.poster || "";
  img.alt = item.title || "Póster";
  img.loading = "lazy";

  img.onerror = () => {
    img.style.visibility = "hidden";
  };

  const type = crearElemento(
    "p",
    "movie-type",
    item.type === "tv" ? "SERIE" : "PELÍCULA"
  );

  const title = crearElemento("h3", "", item.title);

  const button = crearElemento("button", "", "Ver detalles");

  button.onclick = () => showDetails(item.id, item.type);

  card.append(img, type, title, button);

  return card;
}

async function searchMovies() {
  const query = document.getElementById("search").value.trim();

  if (query.length < 2) {
    message.textContent = "Escribe al menos 2 caracteres.";
    return;
  }

  message.textContent = "Buscando contenido...";
  results.innerHTML = "";
  details.innerHTML = "";

  try {
    const response = await fetch(
      `${API}/api/buscar?q=${encodeURIComponent(query)}`
    );

    if (!response.ok) throw new Error("Error de búsqueda");

    const data = await response.json();

    if (!data.results || !data.results.length) {
      message.textContent = "No encontramos resultados. Intenta con otro título.";
      return;
    }

    message.textContent = `${data.results.length} resultados encontrados`;

    const fragment = document.createDocumentFragment();

    data.results.forEach(item => {
      fragment.appendChild(crearTarjeta(item));
    });

    results.appendChild(fragment);

  } catch (error) {
    message.textContent = "No se pudo conectar. Comprueba tu conexión a internet.";
  }
}

async function showDetails(id, type) {
  details.innerHTML = "";
  details.textContent = "Cargando información...";

  try {
    const response = await fetch(
      `${API}/api/detalle?id=${encodeURIComponent(id)}&type=${type}`
    );

    if (!response.ok) throw new Error("Error al cargar detalles");

    const item = await response.json();

    details.innerHTML = "";

    const poster = document.createElement("img");
    poster.className = "detail-poster";
    poster.src = item.poster || "";
    poster.alt = item.title || "Póster";

    const info = crearElemento("div", "detail-info");

    const category = crearElemento(
      "span",
      "movie-type",
      type === "tv" ? "SERIE" : "PELÍCULA"
    );

    const title = crearElemento("h2", "", item.title);

    const overview = crearElemento(
      "p",
      "description",
      item.overview || "No hay descripción disponible."
    );

    info.append(category, title, overview);

    details.append(poster, info);

    if (type === "movie") {
      const play = crearElemento(
        "button",
        "play-button",
        "▶ Reproducir película"
      );

      play.onclick = () => {
        crearReproductor(
          details,
          "movie",
          id,
          1,
          1,
          item.title,
          item.imdb_id
        );
      };

      info.appendChild(play);
    }

    if (type === "tv") {
      crearControlesSerie(details, item);
    }

    details.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } catch (error) {
    details.textContent = "No se pudieron cargar los detalles. Intenta nuevamente.";
  }
}

function crearControlesSerie(contenedor, item) {
  const seasons = item.seasons || [];

  if (!seasons.length) {
    contenedor.appendChild(
      crearElemento("p", "", "No hay temporadas disponibles.")
    );
    return;
  }

  const section = crearElemento("div", "series-controls");

  const heading = crearElemento("h3", "", "Selecciona tu episodio");

  const seasonLabel = crearElemento("label", "", "Temporada");

  const seasonSelect = document.createElement("select");

  const episodeLabel = crearElemento("label", "", "Episodio");

  const episodeSelect = document.createElement("select");

  const play = crearElemento(
    "button",
    "play-button",
    "▶ Reproducir episodio"
  );

  seasons.forEach(season => {
    const option = document.createElement("option");

    option.value = season.number;
    option.textContent = season.name || `Temporada ${season.number}`;

    seasonSelect.appendChild(option);
  });

  function cargarEpisodios() {
    episodeSelect.innerHTML = "";

    const selectedSeason = seasons.find(
      season => String(season.number) === seasonSelect.value
    );

    const count = selectedSeason?.episodes || 0;

    if (count === 0) {
      const option = document.createElement("option");
      option.value = "1";
      option.textContent = "Episodio 1";
      episodeSelect.appendChild(option);
      return;
    }

    for (let i = 1; i <= count; i++) {
      const option = document.createElement("option");

      option.value = i;
      option.textContent = `Episodio ${i}`;

      episodeSelect.appendChild(option);
    }
  }

  seasonSelect.addEventListener("change", cargarEpisodios);

  cargarEpisodios();

  play.onclick = () => {
    crearReproductor(
      contenedor,
      "tv",
      item.id,
      seasonSelect.value,
      episodeSelect.value,
      `${item.title} - T${seasonSelect.value} E${episodeSelect.value}`,
      item.imdb_id,
      seasons
    );
  };

  section.append(
    heading,
    seasonLabel,
    seasonSelect,
    episodeLabel,
    episodeSelect,
    play
  );

  contenedor.appendChild(section);
}

document.getElementById("searchBtn")
  .addEventListener("click", searchMovies);

document.getElementById("search")
  .addEventListener("keydown", event => {
    if (event.key === "Enter") searchMovies();
  });
