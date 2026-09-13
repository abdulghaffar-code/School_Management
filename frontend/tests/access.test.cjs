const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const source = fs.readFileSync(require.resolve("../src/lib/access.ts"), "utf8");
const sandbox = { exports: {}, require: () => ({}) };
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, sandbox);
const { canVisit } = sandbox.exports;
const staff = { role: "principal", isCrossCampus: false, permissions: [{ moduleKey: "students", view: true }] };
test("custom role reaches workspace and granted student directory", () => {
  assert.equal(canVisit(staff, "/workspace"), true);
  assert.equal(canVisit(staff, "/super-admin/students"), true);
  assert.equal(canVisit(staff, "/super-admin/fee"), false);
  assert.equal(canVisit(staff, "/super-admin/dashboard"), false);
});
test("nested class permission is required", () => {
  assert.equal(canVisit(staff, "/super-admin/classes"), false);
  assert.equal(canVisit({ ...staff, permissions: [...staff.permissions, { moduleKey: "students.classSections", view: true }] }, "/super-admin/classes"), true);
});
test("owner roles cannot open administrative student directory", () => {
  for (const role of ["student", "parent"]) assert.equal(canVisit({ ...staff, role }, "/super-admin/students"), false);
});
test("revocation removes fee page and role mismatch is denied", () => {
  const accountant = { role: "accountant", isCrossCampus: false, permissions: [] };
  assert.equal(canVisit(accountant, "/accountant/fee"), false);
  assert.equal(canVisit(accountant, "/teacher/salary"), false);
  assert.equal(canVisit(accountant, "/accountant/messages"), true);
});
test("unknown or unloaded access fails closed", () => {
  assert.equal(canVisit(undefined, "/super-admin/students"), false);
  assert.equal(canVisit(staff, "/super-admin/unknown"), false);
});
