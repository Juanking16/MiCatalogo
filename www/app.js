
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
  const oldPlayer = contenedor.querySelector(".player-section");
  if (oldPlayer) {
    oldPlayer._facilitoCleanup?.();
    oldPlayer.remove();
  }

  const player = crearElemento("div", "player-section");
  const heading = crearElemento("h3", "", "▶ " + titulo);

  const status = crearElemento(
    "p",
    "player-status",
    "Conectando con FacilitoPlay..."
  );
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const frameBox = crearElemento("div", "player-frame");
  const iframe = document.createElement("iframe");

  iframe.src = facilitoplayUrl(tipo, id, temporada, episodio);
  iframe.title = titulo;
  iframe.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
  iframe.setAttribute("playsinline", "");
  iframe.setAttribute("webkit-playsinline", "");
  iframe.allowFullscreen = true;
  iframe.loading = "eager";

  // El evento load solo confirma la navegación del iframe, no que el vídeo reproduzca.
  iframe.addEventListener("load", () => {
    status.textContent = "Reproductor cargado; esperando respuesta del servidor...";
  });

  // Aceptar únicamente mensajes del iframe de FacilitoPlay y de su origen exacto.
  function recibirEventoFacilitoPlay(event) {
    if (event.source !== iframe.contentWindow) return;
    if (event.origin !== new URL(iframe.src).origin) return;

    const data = event.data;
    if (!data || typeof data !== "object" || data.source !== "facilitoplay") return;

    const tiempo = segundos => {
      if (!Number.isFinite(Number(segundos))) return null;
      const total = Math.max(0, Math.floor(Number(segundos)));
      return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
    };

    switch (data.event) {
      case "ready":
        status.textContent = "FacilitoPlay encontró servidores; cargando vídeo...";
        break;
      case "play":
        status.textContent = "Reproduciendo vídeo.";
        break;
      case "pause":
        status.textContent = "Vídeo pausado.";
        break;
      case "time": {
        const actual = tiempo(data.currentTime);
        const duracion = tiempo(data.duration);
        status.textContent = actual && duracion
          ? `Reproduciendo · ${actual} / ${duracion}`
          : "Reproduciendo vídeo.";
        break;
      }
      case "ended":
        status.textContent = "Vídeo finalizado.";
        break;
      case "unavailable":
        status.textContent = data.reason === "retirado"
          ? "Contenido retirado."
          : "Este título no tiene servidores disponibles.";
        break;
      case "error":
        status.textContent = data.reason === "sin-servidores-que-funcionen"
          ? "Ningún servidor funcionó en el idioma seleccionado."
          : "FacilitoPlay informó un error de reproducción.";
        break;
    }
  }

  window.addEventListener("message", recibirEventoFacilitoPlay);
  player._facilitoCleanup = () => {
    window.removeEventListener("message", recibirEventoFacilitoPlay);
  };

  frameBox.appendChild(iframe);

  const geckoButton = crearElemento("button", "play-button", "Abrir con motor alternativo (GeckoView)");
  geckoButton.type = "button";
  geckoButton.onclick = async () => {
    const gecko = window.Capacitor?.Plugins?.GeckoPlayer;
    if (!gecko || typeof gecko.open !== "function") {
      status.textContent = "GeckoView solo está disponible en el APK Android actualizado."; return;
    }
    geckoButton.disabled = true;
    status.textContent = "Abriendo motor GeckoView...";
    try {
      await gecko.open({ url: iframe.src, title: titulo });
      status.textContent = "Reproductor abierto en GeckoView."; 
    } catch (error) {
      status.textContent = "No se pudo abrir GeckoView: " + (error?.message || "error nativo");
      geckoButton.disabled = false;
    }
  };

  const close = crearElemento("button", "player-close", "✕ Cerrar reproductor");

  close.onclick = () => {
    player._facilitoCleanup();
    iframe.src = "about:blank";
    player.remove();
  };

  player.append(heading, status, frameBox, geckoButton, close);
  contenedor.appendChild(player);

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
          item.title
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
