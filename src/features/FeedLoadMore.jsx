import { radius, spacing, fontSize } from "../theme-tokens";

export function FeedLoadMore({ theme, loading, onLoadMore, show }) {
  if (!show) return null;
  return (
    <div style={{ padding: `${spacing.md}px ${spacing.xl}px ${spacing.xxl}px`, textAlign: "center" }}>
      <button
        type="button"
        className="btn-tap"
        disabled={loading}
        onClick={onLoadMore}
        style={{
          padding: `${spacing.sm + 2}px ${spacing.xxl}px`,
          borderRadius: radius.xl,
          border: `1px solid ${theme.sep ?? "rgba(0,0,0,.1)"}`,
          background: theme.input ?? "rgba(0,0,0,.04)",
          color: theme.text ?? "#000",
          fontSize: fontSize.base,
          cursor: loading ? "wait" : "pointer",
          opacity: loading ? 0.7 : 1,
        }}
      >
        {loading ? "Загрузка…" : "Загрузить ещё"}
      </button>
    </div>
  );
}
