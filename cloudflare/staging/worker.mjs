const reply = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  }
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/_staging/probe" && request.method === "GET") {
      try {
        const ping = await env.DB.prepare("SELECT 1 AS ok").first();
        const migrations = await env.DB.prepare(
          "SELECT name FROM d1_migrations ORDER BY id"
        ).all();
        const tables = await env.DB.prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','user_credentials','devices','device_pairings','sessions','auth_attempts') ORDER BY name"
        ).all();

        return reply({
          worker: "micatalogo-staging",
          d1: ping?.ok === 1 ? "connected" : "unexpected",
          migrationCount: migrations.results?.length ?? 0,
          migrations: (migrations.results ?? []).map(row => row.name),
          authTablesFound: (tables.results ?? []).map(row => row.name)
        });
      } catch (error) {
        return reply({
          worker: "micatalogo-staging",
          d1: "error",
          error: String(error).slice(0, 200)
        }, 500);
      }
    }

    if (url.pathname === "/_staging/crypto-benchmark" && request.method === "POST") {
      const results = [];
      const encoder = new TextEncoder();
      const salt = encoder.encode("MiCatalogo-staging-test-salt");

      try {
        const key = await crypto.subtle.importKey(
          "raw",
          encoder.encode("test-only-password"),
          "PBKDF2",
          false,
          ["deriveBits"]
        );

        for (const iterations of [100000, 150000, 210000]) {
          const started = performance.now();
          await crypto.subtle.deriveBits({
            name: "PBKDF2",
            hash: "SHA-256",
            salt,
            iterations
          }, key, 256);

          results.push({
            iterations,
            elapsedMs: Number((performance.now() - started).toFixed(2))
          });
        }

        return reply({
          worker: "micatalogo-staging",
          algorithm: "PBKDF2-SHA-256",
          results
        });
      } catch (error) {
        return reply({
          worker: "micatalogo-staging",
          benchmarkError: String(error).slice(0, 200),
          completed: results
        }, 500);
      }
    }

    if (url.pathname === "/") {
      return reply({
        worker: "micatalogo-staging",
        status: "online",
        purpose: "temporary validation only"
      });
    }

    return reply({ error: "not_found" }, 404);
  }
};
