const { PERMISSION_SUB_FEATURES } = require("./permissionSubFeatures");
const actions = ["view", "create", "edit", "delete"];
function permissionCapabilities(key) {
  const child = PERMISSION_SUB_FEATURES.find((item) => item.key === key);
  const supportedActions = child ? Object.keys(child.fields) : ({ reports: ["view"], payroll: ["view", "create"], attendance: ["view", "create", "edit"], messaging: ["view", "create"], timetable: ["view", "create", "edit"] }[key] || actions);
  return { supportedActions, dependencies: child ? Object.fromEntries(Object.entries(child.fields).map(([action, source]) => [action, { moduleKey: source.from, action: source.action }])) : {} };
}
module.exports = { permissionCapabilities };
