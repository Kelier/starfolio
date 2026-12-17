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

export interface Account {
	id: number;
	login: string;
	avatar: string;
}
export interface Library extends Account {
	syncedAt: string;
	repos: Repo[];
}
