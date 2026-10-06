export function GenerationProgress({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-1.5" aria-live="polite">
      <div
        className="generation-progress-track"
        role="progressbar"
        aria-label={label}
        aria-valuetext="In progress"
      >
        <div className="generation-progress-bar" />
      </div>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
