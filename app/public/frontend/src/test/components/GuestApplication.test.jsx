import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import GuestApplication from '../../components/GuestApplication'

const { fetchGuestRegistrationOptions, submitGuestRegistration } = vi.hoisted(() => ({
  fetchGuestRegistrationOptions: vi.fn(),
  submitGuestRegistration: vi.fn(),
}))

vi.mock('../../api/guestRegistration', () => ({
  fetchGuestRegistrationOptions,
  submitGuestRegistration,
}))

const meetings = [{
  id: 42,
  title: 'Fenixmöte',
  date: '20270115',
  time: '08:00',
  location: 'Norrköping',
  hosts: [{ id: 7, name: 'Anna Andersson', company: 'Fenix AB' }],
}]

beforeEach(() => {
  fetchGuestRegistrationOptions.mockReset()
  submitGuestRegistration.mockReset()
  fetchGuestRegistrationOptions.mockResolvedValue(meetings)
})

async function completeForm(user) {
  await user.type(screen.getByLabelText(/Namn \(Gäst\)/), 'Ada Lovelace')
  await user.type(screen.getByLabelText(/Mejladress/), 'ada@example.com')
  await user.type(screen.getByLabelText(/Telefonnummer/), '0701234567')
  await user.type(screen.getByLabelText(/Bransch\/expertområde/), 'Teknik')
  await user.selectOptions(screen.getByLabelText(/Vilket möte/), '42')
  await user.selectOptions(screen.getByLabelText(/Vem har bjudit in dig/), '7')
  await user.click(screen.getByRole('checkbox'))
}

test('submits a guest registration and displays the acknowledgement', async () => {
  const user = userEvent.setup()
  submitGuestRegistration.mockResolvedValue({
    message: 'Din gästanmälan är registrerad. En bekräftelse har skickats till din e-post.',
    email_status: { guest: true, inviter: true, team_lead: true },
  })
  render(<GuestApplication />)

  await screen.findByLabelText(/Namn \(Gäst\)/)
  await completeForm(user)
  await user.click(screen.getByRole('button', { name: 'Skicka' }))

  await waitFor(() => {
    expect(submitGuestRegistration).toHaveBeenCalledWith({
      name: 'Ada Lovelace',
      company: '',
      email: 'ada@example.com',
      phone: '0701234567',
      industry: 'Teknik',
      event_id: 42,
      inviter_id: 7,
      consent: true,
    })
  })
  expect(await screen.findByRole('heading', { name: 'Tack, din anmälan är klar!' })).toBeTruthy()
})

test('keeps the registration form and shows an API error', async () => {
  const user = userEvent.setup()
  submitGuestRegistration.mockRejectedValue(new Error('Mötet är fullbokat.'))
  render(<GuestApplication />)

  await screen.findByLabelText(/Namn \(Gäst\)/)
  await completeForm(user)
  await user.click(screen.getByRole('button', { name: 'Skicka' }))

  expect(await screen.findByText('Mötet är fullbokat.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Skicka' })).not.toHaveProperty('disabled', true)
  expect(screen.getByLabelText(/Namn \(Gäst\)/).value).toBe('Ada Lovelace')
})
