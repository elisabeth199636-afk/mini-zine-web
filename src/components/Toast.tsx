import React from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export interface ToastMessage {
  id: string;
  type: "info" | "success" | "warning" | "error";
  text: string;
}

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-container">
      {toasts.map((t) => (
        <div key={t.id} className={`toast-item ${t.type}`}>
          {t.type === "success" && <CheckCircle2 size={16} color="#22c55e" />}
          {t.type === "error" && <AlertCircle size={16} color="#ef4444" />}
          {t.type === "warning" && <AlertCircle size={16} color="#f59e0b" />}
          {t.type === "info" && <Info size={16} color="#279eff" />}
          <span style={{ flex: 1, lineHeight: 1.4 }}>{t.text}</span>
          <button
            type="button"
            className="btn btn-ghost btn-icon-sm"
            onClick={() => onDismiss(t.id)}
            aria-label="关闭提示"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};
