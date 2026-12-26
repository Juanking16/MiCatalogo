
const API = window.APP_CONFIG.API_BASE_URL.replace(/\/$/, "");
const GeckoPlayer = window.Capacitor?.registerPlugin
  ? window.Capacitor.registerPlugin("GeckoPlayer")
  : window.Capacitor?.Plugins?.GeckoPlayer;
const results = document.getElementById("results");
const message = document.getElementById("message");
const details = document.getElementById("details");

function crearElemento(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function crearReproductor(contenedor, tipo, id, temporada, episodio, titulo, imdbId) {
  const oldPlayer = contenedor.querySelector(".player-section");
  if (oldPlayer) oldPlayer.remove();
  const player = crearElemento("div", "player-section");
  const heading = crearElemento("h3", "", "▶ " + titulo);
  const status = crearElemento("p", "player-status", "Selecciona un proveedor.");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const providerTitle = titulo.replace(/\s+- T\d+ E\d+$/, "");
  const item = { id, title: providerTitle, imdb_id: imdbId || null };
  const controls = crearElemento("div", "provider-controls");
  const providerLabel = crearElemento("label", "", "Proveedor");
  const providerSelect = document.createElement("select");
  providerSelect.setAttribute("aria-label", "Seleccionar proveedor");
  const providers = window.MiCatalogoProviders?.list || [];
  providers.forEach(provider => {
    const option = document.createElement("option");
    option.value = provider.value;
    option.textContent = provider.label;
    if (provider.value === "playlatinsrc" && !item.imdb_id) option.disabled = true;
    providerSelect.appendChild(option);
  });
  const languageLabel = crearElemento("label", "", "Idioma");
  const languageSelect = document.createElement("select");
  languageSelect.setAttribute("aria-label", "Idioma del reproductor");
  [["latino","Español latino"],["castellano","Castellano"],["subtitulado","Subtitulado"]].forEach(([value,label]) => {
    const option = document.createElement("option");
    option.value = value; option.textContent = label; languageSelect.appendChild(option);
  });
  const frameBox = crearElemento("div", "player-frame");
  const iframe = document.createElement("iframe");
  iframe.title = titulo;
  iframe.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
  iframe.setAttribute("playsinline", "");
  iframe.allowFullscreen = true;
  iframe.loading = "eager";
  function currentUrl() {
    return window.MiCatalogoProviders.buildUrl(providerSelect.value, item, tipo, temporada, episodio, languageSelect.value);
  }
  function cargarProveedor() {
    try {
      iframe.src = currentUrl();
      const showLanguage = providerSelect.value === "playlatinsrc";
      languageLabel.hidden = !showLanguage; languageSelect.hidden = !showLanguage;
      status.textContent = showLanguage
        ? "PlayLatinSRC: elige idioma y servidor en el reproductor."
        : "La página del proveedor permite elegir título, idioma y servidor.";
    } catch (error) { iframe.src = "about:blank"; status.textContent = error.message || "No se pudo preparar el proveedor."; }
  }
  providerSelect.addEventListener("change", cargarProveedor);
  languageSelect.addEventListener("change", cargarProveedor);
  const openGecko = crearElemento("button", "play-button", "▶ Reproducir con GeckoView");
  openGecko.type = "button";
  openGecko.onclick = async () => {
    let url;
    try { url = currentUrl(); } catch (error) { status.textContent = error.message; return; }
    const plugin = GeckoPlayer || window.Capacitor?.Plugins?.GeckoPlayer;
    const available = window.Capacitor?.isPluginAvailable?.("GeckoPlayer");
    if (!plugin || typeof plugin.open !== "function" || available === false) {
      status.textContent = "GeckoView no está instalado en este APK. Usa el reproductor integrado de abajo.";
      frameBox.scrollIntoView({ behavior: "smooth", block: "center" }); return;
    }
    openGecko.disabled = true; status.textContent = "Abriendo motor GeckoView...";
    try { await plugin.open({ url, title: titulo }); status.textContent = "Reproductor abierto dentro de MiCatalogo."; }
    catch (error) { status.textContent = "No se pudo abrir GeckoView: " + (error?.message || "error nativo"); }
    finally { openGecko.disabled = false; }
  };
  iframe.addEventListener("load", () => {
    if (iframe.src !== "about:blank") status.textContent = "Página cargada; la reproducción depende del proveedor externo.";
  });
  const close = crearElemento("button", "player-close", "✕ Cerrar reproductor");
  close.type = "button"; close.onclick = () => { iframe.src = "about:blank"; player.remove(); };
  controls.append(providerLabel, providerSelect, languageLabel, languageSelect);
  frameBox.appendChild(iframe);
  player.append(heading, status, controls, openGecko, frameBox, close);
  contenedor.appendChild(player);
  if (providers.length) providerSelect.value = item.imdb_id ? "playlatinsrc" : "facilitoplay";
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
      item.title + " - T" + seasonSelect.value + " E" + episodeSelect.value,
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
