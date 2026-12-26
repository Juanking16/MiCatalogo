const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { headers });
    }

    if (url.pathname === "/api/health") {
      return json({ status: "ok", app: "MiCatalogo" });
    }

    if (!env.TMDB_READ_TOKEN) {
      return json({ error: "Falta configurar TMDB_READ_TOKEN" }, 500);
    }

    let endpoint = "";

    if (url.pathname === "/api/buscar") {
      const q = url.searchParams.get("q");
      if (!q) return json({ error: "Falta el término de búsqueda" }, 400);
      endpoint = `search/multi?query=${encodeURIComponent(q)}&language=es-ES`;
    } else if (url.pathname === "/api/detalle") {
      const id = url.searchParams.get("id");
      const type = url.searchParams.get("type");

      if (!id || !["movie", "tv"].includes(type)) {
        return json({ error: "Parámetros incorrectos" }, 400);
      }

      endpoint = `${type}/${encodeURIComponent(id)}?language=es-ES&append_to_response=external_ids`;
    } else {
      return json({ error: "Ruta no encontrada" }, 404);
    }

    const response = await fetch(
      `https://api.themoviedb.org/3/${endpoint}`,
      {
        headers: {
          Authorization: `Bearer ${env.TMDB_READ_TOKEN}`
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return json({ error: "Error de TMDB" }, response.status);
    }

    if (url.pathname === "/api/buscar") {
      return json({
        results: (data.results || [])
          .filter(x => ["movie", "tv"].includes(x.media_type))
          .map(x => ({
            id: x.id,
            type: x.media_type,
            title: x.title || x.name,
            overview: x.overview,
            poster: x.poster_path
              ? `https://image.tmdb.org/t/p/w500${x.poster_path}`
              : null
          }))
      });
    }

    return json({
      id: data.id,
      imdb_id: data.external_ids?.imdb_id || null,
      type: url.searchParams.get("type"),
      title: data.title || data.name,
      overview: data.overview,
      poster: data.poster_path
        ? `https://image.tmdb.org/t/p/w500${data.poster_path}`
        : null,
      seasons: (data.seasons || [])
        .filter(s => s.season_number >= 1)
        .map(s => ({
          number: s.season_number,
          name: s.name,
          episodes: s.episode_count
        }))
    });
  }
};
