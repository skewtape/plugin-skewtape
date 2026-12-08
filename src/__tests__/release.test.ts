// Made with skewtape (https://skewtape.com). The release setup, checked as files: no network, no token.

import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const WORKFLOWS = readdirSync(join(ROOT, ".github", "workflows")).filter((f) => f.endsWith(".yml"));
const PUBLISH = read(".github/workflows/publish.yml");
const pkg = JSON.parse(read("package.json"));

// The text of each job of a workflow, by name.
function jobsOf(text: string): Record<string, string> {
  const parts = text.split("\njobs:\n")[1].split(/^  ([A-Za-z][\w-]*):\n/m);
  const jobs: Record<string, string> = {};
  for (let i = 1; i < parts.length; i += 2) jobs[parts[i]] = parts[i + 1];
  return jobs;
}

test("every action of every workflow is pinned by its commit", () => {
  const uses = WORKFLOWS.flatMap((f) => read(`.github/workflows/${f}`).split("\n").filter((l) => l.includes("uses:")).map((l) => [f, l] as const));
  expect(uses.length).toBeGreaterThan(0);
  for (const [file, line] of uses) expect(line, `${file}: ${line.trim()}`).toMatch(/uses:\s*\S+@[0-9a-f]{40}\b/);
});

test("only the publish job may ask for the OIDC token", () => {
  expect(PUBLISH.split("id-token: write").length - 1).toBe(1);
  const jobs = jobsOf(PUBLISH);
  expect(jobs.publish).toContain("id-token: write");
  expect(jobs.build).not.toContain("id-token");
  expect(PUBLISH).toContain("permissions:\n  contents: read\n");
  for (const f of WORKFLOWS.filter((f) => f !== "publish.yml")) expect(read(`.github/workflows/${f}`)).not.toContain("id-token");
});

test("the publish job publishes the built tarball, runs none of the package's scripts, and checks out nothing", () => {
  const publish = jobsOf(PUBLISH).publish;
  expect(publish).not.toContain("checkout");
  expect(publish).toContain('npm publish "./pkg/${TARBALL}" --ignore-scripts --access public');
  expect(publish).toContain("environment:\n      name: npm\n"); // the environment, not a step that says npm
  expect(publish).toContain("needs: [build]");
  expect(publish).toContain("npm@11.21.1");
});

test("the build job checks the tag, the repository and the name, and holds no token", () => {
  const build = jobsOf(PUBLISH).build;
  expect(build).toContain("GITHUB_REF_TYPE");
  expect(build).toContain("GITHUB_REF_NAME");
  expect(build.split('if [ "${got}" != "${want}" ]; then').length - 1).toBe(2); // the tag, then the repository
  expect(build).toContain('if [ "${name}" != "@skewtape/plugin-skewtape" ]; then');
  expect(build).toContain('require("./package.json").version');
  expect(build).toContain('want="git+${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}.git"');
  expect(build).toContain("@skewtape/plugin-skewtape");
  expect(build).toContain("bun test");
  expect(PUBLISH).not.toContain("secrets.");
});

test("the workflow runs on a version tag", () => {
  expect(PUBLISH).toMatch(/on:\n {2}push:\n {4}tags:\n {6}- "v\*\.\*\.\*"/);
});

test("package.json is the scoped package, names its repository exactly, and depends on the SDK", () => {
  expect(pkg.name).toBe("@skewtape/plugin-skewtape");
  expect(pkg.repository).toEqual({ type: "git", url: "git+https://github.com/skewtape/plugin-skewtape.git" });
  expect(pkg.publishConfig).toEqual({ access: "public" });
  expect(pkg.dependencies.skewtape).toBe(">=0.1.13 <0.2.0");
  expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(pkg.files).toContain("dist");
});

test("RELEASING.md holds the registry form", () => {
  const text = read("RELEASING.md");
  for (const field of ["`@skewtape/plugin-skewtape`", "`skewtape`", "`plugin-skewtape`", "`publish.yml`", "`npm`"]) expect(text).toContain(field);
});
