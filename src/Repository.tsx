import { Button, Select, Modal } from "./ui";
import {
	Star,
	GitFork as Fork,
	Bookmark,
	CircleCheck as Check,
	ArrowUpRight as External,
	Clock,
} from "lucide-react";
import { useState } from "react";
import { CATEGORIES, type Mark, type Item } from "./catalog";
import { DOMAINS } from "./icons";

/** 头像加载失败时使用名称首字母。 */
export function Avatar({ src, name }: { src: string; name: string }) {
	const [failed, setFailed] = useState(false);
	return failed ? (
		<span className="avatar fallback">{name[0]?.toUpperCase()}</span>
	) : (
		<img className="avatar" alt="" src={src} loading="lazy" onError={() => setFailed(true)} />
	);
}

/** 使用真实时间显示近期变化。 */
function relative(day: number, today: number) {
	const diff = today - day;
	if (diff === 0) return "今天";
	if (diff === 1) return "昨天";
	if (diff < 30) return diff + " 天前";
	return new Date(day * 86400000).toISOString().slice(0, 10);
}

const NUMBER = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/** 仓库摘要和独立的稍后看操作。 */
export function Repository({
	item,
	today,
	open,
	later,
	byPush,
}: {
	item: Item;
	today: number;
	open: () => void;
	later: () => void;
	byPush: boolean;
}) {
	const [owner, name] = item.nameWithOwner.split("/");
	const [Icon, role] = DOMAINS[item.category];
	const tag = [...item.types, ...item.tools, ...item.topics].find((s) => s.length < 18);
	const when = byPush ? item.pushed : item.day;
	return (
		<article>
			<div className="repo-name">
				<Avatar src={item.avatar} name={owner} />
				<div>
					<button className="repo-open" title={item.nameWithOwner} onClick={open}>
						{name}
					</button>
					<span>
						{owner}
						{item.isArchived ? " · 已归档" : ""}
						{item.isPrivate ? " · 私有" : ""}
					</span>
				</div>
			</div>
			<Button
				size="xs"
				variant="plain"
				className="save"
				title={item.mark.later ? "移出稍后看" : "稍后看"}
				aria-label={(item.mark.later ? "移出稍后看 " : "稍后看 ") + name}
				aria-pressed={!!item.mark.later}
				onClick={later}
			>
				<Bookmark />
			</Button>
			<p>{item.mark.note || item.description || item.topics.join(" · ") || "暂无描述"}</p>
			<div className="tags">
				<span style={{ "--role": "var(--" + role + ")" } as React.CSSProperties}>
					<Icon />
					{item.category}
				</span>
				{tag && <span>{tag}</span>}
				{item.mark.reviewed && <Check aria-label="已回顾" />}
			</div>
			<footer>
				<span title={item.stargazerCount + " Stars"}>
					<Star />
					{NUMBER.format(item.stargazerCount)}
				</span>
				<span title={item.forkCount + " Forks"}>
					<Fork />
					{NUMBER.format(item.forkCount)}
				</span>
				{item.primaryLanguage && (
					<span>
						<i style={{ backgroundColor: item.primaryLanguage.color || undefined }} />
						{item.language}
					</span>
				)}
				<span title={byPush ? "最后推送时间" : "收藏时间"}>
					<Clock />
					{Number.isFinite(when) ? relative(when, today) + (byPush ? "推送" : "收藏") : "暂无推送"}
				</span>
			</footer>
		</article>
	);
}

/** 详情直接保存本地修改。退出时保留列表位置和筛选条件。 */
export function Details({
	item,
	change,
	close,
	warning,
}: {
	warning: React.ReactNode;
	item: Item;
	change: (patch: Mark) => void;
	close: () => void;
}) {
	const { mark } = item;
	return (
		<Modal onClose={close} title={item.nameWithOwner}>
			<p>{item.description || "暂无描述"}</p>
			<div className="facts">
				<span>★ {item.stargazerCount.toLocaleString()}</span>
				<span>{item.language}</span>
				<span>{new Date(item.starredAt).toLocaleDateString()} 收藏</span>
				{item.pushedAt && <span>{new Date(item.pushedAt).toLocaleDateString()} 推送</span>}
			</div>
			<div className="tags">
				{[...new Set([...item.types, ...item.tools, ...item.topics])].map((t) => (
					<span key={t}>{t}</span>
				))}
			</div>
			<div className="category">
				<b>工作领域</b>

				<Select
					aria-label="工作领域"
					size="s"
					value={mark.category || ""}
					menuMaxHeight={280}
					options={[
						{ value: "", label: "自动 · " + item.automatic },
						...CATEGORIES.map((value) => ({ value, label: value })),
					]}
					onValueChange={(value) => change({ category: CATEGORIES.find((k) => k === value) })}
				/>
			</div>
			<textarea
				className="notes"
				aria-label="备注"
				placeholder="记下收藏原因，之后可以搜索…"
				maxLength={1500}
				value={mark.note || ""}
				onChange={(e) => change({ note: e.target.value })}
			/>
			{warning}
			<div className="actions">
				<Button
					variant="plain"
					aria-pressed={!!mark.later}
					leadingIcon={<Bookmark />}
					onClick={() => change({ later: !mark.later })}
				>
					{mark.later ? "已加入稍后看" : "稍后看"}
				</Button>
				<Button
					variant="plain"
					aria-pressed={!!mark.reviewed}
					leadingIcon={<Check />}
					onClick={() => change({ reviewed: !mark.reviewed })}
				>
					{mark.reviewed ? "已回顾" : "标为已回顾"}
				</Button>
				<a
					className="sf-button inverse"
					target="_blank"
					rel="noreferrer"
					href={"https://github.com/" + item.nameWithOwner}
				>
					GitHub <External />
				</a>
			</div>
		</Modal>
	);
}
