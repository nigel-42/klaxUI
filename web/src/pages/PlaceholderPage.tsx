export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-6">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-mute">This screen lands in a later MVP commit.</p>
    </div>
  );
}
