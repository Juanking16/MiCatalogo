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

const summarize = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    samplesMs: values,
    minMs: Number(sorted[0].toFixed(2)),
    medianMs: Number(sorted[Math.floor(sorted.length / 2)].toFixed(2)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(2))
  };
};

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
      const password = "test-only-password";
      const salt = "MiCatalogo-staging-test-salt";
      const configurations = [
        { label: "baseline-16MiB", N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
        { label: "owasp-16MiB", N: 16384, r: 8, p: 5, maxmem: 64 * 1024 * 1024 },
        { label: "baseline-32MiB", N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
        { label: "owasp-32MiB", N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
      ];
      const results = [];

      for (const config of configurations) {
        const options = {
          N: config.N,
          r: config.r,
          p: config.p,
          maxmem: config.maxmem
        };
        const samples = [];
        let outputBytes = null;

        try {
          // Warm-up is excluded from the measurements.
          await runScrypt(password, salt, options);

          // Three sequential derivations per configuration reduce timer quantization.
          for (let sample = 0; sample < 3; sample++) {
            const started = performance.now();
            const key = await runScrypt(password, salt, options);
            samples.push(performance.now() - started);
            outputBytes = key.byteLength;
          }

          results.push({
            label: config.label,
            N: config.N,
            r: config.r,
            p: config.p,
            estimatedMemoryMiB: Math.round((128 * config.N * config.r) / (1024 * 1024)),
            outputBytes,
            sampleCount: samples.length,
            ...summarize(samples),
            status: "ok"
          });
        } catch (error) {
          results.push({
            label: config.label,
            N: config.N,
            r: config.r,
            p: config.p,
            estimatedMemoryMiB: Math.round((128 * config.N * config.r) / (1024 * 1024)),
            sampleCount: samples.length,
            ...summarize(samples),
            status: "error",
            error: String(error).slice(0, 200)
          });
        }
      }

      return reply({
        worker: "micatalogo-staging",
        algorithm: "scrypt",
        purpose: "benchmark-only; ephemeral test inputs; no credentials or results stored",
        timing: "one warm-up plus three sequential samples per configuration; performance.now()",
        results
      });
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
