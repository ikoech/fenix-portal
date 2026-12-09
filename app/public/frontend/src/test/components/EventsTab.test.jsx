import React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import EventsTab from '../../components/EventsTab'

const eventsApi = vi.hoisted(() => ({
  fetchEvents: vi.fn(),
  fetchEventSignupSummary: vi.fn(),
  createEventSignup: vi.fn(),
  deleteEventSignup: vi.fn(),
  addEventGuest: vi.fn(),
  removeEventGuest: vi.fn(),
  reportEventAbsence: vi.fn(),
  deleteEventAbsence: vi.fn(),
}))
const { fetchMembers } = vi.hoisted(() => ({ fetchMembers: vi.fn() }))

vi.mock('../../api/events', () => eventsApi)
vi.mock('../../api/members', () => ({ fetchMembers }))

const event = {
  id: 42,
  title: { rendered: 'Fenixmöte' },
  acf: {
    event_date: '20270115',
    event_time: '08:00',
    location: 'Norrköping',
    max_attendees: '20',
    description: '',
  },
}

function signupSummary(signupId = 9) {
  return {
    counts: { 42: signupId ? 1 : 0 },
    signupIds: signupId ? { 42: signupId } : {},
    breakdown: { 42: { members: signupId ? 1 : 0, guests: 0 } },
    attendees: { 42: [] },
    cancelled: { 42: [] },
    absences: { 42: [] },
    myAbsences: {},
  }
}

beforeEach(() => {
  Object.values(eventsApi).forEach(mock => mock.mockReset())
  fetchMembers.mockReset()
  eventsApi.fetchEvents.mockResolvedValue([event])
  eventsApi.fetchEventSignupSummary.mockResolvedValue(signupSummary())
  fetchMembers.mockResolvedValue([])
  sessionStorage.setItem('fenix_auth', 'Bearer test-token')
})

test('cancels a signup after the user confirms', async () => {
  const user = userEvent.setup()
  eventsApi.deleteEventSignup.mockResolvedValue({ deleted: true })
  eventsApi.fetchEventSignupSummary
    .mockResolvedValueOnce(signupSummary())
    .mockResolvedValueOnce(signupSummary(null))
  render(<EventsTab user={{ id: 3, roles: [] }} onRequireLogin={vi.fn()} />)

  await screen.findByText('✓ Anmäld')
  await user.click(screen.getByRole('button', { name: 'Avboka' }))
  const dialog = screen.getByRole('alertdialog')
  await user.click(within(dialog).getByRole('button', { name: 'Avboka' }))

  await waitFor(() => {
    expect(eventsApi.deleteEventSignup).toHaveBeenCalledWith('Bearer test-token', 9)
  })
  expect(eventsApi.fetchEventSignupSummary).toHaveBeenCalledTimes(2)
  expect(await screen.findByRole('button', { name: 'Anmäl dig →' })).toBeTruthy()
})

test('does not cancel a signup when the confirmation is declined', async () => {
  const user = userEvent.setup()
  render(<EventsTab user={{ id: 3, roles: [] }} onRequireLogin={vi.fn()} />)

  await user.click(await screen.findByRole('button', { name: 'Avboka' }))
  await user.click(screen.getByRole('button', { name: 'Avbryt' }))

  expect(eventsApi.deleteEventSignup).not.toHaveBeenCalled()
  expect(screen.getByText('✓ Anmäld')).toBeTruthy()
})

test('admin can remove guests but cannot sign up other members from the meeting card', async () => {
  const user = userEvent.setup()
  fetchMembers.mockResolvedValue([{ id: 3, name: 'Member Three' }, { id: 4, name: 'Member Four' }])
  eventsApi.fetchEventSignupSummary.mockResolvedValue({
    ...signupSummary(null),
    attendees: { 42: [
      { id: 3, name: 'Member Three', type: 'member', signup_id: 9 },
      { id: 'guest-1', name: 'Guest One', type: 'guest', signup_id: 9, inviter_id: 3, status: 'active' },
    ] },
    autoPending: { 42: [4] },
  })
  eventsApi.createEventSignup.mockResolvedValue({ id: 10 })
  eventsApi.removeEventGuest.mockResolvedValue({ removed: true })
  render(<EventsTab user={{ id: 1, roles: ['administrator'] }} onRequireLogin={vi.fn()} />)

  expect(await screen.findByText(/1 medlem kunde inte anmälas automatiskt/)).toBeTruthy()
  expect(screen.queryByText('Member Three · Medlem')).toBeNull()
  expect(screen.getByText('Guest One · Gäst')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Avboka medlem' })).toBeNull()
  expect(screen.queryByLabelText('Lägg till medlem')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Anmäl medlem' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Anmäl dig →' }))
  await waitFor(() => expect(eventsApi.createEventSignup).toHaveBeenCalledWith('Bearer test-token', 42))
  await user.click(screen.getByRole('button', { name: 'Ta bort gäst' }))
  await waitFor(() => expect(eventsApi.removeEventGuest).toHaveBeenCalledWith('Bearer test-token', 9, 'guest-1'))
  expect(eventsApi.deleteEventSignup).not.toHaveBeenCalled()
})

test('a signed-up admin can cancel their own signup', async () => {
  const user = userEvent.setup()
  eventsApi.fetchEventSignupSummary.mockResolvedValue({
    ...signupSummary(),
    attendees: { 42: [{ id: 3, name: 'Member Three', type: 'member', signup_id: 10 }] },
  })
  eventsApi.deleteEventSignup.mockResolvedValue({ cancelled: true })
  render(<EventsTab user={{ id: 1, roles: ['administrator'] }} onRequireLogin={vi.fn()} />)

  await user.click(await screen.findByRole('button', { name: 'Avboka' }))
  expect(screen.queryByText('Administrera deltagare')).toBeNull()
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Avboka' }))
  await waitFor(() => expect(eventsApi.deleteEventSignup).toHaveBeenCalledWith('Bearer test-token', 9))
  expect(screen.queryByRole('button', { name: 'Avboka medlem' })).toBeNull()
})

test('a cancelled host can still see and remove an independent guest', async () => {
  const user = userEvent.setup()
  eventsApi.fetchEventSignupSummary.mockResolvedValue({
    ...signupSummary(null),
    attendees: { 42: [{ id: 'guest-1', name: 'Guest One', type: 'guest', status: 'active', inviter_id: 3, signup_id: 9 }] },
  })
  eventsApi.removeEventGuest.mockResolvedValue({ removed: true })
  render(<EventsTab user={{ id: 3, roles: [] }} onRequireLogin={vi.fn()} />)

  expect(await screen.findByText('Guest One')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Ta bort' }))
  await waitFor(() => expect(eventsApi.removeEventGuest).toHaveBeenCalledWith('Bearer test-token', 9, 'guest-1'))
})

test('reports an absence with a substitute who is not in the member list', async () => {
  const user = userEvent.setup()
  fetchMembers.mockResolvedValue([{ id: 8, name: 'Existing Member' }])
  eventsApi.fetchEventSignupSummary.mockResolvedValue(signupSummary(null))
  eventsApi.reportEventAbsence.mockResolvedValue({})
  render(<EventsTab user={{ id: 3, roles: [] }} onRequireLogin={vi.fn()} />)

  await user.click(await screen.findByRole('button', { name: 'Meddela frånvaro' }))
  const input = screen.getByRole('textbox', { name: 'Ersättare (valfritt)' })
  expect(input.getAttribute('list')).toBeNull()
  await user.type(input, 'Extern Ersättare')
  await user.click(screen.getByRole('button', { name: 'Spara frånvaro' }))
  await waitFor(() => expect(eventsApi.reportEventAbsence).toHaveBeenCalledWith('Bearer test-token', 42, 'Extern Ersättare'))
})

test('prefills an existing substitute name when editing an absence', async () => {
  const user = userEvent.setup()
  eventsApi.fetchEventSignupSummary.mockResolvedValue({
    ...signupSummary(null),
    myAbsences: { 42: { substitute: { id: 8, name: 'Tidigare Ersättare' } } },
  })
  eventsApi.reportEventAbsence.mockResolvedValue({})
  render(<EventsTab user={{ id: 3, roles: [] }} onRequireLogin={vi.fn()} />)

  await user.click(await screen.findByRole('button', { name: 'Ändra' }))
  const input = screen.getByRole('textbox', { name: 'Ersättare (valfritt)' })
  expect(input.value).toBe('Tidigare Ersättare')
  await user.clear(input)
  await user.click(screen.getByRole('button', { name: 'Spara frånvaro' }))
  await waitFor(() => expect(eventsApi.reportEventAbsence).toHaveBeenCalledWith('Bearer test-token', 42, ''))
})
