import { Star, Clock, RefreshCw as Update } from "lucide-react";
import { useState, useMemo } from "react";
import type { Item } from "./catalog";

/** 用同一天序生成本地日历标签。 */
export function dateLabel(day: number) {
	const d = new Date(day * 86400000);
	return d.getUTCMonth() + 1 + " 月 " + d.getUTCDate() + " 日";
}

/** 用设计系统的星标制作轨道插画。 */
export function Emblem() {
	return (
		<span className="orbit" aria-hidden="true">
			<Star />
			<i />
			<b />
			<b />
			<b />
		</span>
	);
}

/** 以周为列，点击有收藏的日期可回到当时保存的仓库。 */
export function Activity({
	login,
	items,
	today,
	date,
	choose,
	scope,
}: {
	login?: string;
	items: Item[];
	today: number;
	date: number;
	choose: (date: number) => void;
	scope: (name: string) => void;
}) {
	const [hover, setHover] = useState(0);
	const days = useMemo(() => Object.groupBy(items, (r) => r.day), [items]);
	const start = today - 364 - ((new Date(today * 86400000).getUTCDay() + 6) % 7);
	const weeks = Array.from({ length: 53 }, (_, i) => start + i * 7);
	const weekCount = items.filter((r) => r.day > today - 7).length;
	const updates = items.filter((r) => r.pushed > today - 7).length;
	const active = hover || date;
	return (
		<section className="activity" aria-label="全部收藏统计">
			<div className="summary">
				<div className="eyebrow">
					<Star /> {login ? <span title={"@" + login}>@{login}</span> : "示例收藏"}
				</div>
				<strong>{items.length.toLocaleString("en-US")}</strong>
				<div className="metrics">
					<button onClick={() => scope("近 7 天收藏")}>
						<Clock />近 7 天新增 <b>{weekCount}</b>
					</button>
					<button onClick={() => scope("近 7 天更新")} title="近 7 天有代码推送的仓库">
						<Update />
						更新 <b>{updates}</b>
					</button>
				</div>
			</div>
			<div className="art">
				<Emblem />
			</div>
			<div className="chart">
				<div className="chart-title">
					<b>
						{active ? (
							dateLabel(active) + " · " + (days[active]?.length || 0) + " 个收藏"
						) : (
							<>
								<span className="year-label">近一年收藏动态</span>
								<span className="week-label">近 18 周收藏动态</span>
							</>
						)}
					</b>
					<span>
						少
						{[0, 1, 2, 3, 4].map((n) => (
							<i key={n} data-level={n} />
						))}
						多
					</span>
				</div>
				<div className="calendar" onMouseLeave={() => setHover(0)}>
					{weeks.map((monday, i) => (
						<div className="week" key={monday}>
							{Array.from({ length: 7 }, (_, n) => {
								const day = monday + n;
								if (day > today) return null;
								const count = days[day]?.length || 0;
								return (
									<button
										key={day}
										disabled={!count}
										aria-pressed={date === day}
										aria-label={dateLabel(day) + " 收藏 " + count + " 个仓库"}
										data-level={count > 5 ? 4 : count >= 3 ? 3 : count}
										onMouseEnter={() => setHover(day)}
										onFocus={() => setHover(day)}
										onBlur={() => setHover(0)}
										onClick={() => choose(date === day ? 0 : day)}
									/>
								);
							})}
							{new Date(monday * 86400000).getUTCDate() <= 7 && i < 52 && (
								<small>{new Date(monday * 86400000).getUTCMonth() + 1}月</small>
							)}
						</div>
					))}
				</div>
			</div>
		</section>
	);
}
