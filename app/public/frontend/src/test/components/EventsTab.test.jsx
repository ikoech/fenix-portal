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
