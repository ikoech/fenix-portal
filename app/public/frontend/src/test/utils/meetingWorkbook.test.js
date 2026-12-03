import { test } from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import { buildMeetingWorkbook } from '../../utils/meetingWorkbook.js'

test('meeting workbook includes applicant and active guest sections', async () => {
  const buffer = await buildMeetingWorkbook({
    title: 'Fenixmöte',
    eventDate: '10 december 2026',
    members: [],
    attendees: [
      {
        type: 'guest',
        status: 'active',
        name: 'Guest One',
        company: 'Guest AB',
        industry: 'Ekonomi',
        inviter_name: 'Member One',
        email: 'guest@example.com',
      },
      { type: 'guest', status: 'rejected', name: 'Rejected Guest' },
    ],
    applicants: [{
      name: 'Applicant One',
      company: 'Applicant AB',
      expertise: 'AI',
      specific_search: 'Companies seeking AI tools',
    }],
  })
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer)
  const sheet = workbook.getWorksheet('Medlemmar')
  const rows = []
  sheet.eachRow(row => rows.push(row))

  const applicantTitle = rows.find(row => row.getCell(2).value === 'Ansökande medlemmar:')
  const guestTitle = rows.find(row => row.getCell(2).value === 'Gäster:')
  assert.ok(applicantTitle)
  assert.ok(guestTitle)
  assert.deepEqual(
    rows.find(row => row.number === applicantTitle.number + 1).values.slice(2, 6),
    ['Namn', 'Företag', 'Expertområde', 'Sök']
  )
  assert.deepEqual(
    rows.find(row => row.number === applicantTitle.number + 2).values.slice(2, 6),
    ['Applicant One', 'Applicant AB', 'AI', 'Companies seeking AI tools']
  )
  assert.deepEqual(
    rows.find(row => row.number === guestTitle.number + 1).values.slice(2, 7),
    ['Namn', 'Företag', 'Expertområde', 'Inbjuden av', 'Mejladress']
  )
  assert.deepEqual(
    rows.find(row => row.number === guestTitle.number + 2).values.slice(2, 7),
    ['Guest One', 'Guest AB', 'Ekonomi', 'Member One', 'guest@example.com']
  )
  assert.equal(rows.some(row => row.getCell(2).value === 'Rejected Guest'), false)
})
