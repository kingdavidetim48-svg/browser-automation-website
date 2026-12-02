import type { Stagehand } from "@browserbasehq/stagehand"

export async function agent({
  stagehand,
  instruction,
}: {
  stagehand: Stagehand
  instruction: string
}) {
  if (!instruction || !instruction.trim()) {
    throw new Error("Agent node requires an instruction. Configure it in the Editor panel.")
  }

  const geminiKey =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GOOGLE_API_KEY
  const openaiKey = process.env.OPENAI_API_KEY
  const anthropicKey = process.env.ANTHROPIC_API_KEY

  const model = geminiKey
    ? { modelName: "google/gemini-2.5-flash" as const, apiKey: geminiKey }
    : openaiKey
      ? { modelName: "openai/gpt-4o-mini" as const, apiKey: openaiKey }
      : anthropicKey
        ? { modelName: "anthropic/claude-sonnet-4-20250514" as const, apiKey: anthropicKey }
        : null

  if (!model) {
    throw new Error(
      "Agent node requires an AI provider API key (GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY). Add one to .env.local."
    )
  }

  // Use provider/model format required by Stagehand 3.7.3.
  const result = await stagehand
    .agent({ model })
    .execute({
      instruction: instruction.trim(),
      maxSteps: 20,
    })

  if (!result.success) {
    throw new Error(result.message || "Agent failed to complete the instruction.")
  }

  return {
    success: result.success,
    message: result.message,
    completed: result.completed,
  }
}
