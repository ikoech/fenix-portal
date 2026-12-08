import React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import AdminTab from '../../components/AdminTab'

const adminApi = vi.hoisted(() => ({
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
  fetchAllWithCount: vi.fn(),
}))
const membersApi = vi.hoisted(() => ({
  updateMember: vi.fn(),
  deleteMember: vi.fn(),
}))

vi.mock('../../api/admin', () => adminApi)
vi.mock('../../api/members', () => membersApi)

const member = { id: 42, name: 'Test Member', email: 'member@example.test', acf: {} }
const event = { id: 9, title: { rendered: 'Test Event' }, acf: {} }

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.setItem('fenix_auth', 'Bearer test-token')
  adminApi.fetchAllWithCount.mockImplementation(endpoint => Promise.resolve(
    endpoint === 'users' ? [member] : endpoint === 'event' ? [event] : []
  ))
  membersApi.deleteMember.mockResolvedValue({ deleted: true })
  adminApi.deleteEvent.mockResolvedValue({ deleted: true })
})

test('confirms and removes a member from the admin list', async () => {
  const user = userEvent.setup()
  render(<AdminTab user={{ id: 1, roles: ['administrator'] }} />)

  await user.click(await screen.findByRole('button', { name: 'Medlemmar' }))
  const row = screen.getByRole('row', { name: /Test Member/ })
  await user.click(within(row).getByRole('button', { name: 'Ta bort' }))

  const dialog = screen.getByRole('alertdialog')
  await user.click(within(dialog).getByRole('button', { name: 'Ta bort medlem' }))

  await waitFor(() => {
    expect(membersApi.deleteMember).toHaveBeenCalledWith('Bearer test-token', 42)
    expect(screen.queryByText('Test Member')).toBeNull()
  })
})

test('confirms and removes an event from the admin list', async () => {
  const user = userEvent.setup()
  render(<AdminTab user={{ id: 1, roles: ['administrator'] }} />)

  await user.click(await screen.findByRole('button', { name: 'Evenemang' }))
  const row = screen.getByRole('row', { name: /Test Event/ })
  await user.click(within(row).getByRole('button', { name: 'Ta bort' }))

  const dialog = screen.getByRole('alertdialog')
  await user.click(within(dialog).getByRole('button', { name: 'Ta bort evenemang' }))

  await waitFor(() => {
    expect(adminApi.deleteEvent).toHaveBeenCalledWith('Bearer test-token', 9)
    expect(screen.queryByText('Test Event')).toBeNull()
  })
})
