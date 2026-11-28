import type { Toast } from "../game/engine";

export default function Toasts({ toasts, accent }: { toasts: Toast[]; accent: string }) {
  if (!toasts.length) return null;
  return (
    <div className="toasts">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast ${toast.tone}`} style={{ borderColor: `${accent}33` }}>
          <div className="toast-kicker">{toast.kicker}</div>
          <div className="toast-title">{toast.title}</div>
          {toast.body && <p>{toast.body}</p>}
          <span className="toast-line" style={{ background: accent }} />
        </div>
      ))}
    </div>
  );
}
