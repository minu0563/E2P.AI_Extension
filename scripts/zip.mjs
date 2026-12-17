// 스토어 제출용 zip: store-dist/ 내용을 e2p-extension-<버전>.zip 으로 (manifest.json이 zip 맨 위에 오게)
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const manifest = JSON.parse(readFileSync("store-dist/manifest.json", "utf8"));
if (manifest.key) throw new Error("스토어 제출본에 key가 들어 있습니다");
if (JSON.stringify(manifest).includes("localhost")) throw new Error("스토어 제출본에 localhost가 들어 있습니다");
const out = `e2p-extension-${version}.zip`;
rmSync(out, { force: true });
if (process.platform === "win32") {
  execFileSync("powershell", ["-NoProfile", "-Command", `Compress-Archive -Path store-dist/* -DestinationPath ${out}`], { stdio: "inherit" });
} else {
  execFileSync("zip", ["-r", `../${out}`, "."], { cwd: "store-dist", stdio: "inherit" });
}
console.log(`→ ${out}`);
