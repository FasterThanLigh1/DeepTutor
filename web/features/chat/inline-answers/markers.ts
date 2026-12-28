/**
 * A marker the assistant can write to ask for a written answer:
 *
 *     [[answer:q1]]
 *
 * The renderer swaps it for an answer card; the model keeps writing its normal
 * reply and never pauses. The marker belongs on its own line below the
 * question, but models also bold it or put it on the question's line. The card
 * then goes right below that line.
 */
const MARKER_RE =
  /[ \t]*(?<!`)(\*\*|__|\*|_)?\[\[answer:([A-Za-z0-9_-]+)\]\]:?\1(?!`):?[ \t]*/g
const CODE_FENCE_RE = /^[ \t]*(`{3,}|~{3,})/
const TABLE_ROW_RE = /^[ \t]*\|/
const LIST_OR_QUOTE_PREFIX_RE = /^[ \t]*(?:(?:[-*+>]|\d+[.)])[ \t]+)*/
const ONLY_PREFIX_RE = /^[ \t]*(?:(?:[-*+>]|\d+[.)])[ \t]*)*$/

export type AnswerMarkerPart = { type: 'text'; content: string } | { type: 'answer'; id: string }

export function hasAnswerMarker(content: string): boolean {
  return splitAnswerMarkers(content).some(part => part.type === 'answer')
}

function extractMarkers(line: string): { text: string; ids: string[] } {
  const prefix = LIST_OR_QUOTE_PREFIX_RE.exec(line)?.[0] ?? ''
  const body = line.slice(prefix.length)
  const ids: string[] = []
  const question = body.replace(MARKER_RE, (match, _emphasis, id: string, offset: number) => {
    ids.push(id)
    const before = body[offset - 1]
    const after = body[offset + match.length]
    const joinsWords = before && after && !/[*_]/.test(before + after)
    return joinsWords ? ' ' : ''
  })
  const text = prefix + question
  return { text: ONLY_PREFIX_RE.test(text) ? '' : text, ids }
}

export function splitAnswerMarkers(content: string): AnswerMarkerPart[] {
  const parts: AnswerMarkerPart[] = []
  let pendingText = ''
  let openFence = ''

  const flushText = () => {
    if (pendingText) parts.push({ type: 'text', content: pendingText })
    pendingText = ''
  }

  for (const lineWithBreak of content.split(/(?<=\n)/)) {
    const line = lineWithBreak.replace(/\r?\n$/, '')
    const lineBreak = lineWithBreak.slice(line.length)
    const fence = CODE_FENCE_RE.exec(line)?.[1] ?? ''
    const isLiteral = Boolean(openFence || fence) || TABLE_ROW_RE.test(line)

    if (!openFence) openFence = fence
    else if (fence.startsWith(openFence)) openFence = ''

    const { text, ids } = isLiteral ? { text: line, ids: [] } : extractMarkers(line)
    if (!ids.length) {
      pendingText += lineWithBreak
      continue
    }
    pendingText += text
    flushText()
    for (const id of ids) parts.push({ type: 'answer', id })
    pendingText = lineBreak
  }
  flushText()
  return parts.length ? parts : [{ type: 'text', content }]
}
