// 앱인토스용 번들(.ait)을 만들어 bundles/ 에 버전 이름을 붙여 둡니다 (차명근)
//
//   npm run build:ait            → 가장 최근 버전 다음 번호로 (v0.1 → v0.2). 처음이면 v0.1
//   npm run build:ait -- v0.3    → 버전을 직접 정해서
//
// 하는 일: 3D 모델 압축 → 정적 빌드(out/) → ait build(<appName>.ait) → bundles/<appName>-v0.1.ait 로 옮김.
// 이전 번들은 지우지 않고, 같은 버전이 이미 있으면 덮어쓰지 않고 멈춥니다.
// 웹(Vercel) 빌드와는 따로입니다. npm run build 는 예전 그대로입니다.

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const bundlesDir = path.join(root, "bundles");

const config = readFileSync(path.join(root, "apps-in-toss.config.ts"), "utf8");
const appName = config.match(/appName:\s*["']([^"']+)["']/)?.[1];
if (!appName) throw new Error("apps-in-toss.config.ts 에서 appName 을 찾지 못했습니다.");

// 버전: v0.1 처럼 v + 숫자.숫자
const VERSION = /^v(\d+)\.(\d+)$/;
function existingVersions() {
  if (!existsSync(bundlesDir)) return [];
  return readdirSync(bundlesDir)
    .map((name) => name.match(/-v(\d+)\.(\d+)\.ait$/))
    .filter(Boolean)
    .map((m) => [Number(m[1]), Number(m[2])])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
function nextVersion() {
  const last = existingVersions().at(-1);
  return last ? `v${last[0]}.${last[1] + 1}` : "v0.1";
}

const version = process.argv[2] ?? nextVersion();
if (!VERSION.test(version)) throw new Error(`버전은 v0.1 같은 모양이어야 합니다 (받은 값: ${version})`);

const target = path.join(bundlesDir, `${appName}-${version}.ait`);
if (existsSync(target)) throw new Error(`${path.relative(root, target)} 이 이미 있습니다. 이전 번들은 덮어쓰지 않습니다. 다른 버전을 정해 주세요.`);

function run(command, env = {}) {
  console.log(`\n> ${command}`);
  const result = spawnSync(command, { cwd: root, stdio: "inherit", shell: true, env: { ...process.env, ...env } });
  if (result.status !== 0) {
    console.error(`\n번들을 만들지 못했습니다: ${command}`);
    process.exit(result.status ?? 1);
  }
}

// 화면을 미리 받을 때 브라우저는 /new/__next.new.__PAGE__.txt 처럼 점으로 이은 이름을 찾는데,
// 정적 빌드는 /new/__next.new/__PAGE__.txt 처럼 폴더로 나눠 둡니다. 서버가 없으면 이 둘을 이어 줄 곳이 없어서(404),
// 점으로 이은 이름의 파일을 하나씩 더 만들어 둡니다.
function flattenSegmentFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = path.join(dir, entry.name);
    if (!entry.name.startsWith("__next.")) {
      flattenSegmentFiles(full);
      continue;
    }
    for (const file of readdirSync(full, { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue;
      const inner = path.relative(full, path.join(file.parentPath, file.name)).split(path.sep).join(".");
      copyFileSync(path.join(file.parentPath, file.name), path.join(dir, `${entry.name}.${inner}`));
    }
  }
}

// 토스 링크(intoss://앱이름/globe/view?id=…)로 들어오면 /globe/view 를 찾는데, 정적 빌드는 /globe/view/index.html 로 만듭니다.
// 끝의 / 없이도 열리도록 같은 내용을 /globe/view.html 로도 둡니다.
function addHtmlAliases(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith("_")) continue;
    const full = path.join(dir, entry.name);
    addHtmlAliases(full);
    const index = path.join(full, "index.html");
    if (existsSync(index)) copyFileSync(index, path.join(dir, `${entry.name}.html`));
  }
}

rmSync(path.join(root, "out"), { recursive: true, force: true }); // 지난 빌드의 파일이 섞이지 않게
run("node scripts/compress-models.mjs");
run("npx next build", { NEXT_PUBLIC_AIT: "1" });
// 발표 자료용 시연 영상(public/demo-video.mp4, 웹 배포 주소에서만 엶)은 번들에 넣지 않습니다 (번들이 14MB 커지지 않게)
rmSync(path.join(root, "out", "demo-video.mp4"), { force: true });
flattenSegmentFiles(path.join(root, "out"));
addHtmlAliases(path.join(root, "out"));
run("npx ait build");

const built = path.join(root, `${appName}.ait`);
if (!existsSync(built)) throw new Error(`${appName}.ait 이 만들어지지 않았습니다.`);
mkdirSync(bundlesDir, { recursive: true });
renameSync(built, target);

// 워크트리(.claude/worktrees/…)에서 만들었으면 원래 프로젝트 폴더의 bundles/ 에도 같은 파일을 둡니다.
// 콘솔에 올릴 번들은 항상 원래 폴더의 bundles/ 에서 찾을 수 있게 하기 위해서입니다. 이미 있으면 덮어쓰지 않습니다.
const common = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: root, encoding: "utf8" });
const mainRoot = common.status === 0 ? path.dirname(common.stdout.trim()) : root;
if (path.resolve(mainRoot) !== root) {
  const copy = path.join(mainRoot, "bundles", path.basename(target));
  if (existsSync(copy)) {
    console.log(`원래 폴더에 같은 이름의 번들이 이미 있어 복사하지 않았습니다: ${copy}`);
  } else {
    mkdirSync(path.dirname(copy), { recursive: true });
    copyFileSync(target, copy);
    console.log(`원래 폴더에도 복사했습니다: ${copy}`);
  }
}

const mb = (statSync(target).size / 1024 / 1024).toFixed(1);
console.log(`\n번들을 만들었습니다: ${path.relative(root, target)} (${mb}MB)`);
