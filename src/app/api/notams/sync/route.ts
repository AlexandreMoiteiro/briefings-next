import { runDeltaSync } from "@/lib/notac-delta-workflow";

export const maxDuration = 60;

export async function POST(request: Request) {
  return runDeltaSync(request);
}
