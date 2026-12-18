import { scrypt } from "node:crypto";

const reply = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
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
          "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','user_credentials','devices','device_pairings','sessions','auth_attempts','device_adaptive_profiles') ORDER BY name"
        ).all();

        return reply({
          worker: "micatalogo-staging",
          d1: ping?.ok === 1 ? "connected" : "unexpected",
          migrationCount: migrations.results?.length ?? 0,
          migrations: (migrations.results ?? []).map(row => row.name),
          authTablesFound: (tables.results ?? []).map(row => row.name),\n          adaptiveProfilesReady: (tables.results ?? []).some(row => row.name === "device_adaptive_profiles")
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
        for (const iterations of [100000, 150000, 210000]) {
          const started = performance.now();
          const key = await crypto.subtle.importKey(
            "raw", encoder.encode("test-only-password"), "PBKDF2", false, ["deriveBits"]
          );
          await crypto.subtle.deriveBits({
            name: "PBKDF2", hash: "SHA-256", salt, iterations
          }, key, 256);
          results.push({
            iterations,
            elapsedMs: Number((performance.now() - started).toFixed(2))
          });
        }
        return reply({ worker: "micatalogo-staging", algorithm: "PBKDF2-SHA-256", results });
      } catch (error) {
        return reply({
          worker: "micatalogo-staging",
          benchmarkError: String(error).slice(0, 200),
          completed: results
        }, 500);
      }
    }

    if (url.pathname === "/_staging/scrypt-benchmark" && request.method === "POST") {
      const profile = url.searchParams.get("profile");
      const config = SCRYPT_PROFILES[profile];

      if (!config) {
        return reply({
          error: "invalid_profile",
          allowedProfiles: Object.keys(SCRYPT_PROFILES),
          usage: "POST /_staging/scrypt-benchmark?profile=experimental-8MiB"
        }, 400);
      }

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
          timingNote: "Elapsed wall-clock time, not Worker CPU time. CPU time must be read from Cloudflare invocation metrics."
        };
      };

      try {
        const key = await runScrypt(
          "test-only-password",
          "MiCatalogo-staging-test-salt",
          options
        );

        return reply({
          worker: "micatalogo-staging",
          algorithm: "scrypt",
          purpose: "single-derivation benchmark; ephemeral test inputs; no credentials or results stored",
          requestId,
          profile,
          N: config.N,
          r: config.r,
          p: config.p,
          estimatedMemoryMiB: Math.round((128 * config.N * config.r) / (1024 * 1024)),
          ...timing(),
          outputBytes: key.byteLength,
          derivations: 1,
          status: "ok"
        });
      } catch (error) {
        return reply({
          worker: "micatalogo-staging",
          algorithm: "scrypt",
          requestId,
          profile,
          N: config.N,
          r: config.r,
          p: config.p,
          ...timing(),
          derivations: 1,
          status: "error",
          error: String(error).slice(0, 200)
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