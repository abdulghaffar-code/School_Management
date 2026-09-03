const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { env } = require("./env");
const { isWriteOperation, publishDataChanged } = require("../realtime/bus");

// Prisma 7 no longer reads DATABASE_URL implicitly at runtime — the
// client must be given a driver adapter explicitly. This is the only
// place in the app that touches the raw connection string.
const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });

// Singleton client — Prisma's own connection pool (via the adapter) handles
// concurrency, so every module should import this instance rather than
// constructing its own.
const basePrisma = new PrismaClient({
  adapter,
  log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
});

// Every create/update/delete, on every model, from every service —
// announced here once instead of each service remembering to emit a
// "this changed" event itself (which would inevitably get missed
// somewhere as the app grows). This is what lets the whole site update
// live: realtime/socket.js relays these onto connected browsers, which
// invalidate their local cache and refetch. Extensions carry over to the
// client handed to an interactive `$transaction(async (tx) => ...)`
// callback, so writes made via `tx` inside a service are covered too.
const prisma = basePrisma.$extends({
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        const result = await query(args);
        // updateMany/deleteMany report how many rows they actually touched
        // (`{ count }`) — a call whose `where` matches nothing is still a
        // write *operation* but changed zero rows, so it's skipped rather
        // than announced as a change. create/update/upsert/delete always
        // affect exactly the one row they return (or throw), so no such
        // check applies to them.
        const affectedNothing = (operation === "updateMany" || operation === "deleteMany") && result?.count === 0;
        if (isWriteOperation(operation) && !affectedNothing) publishDataChanged(model, operation);
        return result;
      },
    },
  },
});

module.exports = { prisma };
