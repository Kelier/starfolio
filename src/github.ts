import type { Account, Library, Repo } from "./types";

export class SignedOut extends Error {}

/** 仅使用本站 HttpOnly 会话，浏览器不读取 GitHub 令牌。 */
export async function session(
	signal?: AbortSignal,
): Promise<{ configured: boolean; account: Account | null }> {
	const response = await fetch("/api/session", { signal, cache: "no-store" });
	if (response.status === 401) return { configured: true, account: null };
	if (!response.ok) throw new Error("session");
	const { account, configured } = await response.json();
	if (typeof configured !== "boolean") throw new Error("invalid session");
	return { configured, account: configured ? account : null };
}

/** 跨账号、过期或被取消的请求都不能覆盖现有工作区。 */
export async function fetchStars(
	account: Account,
	signal: AbortSignal,
	progress: (text: string) => void,
): Promise<Library> {
	const repos = new Map<string, Repo>();
	for (let page = 1; ; page++) {
		const response = await fetch("/api/stars?page=" + page, {
			signal,
			cache: "no-store",
			headers: { "X-Starfolio-Account": String(account.id) },
		});
		if (response.status === 401 || response.status === 409) throw new SignedOut();
		if (!response.ok) throw new Error("stars");
		const batch: { accountId: number; repos: Repo[]; more: boolean; total: number } = await response.json();
		if (batch.accountId !== account.id) throw new SignedOut();
		if (batch.more && batch.repos.length !== 100) throw new Error("incomplete");
		for (const repo of batch.repos) {
			if (repos.has(repo.id)) throw new Error("changed");
			repos.set(repo.id, repo);
		}
		progress(page + " / " + batch.total);
		if (!batch.more) break;
	}
	signal.throwIfAborted();
	return { ...account, syncedAt: new Date().toISOString(), repos: [...repos.values()] };
}
