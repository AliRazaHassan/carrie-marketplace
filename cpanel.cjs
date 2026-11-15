// Passenger loads this startup file as CommonJS.
/* eslint-disable @typescript-eslint/no-require-imports */
const { createServer } = require("node:http");
const next = require("next");

const port = Number(process.env.PORT || 3000);
const app = next({ dev: false, dir: __dirname, port });
const handle = app.getRequestHandler();

async function start() {
  await app.prepare();
  const server = createServer(async (req, res) => {
    try {
      await handle(req, res);
    } catch (error) {
      console.error("Marketplace request failed", error);
      if (res.headersSent) {
        res.destroy();
        return;
      }
      res.statusCode = 500;
      res.end("Internal Server Error");
    }
  });
  server.on("error", (error) => {
    console.error("Marketplace could not listen for requests", error);
    process.exitCode = 1;
  });
  server.listen(port);
}

start().catch((error) => {
  console.error("Marketplace could not start", error);
  process.exitCode = 1;
});
