import type { Library } from "./types";

/** 只存一份完整公开收藏；读写失败时允许在当前页面继续使用。 */
export async function savedLibrary(next?: Library | null): Promise<Library | null> {
	return await new Promise((resolve, reject) => {
		const open = indexedDB.open("starfolio-public", 1);
		open.onupgradeneeded = () => open.result.createObjectStore("library");
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const db = open.result;
			const tx = db.transaction("library", next === undefined ? "readonly" : "readwrite");
			const store = tx.objectStore("library");
			const read = next === undefined ? store.get("latest") : null;
			if (next === null) store.delete("latest");
			else if (next) store.put(next, "latest");
			tx.oncomplete = () => resolve(read?.result ?? next ?? null);
			tx.onabort = () => reject(tx.error);
			db.close();
		};
	});
}
