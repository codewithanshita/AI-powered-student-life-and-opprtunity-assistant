const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const {
  createRecord,
  deleteRecord,
  getDemoUser,
  listCatalogRecords,
  listRecords,
  updateRecord,
} = require("../dist/mockRepository.js");

test("mock repositories provide realistic student records", () => {
  assert.ok(listRecords("assignments", "due_date").length >= 2);
  assert.ok(listRecords("tasks", "due_date").some((task) => task.priority === "High"));
  assert.ok(listCatalogRecords("opportunities", 1).length > 0);
  assert.ok(listCatalogRecords("scholarships", 1).length > 0);
});

test("mock repository supports isolated in-memory CRUD", () => {
  const created = createRecord("tasks", { title: "Temporary test task", priority: "Low" });
  assert.equal(created.title, "Temporary test task");
  assert.equal(updateRecord("tasks", created.id, { completed: true }).completed, true);
  assert.equal(deleteRecord("tasks", created.id).id, created.id);
  assert.equal(updateRecord("tasks", created.id, { completed: false }), undefined);
});

test("demo profile does not expose a password field", () => {
  assert.equal(Object.hasOwn(getDemoUser(), "password"), false);
});

test("production refuses explicitly enabled mock mode", () => {
  const result = spawnSync(process.execPath, [
    "-e", "require('./dist/config.js')",
  ], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: { ...process.env, NODE_ENV: "production", USE_MOCK_DATA: "true" },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Mock data mode is disabled in production/);
});
