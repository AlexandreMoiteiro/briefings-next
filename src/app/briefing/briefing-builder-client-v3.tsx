"use client";
import { useEffect, useState } from "react";
import { BriefingBuilderClient } from "./briefing-builder-client";
import { setMissionObjectivesPdf } from "@/lib/briefing-enhancements-store";

export function BriefingBuilderClientV3() {
  const [objectivesName, setObjectivesName] = useState("");
  useEffect(() => () => setMissionObjectivesPdf(null), []);
  const objectivesUpload = (
    <div className="mt-6 border-t border-zinc-200 pt-6">
      <h3 className="text-lg font-semibold tracking-tight text-zinc-950">
        Mission objectives PDF
      </h3>
      <p className="mt-1 text-sm leading-6 text-zinc-500">
        Optional. The selected PDF is inserted directly after the mission
        summary.
      </p>
      <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 px-5 py-6 text-center hover:bg-zinc-100">
        <span className="text-sm font-semibold text-zinc-950">
          {objectivesName || "Choose mission objectives PDF"}
        </span>
        <span className="mt-1 text-xs text-zinc-500">PDF only</span>
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            setMissionObjectivesPdf(file);
            setObjectivesName(file?.name ?? "");
            event.currentTarget.value = "";
          }}
        />
      </label>
      {objectivesName ? (
        <button
          type="button"
          onClick={() => {
            setMissionObjectivesPdf(null);
            setObjectivesName("");
          }}
          className="mt-3 rounded-xl border border-zinc-200 px-3 py-2 text-sm font-medium text-red-600"
        >
          Remove objectives PDF
        </button>
      ) : null}
    </div>
  );

  return <BriefingBuilderClient>{objectivesUpload}</BriefingBuilderClient>;
}
