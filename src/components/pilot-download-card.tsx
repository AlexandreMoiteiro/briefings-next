type PilotDownloadCardProps = {
  value: string;
  onChange: (value: string) => void;
  documentLabel: string;
};

export function PilotDownloadCard({
  value,
  onChange,
  documentLabel,
}: PilotDownloadCardProps) {
  return (
    <section className="pilotbar"><label className="block space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
            Pilot for {documentLabel} PDF <span className="text-red-600">*</span>
          </span>
          <input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            required
            autoComplete="name"
            className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-900 outline-none transition focus:border-zinc-950"
            placeholder="Required for download"
          />
        </label>

        <p>Use your real name. False names may temporarily disable PDF export.</p>
    </section>
  );
}
