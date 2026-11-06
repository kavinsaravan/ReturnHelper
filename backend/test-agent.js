#!/usr/bin/env node
// Safe local demo smoke check. This never sends a live retailer/provider request.
const os = require("os");
const path = require("path");
const fs = require("fs/promises");
const Repository = require("./src/services/ReturnRepository");
const Workflow = require("./src/services/WorkflowService");
(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "returns-demo-"));
  try {
    const repo = new Repository(path.join(dir, "returns.json"));
    const item = await repo.create(
      { orderId: "DEMO-123", retailer: "Amazon" },
      "return this",
      "demo",
    );
    await new Workflow(repo).run(item.id);
    const result = await repo.get(item.id);
    if (result.status !== "completed") throw new Error("Demo failed");
    console.log(
      "Demo passed. No real return, label postage, or pickup was created.",
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
