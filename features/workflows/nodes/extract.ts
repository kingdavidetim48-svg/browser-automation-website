import type { Stagehand } from "@browserbasehq/stagehand"

export async function extract({
  stagehand,
  instruction,
}: {
  stagehand: Stagehand
  instruction: string
}) {
  if (!instruction || !instruction.trim()) {
    throw new Error("Extract node requires an instruction. Configure it in the Editor panel.")
  }

  // extract(instruction) returns { extraction: string } (defaultExtractSchema).
  const result = await stagehand.extract(instruction.trim())
  const raw =
    typeof result === "object" && result !== null && "extraction" in result
      ? (result as { extraction?: unknown }).extraction
      : result

  const extraction =
    typeof raw === "string"
      ? raw.trim()
      : raw != null
        ? JSON.stringify(raw)
        : ""

  if (!extraction) {
    throw new Error(`Extract returned an empty result for: "${instruction.trim()}"`)
  }

  return { extraction }
}
