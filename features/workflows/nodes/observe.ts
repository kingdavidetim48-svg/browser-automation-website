import type { Stagehand } from "@browserbasehq/stagehand"

export async function observe({
  stagehand,
  instruction,
}: {
  stagehand: Stagehand
  instruction: string
}) {
  if (!instruction || !instruction.trim()) {
    throw new Error("Observe node requires an instruction. Configure it in the Editor panel.")
  }

  // observe(instruction, options?) — returns Action[] where Action has
  // { selector, description, method?, arguments? }
  const results = await stagehand.observe(instruction.trim())

  const matches = results.map(({ selector, description }) => ({
    selector,
    description,
  }))

  return { matches }
}
