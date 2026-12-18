const API = window.APP_CONFIG.API_BASE_URL.replace(/\/$/, "");
const results = document.getElementById("results");
const message = document.getElementById("message");
const details = document.getElementById("details");

async function searchMovies() {
  const query = document.getElementById("search").value.trim();
  if (!query) return;

  if (!API) {
    message.textContent = "La aplicación está creada. Falta configurar el servidor de Cloudflare.";
    return;
  }

  message.textContent = "Buscando...";
  results.innerHTML = "";
  details.innerHTML = "";

  try {
    const response = await fetch(`${API}/api/buscar?q=${encodeURIComponent(query)}`);
    if (!response.ok) throw new Error("Error de búsqueda");
    const data = await response.json();

    if (!data.results?.length) {
      message.textContent = "No encontramos resultados.";
      return;
    }

    message.textContent = "Resultados";
    data.results.forEach(item => {
      const card = document.createElement("article");
      card.className = "movie";

      const img = document.createElement("img");
      img.src = item.poster || "";
      img.alt = item.title;
      img.loading = "lazy";

      const title = document.createElement("h3");
      title.textContent = item.title;

      const button = document.createElement("button");
      button.textContent = "Ver detalles";
      button.onclick = () => showDetails(item.id, item.type);

      card.append(img, title, button);
      results.append(card);
    });
  } catch {
    message.textContent = "No se pudo conectar con el servidor.";
  }
}

async function showDetails(id, type) {
  details.textContent = "Cargando detalles...";
  try {
    const response = await fetch(`${API}/api/detalle?id=${id}&type=${type}`);
    if (!response.ok) throw new Error();
    const item = await response.json();

    details.innerHTML = "";
    const title = document.createElement("h2");
    title.textContent = item.title;

    const overview = document.createElement("p");
    overview.textContent = item.overview || "Sin descripción disponible.";

    details.append(title, overview);
  } catch {
    details.textContent = "No se pudieron cargar los detalles.";
  }
}

document.getElementById("searchBtn").addEventListener("click", searchMovies);
document.getElementById("search").addEventListener("keydown", event => {
  if (event.key === "Enter") searchMovies();
});
