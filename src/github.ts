import { checkpoint, type Checkpoint } from "./storage";
import type { Library, Repo } from "./types";
import { ImportError, RateLimit, username, page, profile, type Source } from "./public";
export { ImportError, username } from "./public";
const DAY_MS = 86400000;
const COOLDOWN_KEY = "starfolio:retryAt";

/** 本机直连限流时仍允许访问线上服务及其共享缓存。 */
async function directProfile(login: string, signal: AbortSignal) {
	let until = 0;
	try {
		until = Number(localStorage.getItem(COOLDOWN_KEY));
	} catch {
		/* 浏览器可能禁用存储。 */
	}
	if (until > Date.now()) throw new RateLimit(until);
	return await profile(login, signal);
}

const DIRECT: Source = { profile: directProfile, page };

/** 仅在分页边界一致时复用旧数据，防止新增或取消收藏后发生错位。 */
function unchanged(previous: Repo[], current: Repo[]) {
	return (
		current.length === 100 &&
		current.every((repo, i) => previous[i]?.id === repo.id && previous[i].starredAt === repo.starredAt)
	);
}

/** 先解析账号，再按页读取；刷新时校验 ID，防止旧用户名易主。 */
export async function fetchStars(
	input: string,
	signal: AbortSignal,
	progress: (text: string) => void,
	expectedId?: number,
	save: typeof checkpoint = checkpoint,
	source: Source = DIRECT,
): Promise<Library> {
	const login = username(input);
	/** 直连额度独立于线上服务，只在浏览器本地记录。 */
	async function read<T>(result: Promise<T>) {
		try {
			return await result;
		} catch (error) {
			if (source === DIRECT && error instanceof RateLimit) {
				try {
					localStorage.setItem(COOLDOWN_KEY, String(error.until));
				} catch {
					/* 仍报告当前限流时间。 */
				}
			}
			throw error;
		}
	}
	const account = await read(source.profile(login, signal));
	if (expectedId !== undefined && account.id !== expectedId)
		throw new ImportError("用户名对应的账号已变更，请重新分析。");
	/** 缓存写入失败时继续在线读取，避免存储配额影响正常使用。 */
	async function persist(value?: Checkpoint | null) {
		try {
			return await save(account.id, value);
		} catch {
			return null;
		}
	}
	const prior = await persist();
	const repos = new Map<string, Repo>();
	let total = 1;
	let startedAt = Date.now();
	let savedCount = 0;
	let boundary: Repo[] | undefined;
	try {
		for (let page = 1; page <= total; page++) {
			signal.throwIfAborted();
			const { repos: current, last, more } = await read(source.page(account, page, signal));
			if (page === 1) total = last;
			if (page === total && more) total++;
			if (
				(page < total && (current.length !== 100 || !more)) ||
				(page > 1 && !current.length) ||
				current.length > 100
			)
				throw new ImportError("收藏列表不完整，请重试。");
			// 恢复前重新核对第一页和上次保存的最后一页，中间已完成的页无需再次请求。
			if (
				page === 1 &&
				prior &&
				startedAt - prior.startedAt < DAY_MS &&
				prior.total === total &&
				prior.repos.length >= 300 &&
				unchanged(prior.repos, current)
			) {
				startedAt = prior.startedAt;
				savedCount = prior.repos.length;
				for (const repo of [...current, ...prior.repos.slice(100, -100)]) repos.set(repo.id, repo);
				boundary = prior.repos.slice(-100);
				page = savedCount / 100 - 1;
				progress("继续分析 · 正在核对第 " + (page + 1) + " 页");
				continue;
			} else if (page === 1 && prior) {
				await persist(null);
			} else if (boundary && !unchanged(boundary, current)) {
				await persist(null);
				savedCount = 0;
				throw new ImportError("收藏已变化，已清除旧进度，请重新分析。");
			}
			boundary = undefined;
			for (const repo of current) {
				if (repos.has(repo.id)) {
					await persist(null);
					savedCount = 0;
					throw new ImportError("分析过程中收藏发生了变化，请重试。");
				}
				repos.set(repo.id, repo);
			}
			if (
				page < total &&
				repos.size > savedCount &&
				(await persist({ startedAt, total, repos: [...repos.values()] }))
			)
				savedCount = repos.size;
			progress("第 " + page + " / " + total + " 页 · 已读取 " + repos.size + " 个仓库");
		}
	} catch (err) {
		if (!signal.aborted && savedCount) {
			const reason = err instanceof ImportError ? err.message : "读取失败，请检查网络后重试。";
			throw new ImportError(reason + " 已保存 " + savedCount + " 个仓库的进度。");
		}
		throw err;
	}
	signal.throwIfAborted();
	return { ...account, syncedAt: new Date().toISOString(), repos: [...repos.values()] };
}
