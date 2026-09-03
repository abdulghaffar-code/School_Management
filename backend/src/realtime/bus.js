const { EventEmitter } = require("events");

// Internal pub/sub only — decoupled from Socket.IO on purpose. The Prisma
// layer (config/prisma.js) publishes here on every write; the transport
// layer (realtime/socket.js) is the only thing that subscribes, and
// re-broadcasts to connected browsers. Neither side needs to know the
// other exists, which avoids a require() cycle between "the DB client
// every service imports" and "the socket server that needs the DB client's
// events" — Node would otherwise hand one of them a half-initialized module.
const bus = new EventEmitter();

const WRITE_OPERATIONS = new Set([
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "upsert",
  "delete",
  "deleteMany",
]);

function isWriteOperation(operation) {
  return WRITE_OPERATIONS.has(operation);
}

/** model: Prisma model name, e.g. "Student", "FeeInvoice". */
function publishDataChanged(model, operation) {
  bus.emit("data:changed", { model, operation, at: Date.now() });
}

module.exports = { bus, isWriteOperation, publishDataChanged };
