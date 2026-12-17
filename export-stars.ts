import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { mapRepo, type Star } from "./src/repo.ts";
import type { Library, Repo } from "./src/types.ts";

const run = promisify(execFile);

/** 通过已登录的 GitHub CLI 读取账号，凭据不进入导出文件。 */
async function viewer(): Promise<{ login: string; id: number; avatar_url: string }> {
	const { stdout } = await run("gh", [
		"api",
		"--hostname",
		"github.com",
		"user",
		"--jq",
		"{login,id,avatar_url}",
	]);
	return JSON.parse(stdout);
}

/** 逐页投影公开数据，排除私有、内部仓库及无关字段。 */
async function exportLibrary(): Promise<Library> {
	const { login, id, avatar_url } = await viewer();
	const repos = new Map<string, Repo>();
	for (let page = 1; ; page++) {
		const { stdout } = await run(
			"gh",
			[
				"api",
				"--hostname",
				"github.com",
				"-H",
				"Accept: application/vnd.github.star+json",
				"users/" + login + "/starred?per_page=100&page=" + page,
			],
			{ timeout: 60000, maxBuffer: 12 * 1024 * 1024 },
		);
		const entries: Star[] = JSON.parse(stdout);
		for (const entry of entries) {
			if (entry.repo.private !== false || entry.repo.visibility !== "public") continue;
			const repo = mapRepo(entry);
			if (repos.has(repo.id)) throw new Error("收藏列表发生变化");
			repos.set(repo.id, repo);
		}
		console.log("已读取公开仓库", repos.size);
		if (entries.length < 100) break;
	}
	return { id, login, avatar: avatar_url, syncedAt: new Date().toISOString(), repos: [...repos.values()] };
}

try {
	const library = await exportLibrary();
	const file = process.argv[2] || "starfolio-" + library.login + "-" + Date.now() + ".json";
	await writeFile(file, JSON.stringify(library), { mode: 0o600, flag: "wx" });
	console.log("已导出", file);
} catch (err) {
	console.error(
		(err as NodeJS.ErrnoException).code === "EEXIST"
			? "目标文件已存在，请更换路径。"
			: "导出失败，请检查 gh 登录状态、网络及输出路径后重试。",
	);
	process.exitCode = 1;
}
