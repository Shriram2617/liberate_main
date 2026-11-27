import { describe, it, expect } from 'vitest'
import {
  IPC_SECTIONS,
  BNS_SECTIONS,
  BNSS_BAIL_PROVISIONS,
  ALL_SECTIONS,
  findSection,
  findSectionByNumber,
  determineFramework,
  COVERED_SECTIONS,
} from './sections'

describe('IPC_SECTIONS', () => {
  it('has 14 sections', () => {
    expect(IPC_SECTIONS).toHaveLength(14)
  })

  it('all sections have source URLs', () => {
    for (const s of IPC_SECTIONS) {
      expect(s.source_url).toBeTruthy()
      expect(s.source).toBeTruthy()
    }
  })

  it('all IPC sections have effective_to 2024-06-30', () => {
    for (const s of IPC_SECTIONS) {
      expect(s.effective_to).toBe('2024-06-30')
    }
  })

  it('includes s.302 (murder) as non-bailable', () => {
    const s302 = IPC_SECTIONS.find((s) => s.section === '302')
    expect(s302).toBeDefined()
    expect(s302!.bailable).toBe('non_bailable')
  })

  it('includes s.323 (hurt) as bailable', () => {
    const s323 = IPC_SECTIONS.find((s) => s.section === '323')
    expect(s323).toBeDefined()
    expect(s323!.bailable).toBe('bailable')
  })
})

describe('BNS_SECTIONS', () => {
  it('has 7 sections', () => {
    expect(BNS_SECTIONS).toHaveLength(7)
  })

  it('all sections have source URLs', () => {
    for (const s of BNS_SECTIONS) {
      expect(s.source_url).toBeTruthy()
    }
  })

  it('all BNS sections have effective_from 2024-07-01', () => {
    for (const s of BNS_SECTIONS) {
      expect(s.effective_from).toBe('2024-07-01')
    }
  })

  it('includes s.103 (murder) as non-bailable', () => {
    const s103 = BNS_SECTIONS.find((s) => s.section === '103')
    expect(s103).toBeDefined()
    expect(s103!.bailable).toBe('non_bailable')
  })
})

describe('BNSS_BAIL_PROVISIONS', () => {
  it('has 6 provisions', () => {
    expect(BNSS_BAIL_PROVISIONS).toHaveLength(6)
  })

  it('includes s.478 (bailable)', () => {
    const s478 = BNSS_BAIL_PROVISIONS.find((s) => s.section === '478')
    expect(s478).toBeDefined()
    expect(s478!.title).toContain('bailable')
  })

  it('includes s.480 (non-bailable discretionary)', () => {
    const s480 = BNSS_BAIL_PROVISIONS.find((s) => s.section === '480')
    expect(s480).toBeDefined()
  })

  it('includes s.187 (default bail)', () => {
    const s187 = BNSS_BAIL_PROVISIONS.find((s) => s.section === '187')
    expect(s187).toBeDefined()
    expect(s187!.title).toContain('Default bail')
  })

  it('includes s.479 (max detention)', () => {
    const s479 = BNSS_BAIL_PROVISIONS.find((s) => s.section === '479')
    expect(s479).toBeDefined()
    expect(s479!.title).toContain('undertrial')
  })

  it('includes s.482 (anticipatory)', () => {
    const s482 = BNSS_BAIL_PROVISIONS.find((s) => s.section === '482')
    expect(s482).toBeDefined()
    expect(s482!.title).toContain('Anticipatory')
  })

  it('includes s.483 (sessions/HC)', () => {
    const s483 = BNSS_BAIL_PROVISIONS.find((s) => s.section === '483')
    expect(s483).toBeDefined()
  })
})

describe('ALL_SECTIONS', () => {
  it('combines IPC + BNS + BNSS', () => {
    expect(ALL_SECTIONS.length).toBe(IPC_SECTIONS.length + BNS_SECTIONS.length + BNSS_BAIL_PROVISIONS.length)
  })
})

describe('findSection', () => {
  it('finds IPC section by act and number', () => {
    const s = findSection('IPC', '302')
    expect(s).not.toBeNull()
    expect(s!.title).toBe('Punishment for murder')
  })

  it('finds BNS section by act and number', () => {
    const s = findSection('BNS', '103')
    expect(s).not.toBeNull()
    expect(s!.title).toBe('Punishment for murder')
  })

  it('is case-insensitive', () => {
    const s = findSection('ipc', '302')
    expect(s).not.toBeNull()
  })

  it('returns null for unknown section', () => {
    expect(findSection('IPC', '999')).toBeNull()
  })
})

describe('findSectionByNumber', () => {
  it('finds section by number across all acts', () => {
    const s = findSectionByNumber('302')
    expect(s).not.toBeNull()
    expect(s!.act).toBe('IPC')
  })

  it('returns null for unknown number', () => {
    expect(findSectionByNumber('999')).toBeNull()
  })
})

describe('determineFramework', () => {
  it('returns IPC for dates before 2024-07-01', () => {
    expect(determineFramework('2024-06-30')).toBe('IPC')
    expect(determineFramework('2023-01-01')).toBe('IPC')
    expect(determineFramework('2010-05-15')).toBe('IPC')
  })

  it('returns BNS for dates on or after 2024-07-01', () => {
    expect(determineFramework('2024-07-01')).toBe('BNS')
    expect(determineFramework('2024-12-31')).toBe('BNS')
    expect(determineFramework('2025-01-01')).toBe('BNS')
  })

  it('returns unknown for empty date', () => {
    expect(determineFramework('')).toBe('unknown')
  })
})

describe('COVERED_SECTIONS', () => {
  it('lists all sections with act prefix', () => {
    expect(COVERED_SECTIONS.length).toBe(ALL_SECTIONS.length)
    expect(COVERED_SECTIONS[0]).toContain('IPC s.')
  })

  it('includes IPC s.302', () => {
    expect(COVERED_SECTIONS).toContain('IPC s.302')
  })

  it('includes BNSS s.478', () => {
    expect(COVERED_SECTIONS).toContain('BNSS s.478')
  })
})
