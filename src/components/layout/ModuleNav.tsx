import "./ModuleNav.css";

export type AppModuleId =
  | "dashboard"
  | "identification"
  | "assessment"
  | "response";

type Props = {
  active: AppModuleId;
  onChange: (id: AppModuleId) => void;
};

const ITEMS: { id: AppModuleId; label: string; hint: string }[] = [
  { id: "dashboard", label: "市场看板", hint: "行情·K线·新闻" },
  { id: "identification", label: "市场风险识别", hint: "SWOT·三类风险" },
  { id: "assessment", label: "风险评估", hint: "概率×影响矩阵" },
  { id: "response", label: "风险应对", hint: "德尔菲·4T" },
];

export function ModuleNav({ active, onChange }: Props) {
  return (
    <nav className="module-nav" aria-label="功能模块">
      {ITEMS.map(({ id, label, hint }) => (
        <button
          key={id}
          type="button"
          className={`module-nav-item ${active === id ? "is-active" : ""}`}
          aria-current={active === id ? "page" : undefined}
          onClick={() => onChange(id)}
        >
          <span className="module-nav-label">{label}</span>
          <span className="module-nav-hint">{hint}</span>
        </button>
      ))}
    </nav>
  );
}
