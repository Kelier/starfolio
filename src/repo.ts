import type { Repo } from "./types";

export interface Star {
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

/** 仅允许公开仓库进入浏览器收藏库。 */
export function mapRepo({ repo: r, starred_at }: Star): Repo {
	if (r.private !== false || r.visibility !== "public" || !r.node_id || !starred_at)
		throw new Error("Invalid repository");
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
