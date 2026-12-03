import ExcelJS from 'exceljs'

const headerStyle = {
  font: { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } },
  fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5A623' } },
  alignment: { vertical: 'middle', wrapText: true },
}

function addWorkbookSection(sheet, title, headers, rows, startColumn, endColumn) {
  const titleRow = sheet.addRow([])
  sheet.mergeCells(titleRow.number, startColumn, titleRow.number, endColumn)
  const titleCell = sheet.getCell(titleRow.number, startColumn)
  titleCell.value = `${title}:`
  titleCell.font = { name: 'Calibri', size: 12, bold: true }
  titleCell.alignment = { vertical: 'middle' }
  titleRow.height = 22

  const headerRow = sheet.addRow([])
  headers.forEach((header, index) => {
    const cell = headerRow.getCell(startColumn + index)
    cell.value = header
    cell.font = { name: 'Calibri', size: 11, bold: true }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6D9F1' } }
    cell.alignment = { vertical: 'middle', wrapText: true }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF808080' } },
      left: { style: 'thin', color: { argb: 'FF808080' } },
      bottom: { style: 'thin', color: { argb: 'FF808080' } },
      right: { style: 'thin', color: { argb: 'FF808080' } },
    }
  })

  rows.forEach((values, index) => {
    const row = sheet.addRow([])
    values.forEach((value, cellIndex) => {
      const cell = row.getCell(startColumn + cellIndex)
      cell.value = String(value ?? '')
      cell.alignment = { vertical: 'top', wrapText: true }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF808080' } },
        left: { style: 'thin', color: { argb: 'FF808080' } },
        bottom: { style: 'thin', color: { argb: 'FF808080' } },
        right: { style: 'thin', color: { argb: 'FF808080' } },
      }
      if (index % 2 === 0) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } }
      }
    })
  })
}

export async function buildMeetingWorkbook({ title, eventDate, members, attendees, absences = [], applicants = [] }) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Affärsnätverket Fenix'
  workbook.created = new Date()
  workbook.modified = new Date()
  workbook.subject = 'Möteslista över portalens medlemmar'

  const sheet = workbook.addWorksheet('Medlemmar', {
    views: [{ state: 'frozen', ySplit: 4 }],
    properties: { defaultRowHeight: 18 },
  })
  sheet.columns = [
    { width: 7 },
    { width: 24 },
    { width: 28 },
    { width: 46 },
    { width: 16 },
    { width: 26 },
    { width: 42 },
  ]

  sheet.mergeCells('A1:G1')
  sheet.getCell('A1').value = 'Affärsnätverket Fenix – Möteslista'
  sheet.getCell('A1').font = { name: 'Calibri', size: 18, bold: true, color: { argb: 'FFFFFFFF' } }
  sheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F8B8D' } }
  sheet.getCell('A1').alignment = { vertical: 'middle' }
  sheet.getRow(1).height = 28

  sheet.addRow(['Möte', title])
  sheet.addRow(['Datum', eventDate])
  const headerRow = sheet.addRow([
    'Nr',
    'Namn',
    'Företag',
    'Är bra på!',
    'Deltagande',
    'Ersättare',
    'Specifika sök',
  ])
  headerRow.height = 24
  headerRow.eachCell(cell => Object.assign(cell, headerStyle))

  const attendingMemberIds = new Set(
    attendees.filter(person => person.type === 'member').map(person => Number(person.id))
  )
  const absenceByMember = new Map(absences.map(absence => [Number(absence.id), absence]))
  members.forEach((member, index) => {
    const absence = absenceByMember.get(Number(member.user_id))
    sheet.addRow([
      index + 1,
      String(member.name ?? ''),
      String(member.company ?? ''),
      String(member.expertise ?? ''),
      attendingMemberIds.has(Number(member.user_id)) ? 'Ja' : 'Nej',
      String(absence?.substitute?.name || member.deputy || ''),
      String(member.specific_search ?? ''),
    ])
  })

  sheet.autoFilter = {
    from: `A${headerRow.number}`,
    to: `G${Math.max(headerRow.number, sheet.rowCount)}`,
  }
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber <= headerRow.number) return
    row.eachCell(cell => {
      cell.alignment = { vertical: 'top', wrapText: true }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFD5E2E3' } },
        left: { style: 'thin', color: { argb: 'FFD5E2E3' } },
        bottom: { style: 'thin', color: { argb: 'FFD5E2E3' } },
        right: { style: 'thin', color: { argb: 'FFD5E2E3' } },
      }
    })
  })

  sheet.addRow([])
  addWorkbookSection(
    sheet,
    'Ansökande medlemmar',
    ['Namn', 'Företag', 'Expertområde', 'Sök'],
    applicants.map(applicant => [
      applicant.name,
      applicant.company,
      applicant.expertise,
      applicant.specific_search,
    ]),
    2,
    5
  )

  sheet.addRow([])
  addWorkbookSection(
    sheet,
    'Gäster',
    ['Namn', 'Företag', 'Expertområde', 'Inbjuden av', 'Mejladress'],
    attendees
      .filter(person => person.type === 'guest' && person.status === 'active')
      .map(guest => [
        guest.name,
        guest.company,
        guest.industry,
        guest.inviter_name,
        guest.email,
      ]),
    2,
    6
  )

  return workbook.xlsx.writeBuffer()
}

export async function downloadMeetingWorkbook(options) {
  const bytes = await buildMeetingWorkbook(options)
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const filename = options.title
    .toLocaleLowerCase('sv-SE')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'moteslista'
  link.href = url
  link.download = `moteslista_${filename}_${options.eventDate.replace(/\s+/g, '-')}.xlsx`
  link.hidden = true
  document.body.appendChild(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
