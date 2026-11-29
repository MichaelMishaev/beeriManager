import { test, expect } from '@playwright/test'
import { readFileSync, readdirSync } from 'fs'
import { join, relative } from 'path'

// The meeting topics page takes its colours from the `ag` tokens in
// tailwind.config.ts. A raw hex colour in a component is a token that was skipped.

const MEETINGS = join(process.cwd(), 'src', 'components', 'features', 'meetings')
const HEX = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/

// SortToggle.tsx belongs to the admin meetings page, which was not redesigned.
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sources(path)
    if (!/\.tsx?$/.test(entry.name) || entry.name === 'SortToggle.tsx') return []
    return [path]
  })
}

test.describe('meeting topics page tokens', () => {
  test('no raw hex colours in the agenda components', () => {
    const files = [join(MEETINGS, 'MeetingAgendaPage.tsx'), ...sources(join(MEETINGS, 'agenda'))]
    expect(files.length).toBeGreaterThan(10)

    const matches = files.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, index) => (HEX.test(line) ? [`${relative(process.cwd(), file)}:${index + 1}`] : []))
    )

    expect(matches).toEqual([])
  })
})
