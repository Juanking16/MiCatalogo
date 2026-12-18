const API = window.APP_CONFIG.API_BASE_URL.replace(/\/$/, "");
const FACILITOPLAY = "https://facilitoplay.com";

const results = document.getElementById("results");
const message = document.getElementById("message");
const details = document.getElementById("details");

function crearElemento(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function facilitoplayUrl(tipo, id, temporada = 1, episodio = 1) {
  return tipo === "tv"
    ? `${FACILITOPLAY}/e/serie/${id}/${temporada}/${episodio}`
    : `${FACILITOPLAY}/e/pelicula/${id}`;
}

function crearReproductor(contenedor, tipo, id, temporada, episodio, titulo) {
  const player = crearElemento("div", "player-section");
  const heading = crearElemento("h3", "", "Reproduciendo: " + titulo);

  const frameBox = crearElemento("div", "player-frame");
  const iframe = document.createElement("iframe");

  iframe.src = facilitoplayUrl(tipo, id, temporada, episodio);
  iframe.title = titulo;
  iframe.allow = "autoplay; fullscreen; picture-in-picture";
  iframe.allowFullscreen = true;
  iframe.referrerPolicy = "strict-origin-when-cross-origin";

  frameBox.appendChild(iframe);

  const close = crearElemento("button", "player-close", "Cerrar reproductor");
  close.onclick = () => {
    iframe.src = "about:blank";
    player.remove();
  };

  player.append(heading, frameBox, close);
  contenedor.appendChild(player);

  player.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function searchMovies() {
  const query = document.getElementById("search").value.trim();
  if (query.length < 2) {
    message.textContent = "Escribe al menos 2 caracteres.";
    return;
  }

  message.textContent = "Buscando películas y series...";
  results.innerHTML = "";
  details.innerHTML = "";

  try {
    const response = await fetch(
      `${API}/api/buscar?q=${encodeURIComponent(query)}`
    );

    if (!response.ok) throw new Error();

    const data = await response.json();

    if (!data.results?.length) {
      message.textContent = "No encontramos resultados.";
      return;
    }

    message.textContent = `${data.results.length} resultados encontrados`;

    data.results.forEach(item => {
      const card = crearElemento("article", "movie");

      const img = document.createElement("img");
      img.src = item.poster || "";
      img.alt = item.title;
      img.loading = "lazy";

      const title = crearElemento("h3", "", item.title);
      const type = crearElemento(
        "p",
        "movie-type",
        item.type === "tv" ? "SERIE" : "PELÍCULA"
      );

      const button = crearElemento("button", "", "Ver detalles");
      button.onclick = () => showDetails(item.id, item.type);

      card.append(img, type, title, button);
      results.appendChild(card);
    });
  } catch {
    message.textContent = "No se pudo conectar con el servidor.";
  }
}

async function showDetails(id, type) {
  details.innerHTML = "";
  details.textContent = "Cargando información...";

  try {
    const response = await fetch(
      `${API}/api/detalle?id=${encodeURIComponent(id)}&type=${type}`
    );

    if (!response.ok) throw new Error();

    const item = await response.json();

    details.innerHTML = "";

    const title = crearElemento("h2", "", item.title);
    const overview = crearElemento(
      "p",
      "description",
      item.overview || "Sin descripción disponible."
    );

    details.append(title, overview);

    if (type === "movie") {
      const play = crearElemento("button", "play-button", "▶ Reproducir película");

      play.onclick = () => {
        const oldPlayer = details.querySelector(".player-section");
        if (oldPlayer) oldPlayer.remove();

        crearReproductor(details, "movie", id, 1, 1, item.title);
      };

      details.appendChild(play);
    }

    if (type === "tv") {
      crearControlesSerie(details, item);
    }

    details.scrollIntoView({ behavior: "smooth", block: "start" });

  } catch {
    details.textContent = "No se pudieron cargar los detalles.";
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

  const play = crearElemento("button", "play-button", "▶ Reproducir episodio");

  function cargarEpisodios() {
    episodeSelect.innerHTML = "";

    const selectedSeason = seasons.find(
      s => String(s.number) === seasonSelect.value
    );

    const count = selectedSeason?.episodes || 0;

    for (let i = 1; i <= count; i++) {
      const option = document.createElement("option");
      option.value = i;
      option.textContent = `Episodio ${i}`;
      episodeSelect.appendChild(option);
    }

    if (count === 0) {
      const option = document.createElement("option");
      option.value = "1";
      option.textContent = "Episodio 1";
      episodeSelect.appendChild(option);
    }
  }

  seasons.forEach(season => {
    const option = document.createElement("option");
    option.value = season.number;
    option.textContent = season.name || `Temporada ${season.number}`;
    seasonSelect.appendChild(option);
  });

  seasonSelect.addEventListener("change", cargarEpisodios);
  cargarEpisodios();

  play.onclick = () => {
    const oldPlayer = contenedor.querySelector(".player-section");
    if (oldPlayer) oldPlayer.remove();

    crearReproductor(
      contenedor,
      "tv",
      item.id,
      seasonSelect.value,
      episodeSelect.value,
      `${item.title} - T${seasonSelect.value} E${episodeSelect.value}`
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
