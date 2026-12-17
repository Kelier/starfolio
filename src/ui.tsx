import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Menu from "@radix-ui/react-select";
import { Check, ChevronDown, X } from "lucide-react";

/** 工具栏及卡片操作。 */
export function Button({
	variant = "default",
	size = "s",
	className = "",
	leadingIcon,
	trailingIcon,
	children,
	...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
	variant?: "default" | "plain" | "outline";
	size?: "s" | "xs";
	leadingIcon?: ReactNode;
	trailingIcon?: ReactNode;
}) {
	return (
		<button type="button" className={["sf-button", variant, size, className].join(" ")} {...props}>
			{leadingIcon && <span className="sf-button-icon">{leadingIcon}</span>}
			{children}
			{trailingIcon}
		</button>
	);
}

/** 使用稳定的非空值编码全部选项。 */
export function Select({
	value,
	options,
	onValueChange,
	prefix,
	menuMaxHeight = 360,
	variant = "default",
	"aria-label": label,
}: {
	value: string;
	options: { value: string; label: string; suffix?: number }[];
	onValueChange: (v: string) => void;
	prefix?: ReactNode;
	menuMaxHeight?: number;
	variant?: string;
	size?: "s";
	"aria-label": string;
}) {
	return (
		<Menu.Root value={"v" + value} onValueChange={(v) => onValueChange(v.slice(1))}>
			<Menu.Trigger aria-label={label} className={"sf-button sf-select-trigger " + variant}>
				{prefix && <span className="sf-select-prefix">{prefix}</span>}
				<span className="current">
					<Menu.Value />
				</span>
				<ChevronDown className="sf-select-chevron" />
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Content
					position="popper"
					sideOffset={5}
					collisionPadding={8}
					className="sf-select-content"
					style={{ maxHeight: "min(" + menuMaxHeight + "px, var(--radix-select-content-available-height))" }}
				>
					<Menu.Viewport>
						{options.map((o) => (
							<Menu.Item key={o.value} value={"v" + o.value} className="option">
								<Menu.ItemText>{o.label}</Menu.ItemText>
								<small>{o.suffix}</small>
								<Menu.ItemIndicator>
									<Check />
								</Menu.ItemIndicator>
							</Menu.Item>
						))}
					</Menu.Viewport>
				</Menu.Content>
			</Menu.Portal>
		</Menu.Root>
	);
}

/** 弹层关闭时恢复打开详情的仓库焦点。 */
export function Modal({
	title,
	children,
	onClose,
}: {
	title: string;
	children: ReactNode;
	onClose: () => void;
}) {
	const trigger = useRef(document.activeElement);
	return (
		<Dialog.Root
			open
			onOpenChange={(v) => {
				if (!v) onClose();
			}}
		>
			<Dialog.Portal>
				<Dialog.Overlay className="scrim" />
				<Dialog.Content
					className="details sf-modal"
					data-size="form"
					aria-describedby={undefined}
					onCloseAutoFocus={(e) => {
						e.preventDefault();
						if (trigger.current instanceof HTMLElement) trigger.current.focus();
					}}
				>
					<Dialog.Title className="sf-modal-title">{title}</Dialog.Title>
					<Dialog.Close className="close" aria-label="关闭">
						<X />
					</Dialog.Close>
					<div className="sf-modal-slot">{children}</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
