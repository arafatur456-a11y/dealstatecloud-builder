export default function Loading() {
  return (
    <div className="grid animate-pulse gap-4" aria-busy="true">
      <div className="h-8 w-48 rounded-lg bg-raised" />
      <div className="h-28 rounded-xl bg-panel" />
      <div className="h-72 rounded-xl bg-panel" />
    </div>
  );
}
