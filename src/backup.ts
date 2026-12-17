import { ImportError, username } from "./github";
import type { Library, Repo } from "./types";

const AVATAR = /^https:\/\/avatars\.githubusercontent\.com\/u\/\d+(?:\?[sv]=\d+)?$/;

/** 文件中只接受有效时间。 */
function validDate(value: unknown): boolean {
	return typeof value === "string" && Number.isFinite(Date.parse(value));
}

/** 校验可展示字段，丢弃文件里携带的任何额外属性。 */
function readRepo(value: Repo): Repo {
	const {
		id,
		nameWithOwner,
		description,
		isArchived,
		isPrivate,
		pushedAt,
		starredAt,
		avatar,
		primaryLanguage,
		topics,
		stargazerCount,
		forkCount,
	} = value;
	if (
		typeof id !== "string" ||
		!/^[\w=-]+$/.test(id) ||
		id in Object.prototype ||
		typeof nameWithOwner !== "string" ||
		!/^[-\w]+\/[\w.-]+$/.test(nameWithOwner) ||
		/\/\.{1,2}$/.test(nameWithOwner) ||
		(description !== null && typeof description !== "string") ||
		typeof isArchived !== "boolean" ||
		isPrivate !== false ||
		(pushedAt !== null && !validDate(pushedAt)) ||
		!validDate(starredAt) ||
		typeof avatar !== "string" ||
		!AVATAR.test(avatar) ||
		!Array.isArray(topics) ||
		!topics.every((t) => typeof t === "string") ||
		![stargazerCount, forkCount].every((n) => Number.isSafeInteger(n) && n >= 0) ||
		(primaryLanguage !== null &&
			(typeof primaryLanguage.name !== "string" ||
				(primaryLanguage.color !== null &&
					(typeof primaryLanguage.color !== "string" || !/^#[0-9a-f]{6}$/i.test(primaryLanguage.color)))))
	)
		throw new Error();
	return {
		id,
		nameWithOwner,
		description,
		isArchived,
		isPrivate,
		pushedAt,
		starredAt,
		avatar,
		primaryLanguage: primaryLanguage && { name: primaryLanguage.name, color: primaryLanguage.color },
		topics,
		stargazerCount,
		forkCount,
	};
}

/** 整份校验通过再交给工作区，禁止残缺或私有数据覆盖本地收藏。 */
export function parseBackup(text: string): Library {
	try {
		const { id, login, avatar, syncedAt, repos }: Library = JSON.parse(text);
		if (
			!Number.isSafeInteger(id) ||
			id <= 0 ||
			username(login) !== login ||
			typeof avatar !== "string" ||
			!AVATAR.test(avatar) ||
			!validDate(syncedAt) ||
			!Array.isArray(repos)
		)
			throw new Error();
		const entries = repos.map(readRepo);
		if (new Set(entries.map((repo) => repo.id)).size !== entries.length) throw new Error();
		return { id, login, avatar, syncedAt, repos: entries };
	} catch {
		throw new ImportError("文件无效，请选择 Starfolio 导出的公开收藏 JSON 文件。");
	}
}

/** 文件由浏览器直接读取，无需上传。 */
export async function readBackup(file: File) {
	if (file.size > 50 * 1024 * 1024) throw new ImportError("请选择小于 50 MB 的收藏文件。");
	return parseBackup(await file.text());
}

/** 仅导出公开仓库快照，备注与回顾状态保留在浏览器。 */
export function downloadBackup(library: Library) {
	const link = document.createElement("a");
	link.href = URL.createObjectURL(new Blob([JSON.stringify(library)], { type: "application/json" }));
	link.download = "starfolio-" + library.login + "-" + library.syncedAt.slice(0, 10) + ".json";
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
