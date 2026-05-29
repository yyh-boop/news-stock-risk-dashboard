import type { AppModuleId } from "./ModuleNav";
import { RISK_WORKFLOW_STEPS } from "../../constants/tencentProfile";
import "./RiskWorkflowBar.css";

type Props = {
  active: AppModuleId;
  onChange: (id: AppModuleId) => void;
  hasIdentification: boolean;
  hasAssessment: boolean;
};

export function RiskWorkflowBar({
  active,
  onChange,
  hasIdentification,
  hasAssessment,
}: Props) {
  return (
    <div className="risk-workflow-bar" role="navigation" aria-label="风险管理流程">
      {RISK_WORKFLOW_STEPS.map(({ id, step, label, desc }, idx) => {
        const isActive = active === id;
        const done =
          (id === "identification" && hasIdentification) ||
          (id === "assessment" && hasAssessment) ||
          (id === "response" && hasAssessment);
        return (
          <div key={id} className="risk-workflow-item-wrap">
            {idx > 0 ? <span className="risk-workflow-connector" aria-hidden /> : null}
            <button
              type="button"
              className={`risk-workflow-item ${isActive ? "is-active" : ""} ${done ? "is-done" : ""}`}
              aria-current={isActive ? "step" : undefined}
              onClick={() => onChange(id)}
            >
              <span className="risk-workflow-step">{step}</span>
              <span className="risk-workflow-text">
                <span className="risk-workflow-label">{label}</span>
                <span className="risk-workflow-desc">{desc}</span>
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
