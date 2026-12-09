import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import Header from '../../components/Header'
import DocumentsTab from '../../components/DocumentsTab'

const documentsApi = vi.hoisted(() => ({
  fetchDocuments: vi.fn(),
  createDocument: vi.fn(),
  deleteDocument: vi.fn(),
  downloadDocument: vi.fn(),
}))
vi.mock('../../api/documents', () => documentsApi)

test('the Swedish navigation opens the existing documents tab', async () => {
  const user = userEvent.setup()
  const setActiveTab = vi.fn()
  render(<Header user={{ name: 'Test' }} showTabs activeTab="start" setActiveTab={setActiveTab} />)

  await user.click(screen.getByRole('button', { name: 'Öppna fler navigeringsalternativ' }))
  await user.click(screen.getByRole('button', { name: 'Dokument' }))
  expect(setActiveTab).toHaveBeenCalledWith('Documents')
  expect(screen.getByRole('button', { name: 'Öppna fler navigeringsalternativ' }).getAttribute('aria-expanded')).toBe('false')
})

test('the documents page uses a Swedish title and loading message', async () => {
  const previousTitle = document.title
  let resolveDocuments
  documentsApi.fetchDocuments.mockReturnValue(new Promise(resolve => { resolveDocuments = resolve }))
  const { unmount } = render(<DocumentsTab authHeader="Bearer test-token" />)

  expect(document.title).toBe('Dokument – Fenix medlemsportal')
  expect(screen.getByRole('heading', { name: 'Dokument' })).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('Laddar...')
  resolveDocuments([])
  await waitFor(() => expect(screen.getByText('Inga dokument har laddats upp ännu.')).toBeTruthy())
  unmount()
  expect(document.title).toBe(previousTitle)
})

test('the Swedish file picker validates and submits an upload', async () => {
  const user = userEvent.setup()
  documentsApi.fetchDocuments.mockResolvedValue([])
  documentsApi.createDocument.mockResolvedValue({ id: 1, title: 'Anteckningar', upload_date: '20270101' })
  render(<DocumentsTab authHeader="Bearer test-token" />)

  await user.click(screen.getByRole('button', { name: '+ Ladda upp dokument' }))
  expect(screen.getByText('Välj fil')).toBeTruthy()
  expect(screen.getByText('Ingen fil vald')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Ladda upp', exact: true }))
  expect(screen.getByRole('alert').textContent).toBe('Ange ett filnamn och välj en fil.')

  const file = new File(['test'], 'anteckningar.pdf', { type: 'application/pdf' })
  await user.type(screen.getByLabelText('Dokumentnamn *'), 'Anteckningar')
  await user.upload(screen.getByLabelText('Fil * (max 10 MB)'), file)
  expect(screen.getByText('anteckningar.pdf')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Ladda upp', exact: true }))
  await waitFor(() => expect(documentsApi.createDocument).toHaveBeenCalledWith('Bearer test-token', 'Anteckningar', file))
  expect(await screen.findByText('Dokumentet har laddats upp.')).toBeTruthy()
})
