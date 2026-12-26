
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

const PROVIDERS = {
  facilitoplay: "FacilitoPlay (respaldo)",
  playlatinsrc: "PlayLatinSRC",
  unlimplay: "UnLimPlay"
};

function providerUrl(provider, tipo, id, temporada = 1, episodio = 1, imdbId = null) {
  const providerId = provider === "unlimplay" && imdbId ? imdbId : id;
  const encodedId = encodeURIComponent(providerId);

  if (provider === "facilitoplay") {
    return tipo === "tv"
      ? `https://facilitoplay.com/e/serie/${encodedId}/${temporada}/${episodio}`
      : `https://facilitoplay.com/e/pelicula/${encodedId}`;
  }

  if (provider === "unlimplay") {
    return tipo === "tv"
      ? `https://unlimplay.com/f/embed/tv/${encodedId}/${temporada}/${episodio}`
      : `https://unlimplay.com/f/embed/movie/${encodedId}`;
  }

  const color = "%239147ff";
  const options = "autoplay=1&lang=latino";

  // PlayLatinSRC acepta IDs numéricos de TMDB y los convierte a IMDb.
  return tipo === "tv"
    ? `${PLAYLATINSRC}/custom/serial/${encodedId}/${temporada}/${episodio}?color=${color}&${options}`
    : `${PLAYLATINSRC}/custom/movie/${encodedId}?color=${color}&${options}`;
}

function crearReproductor(contenedor, tipo, id, temporada, episodio, titulo, imdbId = null) {
  const oldPlayer = contenedor.querySelector(".player-section");
  if (oldPlayer) oldPlayer.remove();

  const player = crearElemento("div", "player-section");
  const heading = crearElemento("h3", "", "▶ " + titulo);

  const providerControls = crearElemento("div", "provider-controls");
  const providerLabel = crearElemento("label", "", "Reproductor");
  const providerSelect = document.createElement("select");
  providerSelect.setAttribute("aria-label", "Seleccionar reproductor");

  Object.entries(PROVIDERS).forEach(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    providerSelect.appendChild(option);
  });

  // PlayLatinSRC queda como opción inicial; FacilitoPlay se conserva como respaldo.
  providerSelect.value = "playlatinsrc";

  const frameBox = crearElemento("div", "player-frame");
  const iframe = document.createElement("iframe");

  iframe.title = titulo;
  iframe.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
  iframe.allowFullscreen = true;
  // En WebView, lazy puede dejar el iframe sin iniciar al abrir el reproductor.
  iframe.loading = "eager";

  providerControls.append(providerLabel, providerSelect);
  frameBox.appendChild(iframe);

  const close = crearElemento("button", "player-close", "✕ Cerrar reproductor");

  close.onclick = () => {
    iframe.src = "about:blank";
    player.remove();
  };

  player.append(heading, providerControls, frameBox, close);
  contenedor.appendChild(player);

  // UnLimPlay se reproduce en navegador externo porque su iframe queda negro en WebView.
  const externalControls = crearElemento("div", "player-diagnostic");
  externalControls.style.cssText = "padding:8px;";
  const externalMessage = crearElemento("p", "", "UnLimPlay se abrirá en el navegador para reproducir el contenido.");
  const openExternal = crearElemento("button", "play-button", "▶ Abrir UnLimPlay");
  let externalUrl = "";
  openExternal.onclick = () => {
    if (externalUrl) window.open(externalUrl, "_system");
  };
  externalControls.append(externalMessage, openExternal);
  player.insertBefore(externalControls, close);

  // Los demás proveedores siguen reproduciéndose dentro de MiCatalogo.
  function cargarProveedor() {
    const isExternal = providerSelect.value === "unlimplay";
    const url = providerUrl(
      providerSelect.value, tipo, id, temporada, episodio, imdbId
    );

    externalUrl = isExternal ? url : "";
    frameBox.style.display = isExternal ? "none" : "block";
    externalControls.style.display = isExternal ? "block" : "none";
    iframe.src = isExternal ? "about:blank" : url;
  }

  providerSelect.addEventListener("change", cargarProveedor);
  cargarProveedor();

  player.scrollIntoView({ behavior: "smooth", block: "start" });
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
      item.imdb_id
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
