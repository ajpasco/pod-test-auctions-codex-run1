import { createServer } from "node:http";
import { parseArgs } from "node:util";
import { setDefaultWebServerMode, webServerPort } from "./lib/env.ts";

const { values } = parseArgs({
  options: {
    dev: { type: "boolean", default: false },
    hostname: { type: "string", short: "H", default: "0.0.0.0" },
    port: { type: "string", short: "p", default: webServerPort() },
  },
});
const { dev, hostname } = values;
const port = Number(values.port);
setDefaultWebServerMode(dev);

const resetPath = "/reset/confirm";
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

function resetRedirect(target, rsc) {
  const separator = target.indexOf("?");
  if (separator === -1) return;
  const path = target.slice(0, separator).replace(/\\/g, "/").replace(/\/{2,}/g, "/");
  const url = URL.parse(path + target.slice(separator), "http://localhost");
  if (url?.pathname !== resetPath && url?.pathname !== `${resetPath}/`) return;
  if (rsc === "1" && url.searchParams.size === 1 && url.searchParams.has("_rsc")) return;
  const token = url.searchParams.get("token");
  const fragment = url.searchParams.size === 1 && tokenPattern.test(token ?? "")
    ? `token=${token}`
    : "";
  // An explicit empty fragment also prevents inheritance on malformed links.
  return `${resetPath}#${fragment}`;
}

const { default: next } = await import("next");
const server = createServer();
const app = next({ dev, hostname, port, httpServer: server });
await app.prepare();
const handle = app.getRequestHandler();

server.on("request", async (request, response) => {
  // Intercept reset links before Next starts its request logging and tracing.
  const location = resetRedirect(request.url ?? "", request.headers.rsc);
  if (location) {
    response.writeHead(303, {
      Location: location,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    }).end();
    return;
  }
  try {
    await handle(request, response);
  } catch {
    console.error("Web request failed");
    if (!response.headersSent) response.writeHead(500);
    response.end();
  }
});
server.listen(port, hostname, () => {
  console.log(`Lotline listening on port ${server.address().port}`);
});
