import { describe, it, expect } from 'vitest'
import { extractCaseData } from './extractionService'

// A realistic synthetic FIR text for testing
const SAMPLE_FIR = `
First Information Report
FIR No. 229/2023

Date of Registration: 12-10-2023
Police Station: Kilpauk Police Station
District: Chennai
State: Tamil Nadu

Complainant: Mukesh Ananth
Accused: Ravi Kumar S/o Mohan

Date of Incident: 11-10-2023
Place of Incident: Halls Road, Kilpauk, Chennai

The complainant states that on 11-10-2023 at approximately 22:00 hours,
the accused committed offences under Section 294(b), Section 323, Section 447
of IPC.

The accused is aged 28 years.
`

const SAMPLE_FIR_BNS = `
First Information Report
FIR No. 1/2024

Date: 15-08-2024
Police Station: Tirunelveli Police Station
District: Tirunelveli
State: Tamil Nadu

Complainant: Subashe
Accused: Arul

Date of Occurrence: 14-08-2024
u/s 118(2) BNS, 329 BNS
`

const PRINTED_TABLE_FIR = `
FIRST INFORMATION REPORT
District: KILPAUK P.S. KILPAUK Year 2023 FIR No. 229 Date: 12-10-2023
Act(s) INDIAN PENAL CODE, 1860
Sections
294(b)
323
447
Occurrence of Offence Day: WEDNESDAY Date From: 11-10-2023
Complainant/Informant (a) Name: MUKESH ANANTH (c) Date/Year of Birth: 1997
(b) Place of Occurrence: HALLS ROAD NEAR VIJAYA TOWERS MEDPLUS PHARMACY, KILPAUK, CHENNAI-10
`

describe('extractCaseData — FIR number', () => {
  it('extracts FIR number from "FIR No. 229/2023"', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.case.fir_number.value).toBe('229/2023')
    expect(result.case.fir_number.status).toBe('found')
    expect(result.case.fir_number.confidence).toBe('high')
  })

  it('extracts FIR number from "FIR No. 1/2024"', () => {
    const result = extractCaseData(SAMPLE_FIR_BNS)
    expect(result.case.fir_number.value).toBe('1/2024')
  })

  it('returns not_mentioned when no FIR number found', () => {
    const result = extractCaseData('Some random text without FIR number')
    expect(result.case.fir_number.status).toBe('not_mentioned')
    expect(result.case.fir_number.value).toBeNull()
  })
})

describe('extractCaseData — registration date', () => {
  it('extracts registration date and normalizes to YYYY-MM-DD', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.case.registration_date.value).toBe('2023-10-12')
    expect(result.case.registration_date.status).toBe('found')
  })

  it('handles 2-digit years', () => {
    const result = extractCaseData('FIR No. 1/24\nDate: 15-08-24')
    expect(result.case.registration_date.value).toBe('2024-08-15')
  })
})

describe('extractCaseData — police station', () => {
  it('extracts police station name', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.case.police_station.value).toContain('Kilpauk')
    expect(result.case.police_station.status).toBe('found')
  })
})

describe('extractCaseData — district', () => {
  it('extracts district', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.case.district.value).toContain('Chennai')
  })
})

describe('extractCaseData — state', () => {
  it('extracts state', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.case.state.value).toBe('Tamil Nadu')
    expect(result.case.state.status).toBe('found')
    expect(result.case.state.confidence).toBe('high')
  })
})

describe('extractCaseData — sections', () => {
  it('extracts IPC sections from "Section 294(b), Section 323"', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.legal.sections.value).not.toBeNull()
    expect(result.legal.sections.value!.length).toBeGreaterThanOrEqual(2)
    expect(result.legal.sections.value).toContain('294(b)')
    expect(result.legal.sections.value).toContain('323')
    expect(result.legal.sections.status).toBe('found')
  })

  it('extracts BNS sections from "u/s 118(2) BNS"', () => {
    const result = extractCaseData(SAMPLE_FIR_BNS)
    expect(result.legal.sections.value).not.toBeNull()
    expect(result.legal.sections.value!.length).toBeGreaterThanOrEqual(1)
  })
})

describe('extractCaseData — printed FIR table layout', () => {
  it('extracts the FIR number, date, parties, and all vertically listed sections', () => {
    const result = extractCaseData(PRINTED_TABLE_FIR)

    expect(result.case.fir_number.value).toBe('229/2023')
    expect(result.case.registration_date.value).toBe('2023-10-12')
    expect(result.facts.incident_date.value).toBe('2023-10-11')
    expect(result.parties.complainant.value).toContain('MUKESH ANANTH')
    expect(result.facts.incident_place.value).toContain('HALLS ROAD')
    expect(result.legal.sections.value).toEqual(expect.arrayContaining(['294(b)', '323', '447']))
    expect(result.legal.acts.value).toContain('IPC')
  })
})

describe('extractCaseData — acts', () => {
  it('detects IPC act', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.legal.acts.value).toContain('IPC')
  })

  it('detects BNS act', () => {
    const result = extractCaseData(SAMPLE_FIR_BNS)
    expect(result.legal.acts.value).toContain('BNS')
  })
})

describe('extractCaseData — parties', () => {
  it('extracts complainant name', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.parties.complainant.value).toContain('Mukesh')
  })

  it('extracts accused name', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.parties.accused.value).toContain('Ravi')
  })
})

describe('extractCaseData — age', () => {
  it('extracts age of accused', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.bail.age_of_accused.value).toBe('28')
    expect(result.bail.age_of_accused.status).toBe('needs_verification')
  })
})

describe('extractCaseData — incident date', () => {
  it('extracts incident date', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.facts.incident_date.value).toBe('2023-10-11')
  })
})

describe('extractCaseData — bail fields', () => {
  it('marks bail fields as not_mentioned (not in FIR)', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.bail.arrest_date.status).toBe('not_mentioned')
    expect(result.bail.first_remand_date.status).toBe('not_mentioned')
    expect(result.bail.custody_start.status).toBe('not_mentioned')
    expect(result.bail.charge_sheet_date.status).toBe('not_mentioned')
    expect(result.bail.prior_convictions.status).toBe('not_mentioned')
  })
})

describe('extractCaseData — empty input', () => {
  it('returns all not_mentioned for empty text', () => {
    const result = extractCaseData('')
    expect(result.case.fir_number.status).toBe('not_mentioned')
    expect(result.legal.sections.value).toEqual([])
  })

  it('returns all not_mentioned for whitespace-only text', () => {
    const result = extractCaseData('   \n\n  ')
    expect(result.case.fir_number.status).toBe('not_mentioned')
  })
})

describe('extractCaseData — source passages', () => {
  it('includes source passage for found fields', () => {
    const result = extractCaseData(SAMPLE_FIR)
    expect(result.case.fir_number.source_passage).toBeTruthy()
    expect(result.case.fir_number.source_passage).toContain('229/2023')
  })
})

describe('extractCaseData — determinism', () => {
  it('same input produces same output', () => {
    const r1 = extractCaseData(SAMPLE_FIR)
    const r2 = extractCaseData(SAMPLE_FIR)
    expect(JSON.stringify(r1)).toBe(JSON.stringify(r2))
  })
})
