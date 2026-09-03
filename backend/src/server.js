const http = require("http");
const { app } = require("./app");
const { env } = require("./config/env");
const { prisma } = require("./config/prisma");
const { attachRealtime } = require("./realtime/socket");

const server = http.createServer(app);
attachRealtime(server);

server.listen(env.PORT, () => {
  console.log(`EWE backend listening on port ${env.PORT} (${env.NODE_ENV})`);
});

async function shutdown(signal) {
  console.log(`${signal} received, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

module.exports = { server };
