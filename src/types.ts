export interface Repo {
	id: string;
	nameWithOwner: string;
	description: string | null;
	isArchived: boolean;
	isPrivate: boolean;
	pushedAt: string | null;
	starredAt: string;
	avatar: string;
	primaryLanguage: { name: string; color: string | null } | null;
	topics: string[];
	stargazerCount: number;
	forkCount: number;
}

export interface Library {
	login: string;
	avatar: string;
	syncedAt: string;
	repos: Repo[];
}
