import type { Stagehand } from "@browserbasehq/stagehand"

export async function act({
  stagehand,
  instruction,
}: {
  stagehand: Stagehand
  instruction: string
}) {
  if (!instruction || !instruction.trim()) {
    throw new Error("Act node requires an instruction. Configure it in the Editor panel.")
  }

  const result = await stagehand.act(instruction.trim())

  if (!result.success) {
    throw new Error(result.message || `Action failed: "${instruction.trim()}"`)
  }

  // awaitActivePage waits up to 10 s for the page to be available after
  // the act — it may have navigated or opened a new context.
  const page = await stagehand.context.awaitActivePage(10_000)

  return {
    success: result.success,
    message: result.message,
    url: page.url(),
  }
}
