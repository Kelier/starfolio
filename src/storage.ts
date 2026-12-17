import type { Library, Repo } from "./types";

export interface Checkpoint {
	startedAt: number;
	total: number;
	repos: Repo[];
}

/** 沿用原有数据库和 latest 键，兼容旧版本保存的完整快照。 */
async function access<T>(
	key: string,
	next?: T | null,
	update?: (store: IDBObjectStore) => void,
): Promise<T | null> {
	return await new Promise((resolve, reject) => {
		const open = indexedDB.open("starfolio-public", 1);
		open.onupgradeneeded = () => open.result.createObjectStore("library");
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const db = open.result;
			const tx = db.transaction("library", next === undefined ? "readonly" : "readwrite");
			const store = tx.objectStore("library");
			const read = next === undefined ? store.get(key) : null;
			if (next === null) store.delete(key);
			else if (next !== undefined) store.put(next, key);
			update?.(store);
			tx.oncomplete = () => resolve(read?.result ?? next ?? null);
			tx.onabort = () => reject(tx.error);
			db.close();
		};
	});
}

/** 完整快照与当前账号一并提交，返回示例时一并清除所有本地快照和进度。 */
export async function savedLibrary(next?: Library | null, fromCache = false) {
	return await access<Library>("latest", next, (store) => {
		if (next === null) store.clear();
		else if (next) {
			store.put(next, "complete:" + next.login.toLowerCase());
			if (!fromCache) store.delete("partial:" + next.id);
		}
	});
}

/** 只用于手动打开已导入的账号，主动刷新时始终向 GitHub 核对账号。 */
export async function cachedLibrary(login: string) {
	return await access<Library>("complete:" + login.toLowerCase());
}

/** 使用不变的账号 ID 隔离未完成的导入。 */
export async function checkpoint(id: number, next?: Checkpoint | null) {
	return await access<Checkpoint>("partial:" + id, next);
}
