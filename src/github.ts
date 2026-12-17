import type { Library, Repo } from "./types";

interface Star {
	starred_at: string;
	repo: {
		node_id: string;
		full_name: string;
		private: boolean;
		visibility: string;
		description: string | null;
		owner: { avatar_url: string };
		language: string | null;
		archived: boolean;
		pushed_at: string | null;
		topics?: string[];
		stargazers_count: number;
		forks_count: number;
	};
}

const COLORS: Record<string, string> = {
	Python: "#3572a5",
	TypeScript: "#3178c6",
	JavaScript: "#f1e05a",
	Rust: "#dea584",
	Go: "#00add8",
	"C++": "#f34b7d",
	Vue: "#41b883",
	Swift: "#f05138",
	HTML: "#e34c26",
	CSS: "#663399",
	Shell: "#89e051",
	Java: "#b07219",
};

/** 只映射公开仓库展示所需的字段。不接受缺失可见性的数据。 */
export function publicRepo({ repo: r, starred_at }: Star): Repo {
	if (r.private !== false || r.visibility !== "public" || !r.node_id || !starred_at)
		throw new Error("Invalid public repository");
	return {
		id: r.node_id,
		nameWithOwner: r.full_name,
		description: r.description,
		isPrivate: false,
		isArchived: r.archived,
		pushedAt: r.pushed_at,
		starredAt: starred_at,
		avatar: r.owner.avatar_url.split("?")[0] + "?s=96",
		primaryLanguage: r.language ? { name: r.language, color: COLORS[r.language] || null } : null,
		topics: r.topics || [],
		stargazerCount: r.stargazers_count,
		forkCount: r.forks_count,
	};
}

/** 构建和浏览器共用公开接口，所有页面成功后一次性返回。 */
export async function fetchStars(signal: AbortSignal, progress: (text: string) => void): Promise<Library> {
	const repos = new Map<string, Repo>();
	let last = 1;
	for (let page = 1; page <= last; page++) {
		const response = await fetch("https://api.github.com/users/Kelier/starred?per_page=100&page=" + page, {
			credentials: "omit",
			headers: { Accept: "application/vnd.github.star+json" },
			signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
		});
		if (!response.ok) throw new Error("GitHub " + response.status);
		const link = response.headers.get("link") || "";
		if (page === 1) last = Number(link.match(/[?&]page=(\d+)[^>]*>; rel="last"/)?.[1] || 1);
		const stars: Star[] = await response.json();
		if (!Array.isArray(stars) || (page < last && stars.length !== 100)) throw new Error("Incomplete page");
		for (const entry of stars) {
			const repo = publicRepo(entry);
			if (repos.has(repo.id)) throw new Error("Star list changed");
			repos.set(repo.id, repo);
		}
		if (page === last && link.includes('rel="next"')) last++;
		progress(page + " / " + last);
	}
	return {
		login: "Kelier",
		avatar: "https://avatars.githubusercontent.com/u/16694478?s=96",
		syncedAt: new Date().toISOString(),
		repos: [...repos.values()],
	};
}
