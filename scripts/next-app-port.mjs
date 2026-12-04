import { spawn } from "node:child_process";
import path from "node:path";

// O CLI do Next resolve a porta antes de carregar o `.env`, então `APP_PORT`
// precisa ser traduzido para `PORT` aqui.
try {
  process.loadEnvFile(".env");
} catch {
  // sem `.env`: vale o ambiente do shell
}

const port = process.env.APP_PORT ?? process.env.PORT ?? "3000";

if (!/^\d+$/.test(port)) {
  console.error(`Porta inválida: "${port}" (APP_PORT/PORT deve ser numérica).`);
  process.exit(1);
}

const nextBin = path.join(
  process.cwd(),
  "node_modules",
  "next",
  "dist",
  "bin",
  "next",
);

const child = spawn(process.execPath, [nextBin, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, PORT: port },
});

child.on("exit", (code) => process.exit(code ?? 0));
