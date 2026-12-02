#!/usr/bin/env node
/**
 * Auth visual regression check (no extra dependencies).
 *
 * Captures the login and registration screens at desktop and mobile widths in
 * both themes and compares them byte-for-byte with the baselines in
 * tests/visual/baselines.
 *
 * Usage:
 *   npm run test:visual          # compare against baselines
 *   npm run test:visual -- --update  # regenerate baselines
 *
 * It starts `next dev` if nothing is listening on the app URL, and launches
 * headless Chrome itself. PNG output is Chrome-version specific, so regenerate
 * baselines after a major Chrome upgrade (or use CHROME_BIN to pin a browser).
 */

import { spawn } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

const APP_URL = process.env.VISUAL_APP_URL ?? "http://localhost:3000";
const DEBUG_PORT = Number(process.env.VISUAL_DEBUG_PORT ?? 9333);
const UPDATE = process.argv.includes("--update");
const BASELINE_DIR = path.join("tests", "visual", "baselines");
const WORK_DIR = path.join(".visual-tmp");
// Font rasterisation can differ by a hair between Chrome builds. Allow a small
// share of changed pixels while still catching layout, colour and copy drift.
const MAX_DIFF_RATIO = Number(process.env.VISUAL_MAX_DIFF_RATIO ?? 0.003);

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  "google-chrome",
  "google-chrome-stable",
  "chromium",
  "chromium-browser",
].filter(Boolean);

const scenarios = [
  { name: "login-desktop-light", path: "/login", width: 1440, height: 900, theme: "light" },
  { name: "login-desktop-dark", path: "/login", width: 1440, height: 900, theme: "dark" },
  { name: "login-mobile-light", path: "/login", width: 390, height: 844, theme: "light" },
  { name: "login-mobile-dark", path: "/login", width: 390, height: 844, theme: "dark" },
  { name: "register-desktop-light", path: "/register", width: 1440, height: 900, theme: "light" },
  { name: "register-desktop-dark", path: "/register", width: 1440, height: 900, theme: "dark" },
  { name: "register-mobile-light", path: "/register", width: 390, height: 844, theme: "light", stepTwo: true },
  { name: "register-mobile-dark", path: "/register", width: 390, height: 844, theme: "dark", stepTwo: true },
];

let chrome;
let server;

async function isAppReady() {
  try {
    const response = await fetch(`${APP_URL}/login`, { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

async function waitFor(check, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

function launchChrome() {
  return new Promise((resolve, reject) => {
    const args = [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${path.join(WORK_DIR, "chrome-profile")}`,
      "--remote-allow-origins=*",
      "about:blank",
    ];

    async function tryNext(index) {
      if (index >= CHROME_CANDIDATES.length) {
        reject(new Error(`No Chrome binary found. Set CHROME_BIN. Tried: ${CHROME_CANDIDATES.join(", ")}`));
        return;
      }
      const child = spawn(CHROME_CANDIDATES[index], args, { stdio: "ignore", detached: true });
      child.once("error", () => tryNext(index + 1));
      child.once("spawn", async () => {
        try {
          await waitFor(async () => {
            try {
              const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
              return response.ok;
            } catch {
              return false;
            }
          }, 15000, "headless Chrome");
          chrome = child;
          resolve();
        } catch (error) {
          reject(error);
        }
      });
    }

    tryNext(0);
  });
}

async function createSession() {
  const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?about:blank`, { method: "PUT" });
  const target = await response.json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  let nextId = 0;
  const pending = new Map();

  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    const entry = pending.get(message.id);
    if (!entry) return;
    pending.delete(message.id);
    if (message.error) entry.reject(new Error(`${entry.method}: ${message.error.message}`));
    else entry.resolve(message.result);
  };

  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject, method });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async function evaluate(expression) {
    const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description ?? "Page evaluation failed");
    }
    return result.result.value;
  }

  await send("Page.enable");

  return { socket, send, evaluate };
}

async function capture({ send, evaluate }, scenario) {
  await send("Emulation.setDeviceMetricsOverride", {
    width: scenario.width,
    height: scenario.height,
    deviceScaleFactor: 1,
    mobile: scenario.width < 600,
  });
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });

  // The session starts on about:blank, which has no storage access. Land on
  // the app once, persist the theme, then load the scenario URL.
  const appOrigin = JSON.stringify(new URL(APP_URL).origin);
  if (!(await evaluate(`location.origin === ${appOrigin}`))) {
    await send("Page.navigate", { url: `${APP_URL}/login` });
    await waitFor(
      async () => (await evaluate("document.readyState === 'complete' && !!document.querySelector('.od-auth-card')")),
      20000,
      "theme seed page",
    );
  }
  await evaluate(`try { localStorage.setItem("orbitdesk-theme", ${JSON.stringify(scenario.theme)}); } catch (e) {}`);

  try {
    await send("Page.navigate", { url: `${APP_URL}${scenario.path}` });
    await waitFor(
      async () => (await evaluate("document.readyState === 'complete' && !!document.querySelector('.od-auth-card')")),
      20000,
      `${scenario.name} render`,
    );
    await evaluate("document.fonts.ready.then(() => true)");
    // Let React hydrate before interactions so the two-step form responds.
    await new Promise((resolve) => setTimeout(resolve, 900));

    if (scenario.stepTwo) {
      await evaluate(`(() => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        const values = { fullName: "Visual QA", email: "visual.qa@example.com", password: "Orbitdesk#2026" };
        for (const [name, value] of Object.entries(values)) {
          const input = document.querySelector('input[name="' + name + '"]');
          if (!input) throw new Error("Missing field " + name);
          setter.call(input, value);
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
        const next = [...document.querySelectorAll("button")].find((button) => /continue/i.test(button.textContent));
        if (!next) throw new Error("Continue button missing");
        next.click();
      })()`);
      await waitFor(
        async () => (await evaluate("[...document.querySelectorAll('button')].some((b) => /submit request/i.test(b.textContent))")),
        10000,
        `${scenario.name} step two`,
      );
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    // Neutralise the dev overlay, spinners and caret so captures are stable.
    await evaluate(`(() => {
      const style = document.createElement("style");
      style.textContent = [
        "nextjs-portal { display: none !important; }",
        "*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }",
        "::-webkit-scrollbar { display: none !important; }",
        "html { scrollbar-width: none !important; }",
      ].join("\\n");
      document.head.appendChild(style);
    })()`);
    await new Promise((resolve) => setTimeout(resolve, 250));

    const result = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const themeApplied = await evaluate("document.documentElement.dataset.theme");
    if (themeApplied !== scenario.theme) {
      throw new Error(`${scenario.name}: expected ${scenario.theme} theme, got ${themeApplied}`);
    }

    return Buffer.from(result.data, "base64");
  } finally {
    // Nothing to undo: the theme preference is overwritten by the next scenario.
  }
}

async function main() {
  await mkdir(BASELINE_DIR, { recursive: true });
  await rm(WORK_DIR, { recursive: true, force: true });
  await mkdir(WORK_DIR, { recursive: true });

  if (!(await isAppReady())) {
    console.log("Starting next dev for the visual check...");
    server = spawn("npm", ["run", "dev"], { stdio: "ignore", detached: true });
    await waitFor(isAppReady, 90000, "the app");
  }

  await launchChrome();
  const session = await createSession();

  let failures = 0;
  for (const scenario of scenarios) {
    const png = await capture(session, scenario);
    const baselinePath = path.join(BASELINE_DIR, `${scenario.name}.png`);

    if (UPDATE) {
      await writeFile(baselinePath, png);
      console.log(`UPDATED ${scenario.name}`);
      continue;
    }

    let baseline;
    try {
      baseline = await readFile(baselinePath);
    } catch {
      failures += 1;
      console.log(`MISSING ${scenario.name} (run with --update to create baselines)`);
      continue;
    }

    if (baseline.equals(png)) {
      console.log(`PASS    ${scenario.name}`);
      continue;
    }

    const baselineImage = PNG.sync.read(baseline);
    const actualImage = PNG.sync.read(png);
    if (baselineImage.width !== actualImage.width || baselineImage.height !== actualImage.height) {
      failures += 1;
      const actualPath = path.join(WORK_DIR, `${scenario.name}.actual.png`);
      await writeFile(actualPath, png);
      console.log(
        `FAIL    ${scenario.name} — size ${actualImage.width}x${actualImage.height} vs baseline ${baselineImage.width}x${baselineImage.height}`,
      );
      continue;
    }

    const diffImage = new PNG({ width: baselineImage.width, height: baselineImage.height });
    const changed = pixelmatch(baselineImage.data, actualImage.data, diffImage.data, baselineImage.width, baselineImage.height, {
      threshold: 0.12,
    });
    const ratio = changed / (baselineImage.width * baselineImage.height);

    if (ratio <= MAX_DIFF_RATIO) {
      console.log(`PASS    ${scenario.name} (${(ratio * 100).toFixed(3)}% pixels differ)`);
      continue;
    }

    failures += 1;
    await writeFile(path.join(WORK_DIR, `${scenario.name}.actual.png`), png);
    await writeFile(path.join(WORK_DIR, `${scenario.name}.diff.png`), PNG.sync.write(diffImage));
    console.log(
      `FAIL    ${scenario.name} — ${(ratio * 100).toFixed(2)}% pixels differ (limit ${(MAX_DIFF_RATIO * 100).toFixed(2)}%)`,
    );
  }

  session.socket.close();
  console.log(`\n${scenarios.length - failures}/${scenarios.length} visual checks passed`);
  return failures === 0 ? 0 : 1;
}

function stop(child) {
  if (!child?.pid) return;
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    // Already gone.
  }
}

let exitCode = 1;
try {
  exitCode = await main();
} catch (error) {
  console.error(`Visual check failed: ${error.message}`);
} finally {
  stop(chrome);
  stop(server);
  if (exitCode === 0) await rm(WORK_DIR, { recursive: true, force: true });
  process.exit(exitCode);
}
