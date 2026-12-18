import { scrypt } from "node:crypto";

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "Content-Type"
};

const reply = (data, status = 200, cacheSeconds = 0) => new Response(JSON.stringify(data), {
  status,
  headers: {
    ...corsHeaders,
    "content-type": "application/json; charset=utf-8",
    "cache-control": cacheSeconds ? `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}` : "no-store"
  }
});

const runScrypt = (password, salt, options) => new Promise((resolve, reject) => {
  scrypt(password, salt, 32, options, (error, derivedKey) => {
    if (error) reject(error);
    else resolve(derivedKey);
  });
});

const SCRYPT_PROFILES = Object.freeze({
  "experimental-8MiB": { N: 8192, r: 8, p: 1 },
  "owasp-8MiB": { N: 8192, r: 8, p: 10 },
  "experimental-4MiB": { N: 4096, r: 8, p: 1 },
  "experimental-2MiB": { N: 2048, r: 8, p: 1 },
  "baseline-16MiB": { N: 16384, r: 8, p: 1 },
  "owasp-16MiB": { N: 16384, r: 8, p: 5 },
  "baseline-32MiB": { N: 32768, r: 8, p: 1 },
  "owasp-32MiB": { N: 32768, r: 8, p: 3 }
});

const imageUrl = path => path ? `https://image.tmdb.org/t/p/w500${path}` : null;
const normalize = (item, type) => ({
  id: item.id,
  type,
  title: item.title || item.name || "Sin título",
  overview: item.overview || "",
  poster: imageUrl(item.poster_path),
  backdrop: imageUrl(item.backdrop_path),
  year: (item.release_date || item.first_air_date || "").slice(0, 4),
  rating: Number.isFinite(item.vote_average) ? Number(item.vote_average.toFixed(1)) : null
});

async function tmdb(path, env) {
  if (!env.TMDB_READ_TOKEN) throw new Error("TMDB_READ_TOKEN_MISSING");
  const response = await fetch(`https://api.themoviedb.org/3/${path}`, {
    headers: { Authorization: `Bearer ${env.TMDB_READ_TOKEN}` }
  });
  if (!response.ok) throw new Error(`TMDB_UPSTREAM_${response.status}`);
  return response.json();
}

function safePage(value) {
  const page = Number.parseInt(value || "1", 10);
  return Number.isFinite(page) ? Math.min(20, Math.max(1, page)) : 1;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

    if (url.pathname === "/_staging/probe" && request.method === "GET") {
      try {
        const ping = await env.DB.prepare("SELECT 1 AS ok").first();
        const migrations = await env.DB.prepare("SELECT name FROM d1_migrations ORDER BY id").all();
        const tables = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','user_credentials','devices','device_pairings','sessions','auth_attempts','device_adaptive_profiles') ORDER BY name").all();
        return reply({
          worker: "micatalogo-staging",
          d1: ping?.ok === 1 ? "connected" : "unexpected",
          migrationCount: migrations.results?.length ?? 0,
          migrations: (migrations.results ?? []).map(row => row.name),
          authTablesFound: (tables.results ?? []).map(row => row.name),
          adaptiveProfilesReady: (tables.results ?? []).some(row => row.name === "device_adaptive_profiles")
        });
      } catch (error) {
        return reply({ worker: "micatalogo-staging", d1: "error", error: String(error).slice(0, 200) }, 500);
      }
    }

    if (url.pathname === "/_staging/crypto-benchmark" && request.method === "POST") {
      const results = [];
      const encoder = new TextEncoder();
      const salt = encoder.encode("MiCatalogo-staging-test-salt");
      try {
        for (const iterations of [100000, 150000, 210000]) {
          const started = performance.now();
          const key = await crypto.subtle.importKey("raw", encoder.encode("test-only-password"), "PBKDF2", false, ["deriveBits"]);
          await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
          results.push({ iterations, elapsedMs: Number((performance.now() - started).toFixed(2)) });
        }
        return reply({ worker: "micatalogo-staging", algorithm: "PBKDF2-SHA-256", results });
      } catch (error) {
        return reply({ worker: "micatalogo-staging", benchmarkError: String(error).slice(0, 200), completed: results }, 500);
      }
    }

    if (url.pathname === "/_staging/scrypt-benchmark" && request.method === "POST") {
      const profile = url.searchParams.get("profile");
      const config = SCRYPT_PROFILES[profile];
      if (!config) return reply({ error: "invalid_profile", allowedProfiles: Object.keys(SCRYPT_PROFILES) }, 400);
      const options = { ...config, maxmem: 64 * 1024 * 1024 };
      const requestId = request.headers.get("cf-ray") ?? crypto.randomUUID();
      const started = performance.now();
      const timing = () => {
        const elapsedMs = performance.now() - started;
        return {
          elapsedMs: Number(elapsedMs.toFixed(3)),
          elapsedUs: Number((elapsedMs * 1000).toFixed(1)),
          timingMetric: "wall_clock_elapsed",
          cpuTimeMs: null,
          timingNote: "Elapsed wall-clock time, not Worker CPU time."
        };
      };
      try {
        const key = await runScrypt("test-only-password", "MiCatalogo-staging-test-salt", options);
        return reply({
          worker: "micatalogo-staging", algorithm: "scrypt",
          purpose: "single-derivation benchmark; ephemeral test inputs; no credentials or results stored",
          requestId, profile, N: config.N, r: config.r, p: config.p,
          estimatedMemoryMiB: Math.round((128 * config.N * config.r) / (1024 * 1024)),
          ...timing(), outputBytes: key.byteLength, derivations: 1, status: "ok"
        });
      } catch (error) {
        return reply({
          worker: "micatalogo-staging", algorithm: "scrypt", requestId, profile,
          N: config.N, r: config.r, p: config.p, ...timing(), derivations: 1,
          status: "error", error: String(error).slice(0, 200)
        }, 500);
      }
    }

    try {
      if (url.pathname === "/api/health") {
        return reply({ status: "ok", app: "MiCatalogo", environment: "staging" }, 200, 30);
      }

      if (url.pathname === "/api/catalogo" && request.method === "GET") {
        const type = url.searchParams.get("type") || "movie";
        const category = url.searchParams.get("category") || "trending";
        const page = safePage(url.searchParams.get("page"));
        if (!["movie", "tv"].includes(type)) return reply({ error: "invalid_type" }, 400);
        const endpoints = {
          trending: `trending/${type}/week?language=es-ES&page=${page}`,
          popular: `${type}/popular?language=es-ES&page=${page}`,
          top_rated: `${type}/top_rated?language=es-ES&page=${page}`
        };
        let endpoint = endpoints[category];
        if (category === "genre") {
          const genre = Number.parseInt(url.searchParams.get("genre") || "", 10);
          if (!Number.isInteger(genre) || genre <= 0) return reply({ error: "invalid_genre" }, 400);
          endpoint = `discover/${type}?language=es-ES&sort_by=popularity.desc&with_genres=${genre}&page=${page}`;
        }
        if (!endpoint) return reply({ error: "invalid_category" }, 400);
        const data = await tmdb(endpoint, env);
        return reply({
          page: data.page || page,
          totalPages: Math.min(data.total_pages || 1, 500),
          results: (data.results || []).map(item => normalize(item, type))
        }, 200, 300);
      }

      if (url.pathname === "/api/generos" && request.method === "GET") {
        const type = url.searchParams.get("type") || "movie";
        if (!["movie", "tv"].includes(type)) return reply({ error: "invalid_type" }, 400);
        const data = await tmdb(`genre/${type}/list?language=es-ES`, env);
        return reply({ genres: data.genres || [] }, 200, 86400);
      }

      if (url.pathname === "/api/buscar" && request.method === "GET") {
        const q = url.searchParams.get("q")?.trim();
        if (!q) return reply({ error: "missing_query" }, 400);
        const data = await tmdb(`search/multi?query=${encodeURIComponent(q)}&language=es-ES&page=1`, env);
        return reply({
          results: (data.results || [])
            .filter(item => ["movie", "tv"].includes(item.media_type))
            .map(item => normalize(item, item.media_type))
        }, 200, 60);
      }

      if (url.pathname === "/api/detalle" && request.method === "GET") {
        const id = url.searchParams.get("id");
        const type = url.searchParams.get("type");
        if (!id || !/^\\d+$/.test(id) || !["movie", "tv"].includes(type)) return reply({ error: "invalid_parameters" }, 400);
        const data = await tmdb(`${type}/${id}?language=es-ES`, env);
        return reply({
          ...normalize(data, type),
          seasons: (data.seasons || []).filter(season => season.season_number >= 1)
            .map(season => ({ number: season.season_number, name: season.name, episodes: season.episode_count }))
        }, 200, 600);
      }

      if (url.pathname === "/") return reply({ worker: "micatalogo-staging", status: "online" }, 200, 30);
      return reply({ error: "not_found" }, 404);
    } catch (error) {
      const reason = String(error);
      if (reason.includes("TMDB_READ_TOKEN_MISSING")) {
        return reply({ error: "tmdb_not_configured", message: "Configura TMDB_READ_TOKEN como secret en el Worker de staging." }, 503);
      }
      const status = reason.match(/TMDB_UPSTREAM_(\\d+)/)?.[1];
      return reply({ error: "catalog_service_error", upstreamStatus: status ? Number(status) : null }, status ? 502 : 500);
    }
  }
};
