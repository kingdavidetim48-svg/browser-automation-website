import type { Stagehand } from "@browserbasehq/stagehand"

export async function openUrl({
  stagehand,
  url,
}: {
  stagehand: Stagehand
  url: string
}) {
  const trimmed = url?.trim()
  if (!trimmed) {
    throw new Error("Open URL node requires a URL value. Configure it in the Editor panel.")
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`Open URL received an invalid URL: "${trimmed}"`)
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Open URL only supports http and https URLs (got "${parsed.protocol}")`)
  }

  // Use awaitActivePage() — the async version that waits for the page to be
  // ready. activePage() can return undefined during Browserbase session init.
  const page = await stagehand.context.awaitActivePage(30_000)

  await page.goto(parsed.toString(), { waitUntil: "load", timeoutMs: 30_000 })
  return { url: page.url(), title: await page.title() }
}
