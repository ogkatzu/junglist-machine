import { fireEvent, render, screen, within } from '@testing-library/react'
import { vi } from 'vitest'
import { ProjectsPanel, type ProjectsPanelProps } from './ProjectsPanel'
import { formatWhen } from './when'
import { Header } from './Header'

const NOW = new Date(2026, 11, 17, 18, 30).getTime()
const projects = [
  { id: 'p2', name: 'Night Bus', updatedAt: new Date(2026, 11, 17, 18, 20).getTime() },
  { id: 'p1', name: 'Amen Study', updatedAt: new Date(2026, 11, 15, 9, 5).getTime() },
  { id: 'p0', name: 'Old One', updatedAt: new Date(2025, 2, 3, 9, 5).getTime() },
]

function setup(over: Partial<ProjectsPanelProps> = {}) {
  const props: ProjectsPanelProps = {
    projects,
    currentId: 'p1',
    currentName: 'Amen Study',
    storageOff: false,
    message: null,
    now: NOW,
    onOpen: vi.fn(),
    onNew: vi.fn(),
    onRename: vi.fn(),
    onDuplicate: vi.fn(),
    onDelete: vi.fn(),
    onExport: vi.fn(),
    onImport: vi.fn(),
    onClose: vi.fn(),
    ...over,
  }
  render(<ProjectsPanel {...props} />)
  return props
}
const key = (name: string) => screen.getByRole('button', { name })
const rows = () => within(screen.getByRole('list', { name: 'Projects' })).getAllByRole('listitem')

test('dates read as today with a time, or a day and month', () => {
  expect(formatWhen(projects[0].updatedAt, NOW)).toBe('TODAY 18:20')
  expect(formatWhen(projects[1].updatedAt, NOW)).toBe('15 DEC')
  expect(formatWhen(projects[2].updatedAt, NOW)).toBe('3 MAR 2025')
})

test('lists projects newest first, the open one marked', () => {
  setup()
  expect(screen.getByRole('dialog', { name: 'Projects' })).toBeInTheDocument()
  expect(rows().map((r) => r.textContent)).toEqual(['NIGHT BUSTODAY 18:20', 'AMEN STUDY15 DEC', 'OLD ONE3 MAR 2025'])
  expect(within(rows()[1]).getByRole('button')).toHaveAttribute('aria-current', 'true')
})

test('an open project not written yet still shows, at the top', () => {
  setup({ currentId: 'fresh', currentName: 'Untitled' })
  expect(rows()[0].textContent).toBe('UNTITLEDNOT SAVED YET')
})

test('the open row shows the name being typed, not the stored one', () => {
  setup({ currentName: 'Amen Study 2' })
  expect(rows()[1].textContent).toBe('AMEN STUDY 215 DEC')
})

test('pressing a row opens that project', () => {
  const p = setup()
  fireEvent.click(within(rows()[0]).getByRole('button'))
  expect(p.onOpen).toHaveBeenCalledWith('p2')
})

test('NEW and DUPLICATE call through', () => {
  const p = setup()
  fireEvent.click(key('NEW'))
  fireEvent.click(key('DUPLICATE'))
  expect(p.onNew).toHaveBeenCalled()
  expect(p.onDuplicate).toHaveBeenCalled()
})

test('EXPORT FILE asks for a file name, starting from the project name', () => {
  const p = setup()
  fireEvent.click(key('EXPORT FILE'))
  const box = screen.getByRole('textbox', { name: 'Export file name' })
  expect(box).toHaveValue('Amen Study')
  expect(p.onExport).not.toHaveBeenCalled()
  fireEvent.change(box, { target: { value: 'DUB MIX' } })
  fireEvent.keyDown(box, { key: 'Enter' })
  expect(p.onExport).toHaveBeenCalledWith('DUB MIX')
  expect(p.onRename).not.toHaveBeenCalled()
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
})

test('EXPORT FILE: Esc cancels without exporting or closing the panel', () => {
  const p = setup()
  fireEvent.click(key('EXPORT FILE'))
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Export file name' }), { key: 'Escape' })
  expect(p.onExport).not.toHaveBeenCalled()
  expect(p.onClose).not.toHaveBeenCalled()
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
})

test('RENAME: Enter commits, up to 32 characters', () => {
  const p = setup()
  fireEvent.click(key('RENAME'))
  const box = screen.getByRole('textbox', { name: 'Project name' })
  expect(box).toHaveValue('Amen Study')
  expect(box).toHaveAttribute('maxLength', '32')
  fireEvent.change(box, { target: { value: 'Rinse Out' } })
  fireEvent.keyDown(box, { key: 'Enter' })
  expect(p.onRename).toHaveBeenCalledWith('Rinse Out')
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
})

test('RENAME: Esc cancels without closing the panel', () => {
  const p = setup()
  fireEvent.click(key('RENAME'))
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Project name' }), { key: 'Escape' })
  expect(p.onRename).not.toHaveBeenCalled()
  expect(p.onClose).not.toHaveBeenCalled()
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
})

test('DELETE asks SURE? and needs a second press', () => {
  const p = setup()
  fireEvent.click(key('DELETE'))
  expect(p.onDelete).not.toHaveBeenCalled()
  fireEvent.click(key('SURE?'))
  expect(p.onDelete).toHaveBeenCalledTimes(1)
})

test('IMPORT FILE hands over the chosen file', () => {
  const p = setup()
  const f = new File(['{}'], 'tune.jungle')
  fireEvent.change(screen.getByLabelText('Choose a project file'), { target: { files: [f] } })
  expect(p.onImport).toHaveBeenCalledWith(f)
})

test('Esc and CLOSE shut the panel', () => {
  const p = setup()
  fireEvent.click(key('CLOSE'))
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  expect(p.onClose).toHaveBeenCalledTimes(2)
})

test('with storage refused, the panel says so plainly', () => {
  setup({ storageOff: true, projects: [], currentId: 'x', currentName: 'Untitled' })
  expect(screen.getByText("This browser isn't keeping your work. Use EXPORT FILE to keep a copy.")).toBeInTheDocument()
})

test('a message, like a refused import, is shown', () => {
  setup({ message: "That isn't a Junglist Machine project file." })
  expect(screen.getByRole('alert')).toHaveTextContent("That isn't a Junglist Machine project file.")
})

test('the header name is a key that opens the panel, with the save readout beside it', () => {
  const onProjects = vi.fn()
  render(<Header projectName="Night Bus" saveStatus="saving" onProjects={onProjects} view="steps" onView={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Projects: NIGHT BUS' }))
  expect(onProjects).toHaveBeenCalled()
  expect(screen.getByText('NIGHT BUS ▾')).toBeInTheDocument()
  expect(screen.getByLabelText('Save status')).toHaveTextContent('SAVING')
})
