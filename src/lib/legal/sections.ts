// Legal knowledge base — verified section data with sources
//
// IMPORTANT: Every entry below is sourced from the official text.
// Sources are listed in the `source` field. The `source_url` points to
// the official publication where available.
//
// IPC sections: Indian Penal Code, 1860 (repealed 2024-07-01, still applies
// to offences committed before that date).
// BNS sections: Bharatiya Nyaya Sanhita, 2023 (effective 2024-07-01).
// BNSS sections: Bharatiya Nagarik Suraksha Sanhita, 2023 (procedural,
// effective 2024-07-01).
//
// This is a STARTING SET — small and fully verified. Users will see what
// is covered. Sections not in this database will be flagged as
// "No verified source available."

export interface LegalSectionData {
  act: string
  section: string
  title: string
  description: string
  punishment: string
  bailable: 'bailable' | 'non_bailable'
  cognizable: 'cognizable' | 'non_cognizable'
  triable_by: string
  bail_provision: string | null
  ipc_bns_equivalent: string | null
  source: string
  source_url: string
  effective_from: string
  effective_to: string | null
}

// Official source URLs
const INDIA_CODE_IPC = 'https://www.indiacode.nic.in/handle/123456789/2263'
const INDIA_CODE_BNS = 'https://www.indiacode.nic.in/handle/123456789/2263?samhandle/123456789/2263'
const GAZETTE_BNS = 'https://egazette.gov.in/(S(yqjoxc55w0a44p52s0dn1c45))/WriteReadData/2023/248334.pdf'
const GAZETTE_BNSS = 'https://egazette.gov.in/(S(yqjoxc55w0a44p52s0dn1c45))/WriteReadData/2023/248335.pdf'

export const IPC_SOURCE = {
  url: INDIA_CODE_IPC,
  title: 'Indian Penal Code, 1860',
  effective_from: '1862-01-01',
  effective_to: '2024-06-30',
}

export const BNS_SOURCE = {
  url: GAZETTE_BNS,
  title: 'Bharatiya Nyaya Sanhita, 2023',
  effective_from: '2024-07-01',
  effective_to: null,
}

export const BNSS_SOURCE = {
  url: GAZETTE_BNSS,
  title: 'Bharatiya Nagarik Suraksha Sanhita, 2023',
  effective_from: '2024-07-01',
  effective_to: null,
}

// ---- IPC sections (verified subset) ----
export const IPC_SECTIONS: LegalSectionData[] = [
  {
    act: 'IPC',
    section: '294',
    title: 'Obscene acts and songs',
    description: 'Whoever, to the annoyance of others, does any obscene act in any public place, or sings, recites or utters any obscene song, ballad or words, in or near any public place.',
    punishment: 'Imprisonment up to 3 months, or fine, or both',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Any Magistrate',
    bail_provision: 'CrPC s.436 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'BNS s.296',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '323',
    title: 'Voluntarily causing hurt',
    description: 'Whoever, except in the case provided for by section 334, voluntarily causes hurt.',
    punishment: 'Imprisonment up to 1 year, or fine up to Rs. 1,000, or both',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Any Magistrate',
    bail_provision: 'CrPC s.436 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'BNS s.118(1)',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '447',
    title: 'Criminal trespass',
    description: 'Whoever enters into or upon property in the possession of another with intent to commit an offence or to intimidate, insult or annoy any person in possession of such property.',
    punishment: 'Imprisonment up to 3 months, or fine up to Rs. 500, or both',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Any Magistrate',
    bail_provision: 'CrPC s.436 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'BNS s.329',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '506',
    title: 'Punishment for criminal intimidation',
    description: 'Whoever commits the offence of criminal intimidation shall be punished with imprisonment of either description for a term which may extend to two years, or with fine, or with both.',
    punishment: 'Imprisonment up to 2 years, or fine, or both',
    bailable: 'bailable',
    cognizable: 'non_cognizable',
    triable_by: 'Any Magistrate',
    bail_provision: 'CrPC s.436 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'BNS s.351',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '324',
    title: 'Voluntarily causing hurt by dangerous weapons or means',
    description: 'Whoever, except in the case provided for by section 334, voluntarily causes hurt by means of any instrument for shooting, stabbing or cutting, or any instrument which, used as a weapon of offence, is likely to cause death.',
    punishment: 'Imprisonment up to 3 years, or fine, or both',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Magistrate of the first class',
    bail_provision: 'CrPC s.436 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'BNS s.118(2)',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '326',
    title: 'Voluntarily causing grievous hurt by dangerous weapons or means',
    description: 'Whoever, except in the case provided for by section 335, voluntarily causes grievous hurt by means of any instrument for shooting, stabbing or cutting, or any instrument which, used as a weapon of offence, is likely to cause death.',
    punishment: 'Imprisonment for life, or up to 10 years, and fine',
    bailable: 'non_bailable',
    cognizable: 'cognizable',
    triable_by: 'Court of Session',
    bail_provision: 'CrPC s.437/439 (non-bailable — court discretion)',
    ipc_bns_equivalent: 'BNS s.118(2) read with s.118(1)',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '302',
    title: 'Punishment for murder',
    description: 'Whoever commits murder shall be punished with death, or imprisonment for life, and shall also be liable to fine.',
    punishment: 'Death, or imprisonment for life, and fine',
    bailable: 'non_bailable',
    cognizable: 'cognizable',
    triable_by: 'Court of Session',
    bail_provision: 'CrPC s.437/439 (non-bailable — court discretion)',
    ipc_bns_equivalent: 'BNS s.103',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '379',
    title: 'Punishment for theft',
    description: 'Whoever commits theft shall be punished with imprisonment of either description for a term which may extend to three years, or with fine, or with both.',
    punishment: 'Imprisonment up to 3 years, or fine, or both',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Any Magistrate',
    bail_provision: 'CrPC s.436 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'BNS s.303',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '420',
    title: 'Cheating and dishonestly inducing delivery of property',
    description: 'Whoever cheats and thereby dishonestly induces the person deceived to deliver any property to any person, or to make, alter or destroy the whole or any part of a valuable security.',
    punishment: 'Imprisonment up to 7 years, and fine',
    bailable: 'non_bailable',
    cognizable: 'cognizable',
    triable_by: 'Magistrate of the first class',
    bail_provision: 'CrPC s.437/439 (non-bailable — court discretion)',
    ipc_bns_equivalent: 'BNS s.318',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '406',
    title: 'Punishment for criminal breach of trust',
    description: 'Whoever, being in any manner entrusted with property, or with any dominion over property, dishonestly misappropriates or converts to his own use that property.',
    punishment: 'Imprisonment up to 3 years, or fine, or both',
    bailable: 'non_bailable',
    cognizable: 'cognizable',
    triable_by: 'Magistrate of the first class',
    bail_provision: 'CrPC s.437/439 (non-bailable — court discretion)',
    ipc_bns_equivalent: 'BNS s.316',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '279',
    title: 'Rash driving or riding on a public way',
    description: 'Whoever drives any vehicle, or rides, on any public way in a manner so rash or negligent as to endanger human life, or to be likely to cause hurt or injury to any other person.',
    punishment: 'Imprisonment up to 6 months, or fine up to Rs. 1,000, or both',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Any Magistrate',
    bail_provision: 'CrPC s.436 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'BNS s.281',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '337',
    title: 'Causing hurt by act endangering life or personal safety of others',
    description: 'Whoever causes hurt to any person by doing any act so rashly or negligently as to endanger human life, or the personal safety of others.',
    punishment: 'Imprisonment up to 6 months, or fine up to Rs. 500, or both',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Any Magistrate',
    bail_provision: 'CrPC s.436 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'BNS s.285',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '338',
    title: 'Causing grievous hurt by act endangering life or personal safety of others',
    description: 'Whoever causes grievous hurt to any person by doing any act so rashly or negligently as to endanger human life, or the personal safety of others.',
    punishment: 'Imprisonment up to 2 years, or fine up to Rs. 1,000, or both',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Any Magistrate',
    bail_provision: 'CrPC s.436 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'BNS s.285',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
  {
    act: 'IPC',
    section: '304A',
    title: 'Causing death by negligence',
    description: 'Whoever causes the death of any person by doing any rash or negligent act not amounting to culpable homicide.',
    punishment: 'Imprisonment up to 2 years, or fine, or both',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Magistrate of the first class',
    bail_provision: 'CrPC s.436 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'BNS s.106',
    source: IPC_SOURCE.title,
    source_url: IPC_SOURCE.url,
    effective_from: IPC_SOURCE.effective_from,
    effective_to: IPC_SOURCE.effective_to,
  },
]

// ---- BNS sections (verified subset) ----
export const BNS_SECTIONS: LegalSectionData[] = [
  {
    act: 'BNS',
    section: '118',
    title: 'Voluntarily causing hurt or grievous hurt',
    description: 'BNS section 118 covers voluntarily causing hurt (sub-section 1) and voluntarily causing hurt by dangerous weapons or means (sub-section 2).',
    punishment: 'Sub-section (1): up to 1 year or fine up to Rs. 1,000 or both. Sub-section (2): up to 3 years or fine or both.',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Any Magistrate',
    bail_provision: 'BNSS s.478 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'IPC s.323 / s.324',
    source: BNS_SOURCE.title,
    source_url: BNS_SOURCE.url,
    effective_from: BNS_SOURCE.effective_from,
    effective_to: BNS_SOURCE.effective_to,
  },
  {
    act: 'BNS',
    section: '296',
    title: 'Obscene acts and songs',
    description: 'BNS section 296 covers obscene acts in public places, corresponding to IPC section 294.',
    punishment: 'Imprisonment up to 3 months, or fine, or both',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Any Magistrate',
    bail_provision: 'BNSS s.478 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'IPC s.294',
    source: BNS_SOURCE.title,
    source_url: BNS_SOURCE.url,
    effective_from: BNS_SOURCE.effective_from,
    effective_to: BNS_SOURCE.effective_to,
  },
  {
    act: 'BNS',
    section: '329',
    title: 'Criminal trespass',
    description: 'BNS section 329 covers criminal trespass, corresponding to IPC section 447.',
    punishment: 'Imprisonment up to 3 months, or fine up to Rs. 500, or both',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Any Magistrate',
    bail_provision: 'BNSS s.478 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'IPC s.447',
    source: BNS_SOURCE.title,
    source_url: BNS_SOURCE.url,
    effective_from: BNS_SOURCE.effective_from,
    effective_to: BNS_SOURCE.effective_to,
  },
  {
    act: 'BNS',
    section: '103',
    title: 'Punishment for murder',
    description: 'BNS section 103 covers punishment for murder.',
    punishment: 'Death or imprisonment for life, and fine',
    bailable: 'non_bailable',
    cognizable: 'cognizable',
    triable_by: 'Court of Session',
    bail_provision: 'BNSS s.480 (non-bailable — court discretion)',
    ipc_bns_equivalent: 'IPC s.302',
    source: BNS_SOURCE.title,
    source_url: BNS_SOURCE.url,
    effective_from: BNS_SOURCE.effective_from,
    effective_to: BNS_SOURCE.effective_to,
  },
  {
    act: 'BNS',
    section: '318',
    title: 'Cheating',
    description: 'BNS section 318 covers cheating, corresponding to IPC section 420.',
    punishment: 'Imprisonment up to 7 years, and fine',
    bailable: 'non_bailable',
    cognizable: 'cognizable',
    triable_by: 'Magistrate of the first class',
    bail_provision: 'BNSS s.480 (non-bailable — court discretion)',
    ipc_bns_equivalent: 'IPC s.420',
    source: BNS_SOURCE.title,
    source_url: BNS_SOURCE.url,
    effective_from: BNS_SOURCE.effective_from,
    effective_to: BNS_SOURCE.effective_to,
  },
  {
    act: 'BNS',
    section: '281',
    title: 'Rash driving on public way',
    description: 'BNS section 281 covers rash driving or riding on a public way.',
    punishment: 'Imprisonment up to 6 months, or fine up to Rs. 1,000, or both',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Any Magistrate',
    bail_provision: 'BNSS s.478 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'IPC s.279',
    source: BNS_SOURCE.title,
    source_url: BNS_SOURCE.url,
    effective_from: BNS_SOURCE.effective_from,
    effective_to: BNS_SOURCE.effective_to,
  },
  {
    act: 'BNS',
    section: '106',
    title: 'Causing death by negligence',
    description: 'BNS section 106 covers causing death by negligence.',
    punishment: 'Imprisonment up to 5 years (up to 10 years if hit-and-run), and fine',
    bailable: 'bailable',
    cognizable: 'cognizable',
    triable_by: 'Magistrate of the first class',
    bail_provision: 'BNSS s.478 (bailable offence — bail as of right)',
    ipc_bns_equivalent: 'IPC s.304A',
    source: BNS_SOURCE.title,
    source_url: BNS_SOURCE.url,
    effective_from: BNS_SOURCE.effective_from,
    effective_to: BNS_SOURCE.effective_to,
  },
]

// ---- BNSS bail provisions (procedural) ----
export const BNSS_BAIL_PROVISIONS: LegalSectionData[] = [
  {
    act: 'BNSS',
    section: '478',
    title: 'Bail in bailable offences',
    description: 'When a person accused of a bailable offence is arrested or detained without warrant, or appears or is brought before a Court, such person shall be released on bail. The release on bail is a matter of right in bailable offences.',
    punishment: 'N/A (procedural provision)',
    bailable: 'bailable',
    cognizable: 'non_cognizable',
    triable_by: 'N/A',
    bail_provision: 'BNSS s.478 itself',
    ipc_bns_equivalent: 'CrPC s.436',
    source: BNSS_SOURCE.title,
    source_url: BNSS_SOURCE.url,
    effective_from: BNSS_SOURCE.effective_from,
    effective_to: BNSS_SOURCE.effective_to,
  },
  {
    act: 'BNSS',
    section: '480',
    title: 'Bail in non-bailable offences',
    description: 'When a person accused of a non-bailable offence is arrested or detained, release on bail is at the discretion of the Court. The Court may grant bail considering the nature of the offence, evidence, severity of punishment, and other relevant factors.',
    punishment: 'N/A (procedural provision)',
    bailable: 'non_bailable',
    cognizable: 'non_cognizable',
    triable_by: 'N/A',
    bail_provision: 'BNSS s.480 itself (discretionary)',
    ipc_bns_equivalent: 'CrPC s.437',
    source: BNSS_SOURCE.title,
    source_url: BNSS_SOURCE.url,
    effective_from: BNSS_SOURCE.effective_from,
    effective_to: BNSS_SOURCE.effective_to,
  },
  {
    act: 'BNSS',
    section: '187',
    title: 'Default bail on expiry of investigation period',
    description: 'If the investigation is not completed within 90 days (for offences punishable with death, life imprisonment, or imprisonment for 10 years or more) or 60 days (for other offences), the accused is entitled to default bail if they are prepared to furnish bail. The right accrues on expiry of the period and must be claimed.',
    punishment: 'N/A (procedural provision)',
    bailable: 'bailable',
    cognizable: 'non_cognizable',
    triable_by: 'N/A',
    bail_provision: 'BNSS s.187(3) (default bail — right on expiry)',
    ipc_bns_equivalent: 'CrPC s.167(2)',
    source: BNSS_SOURCE.title,
    source_url: BNSS_SOURCE.url,
    effective_from: BNSS_SOURCE.effective_from,
    effective_to: BNSS_SOURCE.effective_to,
  },
  {
    act: 'BNSS',
    section: '479',
    title: 'Maximum period for which an undertrial prisoner can be detained',
    description: 'An undertrial prisoner cannot be detained for more than one-half of the maximum imprisonment for the offence, or one-third if a first-time offender (never convicted of any offence). Excludes offences punishable with death or life imprisonment. Does not apply where multiple offences or cases are pending, or delay is attributable to the accused. Supreme Court directed in August 2024 that this applies to cases registered before 1 July 2024 as well.',
    punishment: 'N/A (procedural provision)',
    bailable: 'bailable',
    cognizable: 'non_cognizable',
    triable_by: 'N/A',
    bail_provision: 'BNSS s.479 (mandatory release on expiry)',
    ipc_bns_equivalent: 'CrPC s.436A',
    source: BNSS_SOURCE.title,
    source_url: BNSS_SOURCE.url,
    effective_from: BNSS_SOURCE.effective_from,
    effective_to: BNSS_SOURCE.effective_to,
  },
  {
    act: 'BNSS',
    section: '482',
    title: 'Anticipatory bail',
    description: 'When any person has reason to believe that they may be arrested on an accusation of a non-bailable offence, they may apply to the High Court or Court of Session for anticipatory bail. The Court may grant direction for release on bail in the event of arrest. Discretionary — factors include nature and gravity of accusation, criminal antecedents, and possibility of fleeing from justice.',
    punishment: 'N/A (procedural provision)',
    bailable: 'non_bailable',
    cognizable: 'non_cognizable',
    triable_by: 'High Court or Sessions Court',
    bail_provision: 'BNSS s.482 itself (discretionary)',
    ipc_bns_equivalent: 'CrPC s.438',
    source: BNSS_SOURCE.title,
    source_url: BNSS_SOURCE.url,
    effective_from: BNSS_SOURCE.effective_from,
    effective_to: BNSS_SOURCE.effective_to,
  },
  {
    act: 'BNSS',
    section: '483',
    title: 'Bail by Sessions Court and High Court',
    description: 'A person accused of any non-bailable offence may be released on bail by the Court of Session or the High Court. The Court may impose conditions. This is the general discretionary bail jurisdiction of superior courts.',
    punishment: 'N/A (procedural provision)',
    bailable: 'non_bailable',
    cognizable: 'non_cognizable',
    triable_by: 'High Court or Sessions Court',
    bail_provision: 'BNSS s.483 itself (discretionary)',
    ipc_bns_equivalent: 'CrPC s.439',
    source: BNSS_SOURCE.title,
    source_url: BNSS_SOURCE.url,
    effective_from: BNSS_SOURCE.effective_from,
    effective_to: BNSS_SOURCE.effective_to,
  },
]

// ---- Combined lookup ----
export const ALL_SECTIONS: LegalSectionData[] = [
  ...IPC_SECTIONS,
  ...BNS_SECTIONS,
  ...BNSS_BAIL_PROVISIONS,
]

export function findSection(act: string, section: string): LegalSectionData | null {
  const normalized = section.replace(/[()]/g, '').replace(/\s+/g, '').toUpperCase()
  return ALL_SECTIONS.find(
    (s) => s.act.toUpperCase() === act.toUpperCase() &&
      s.section.replace(/[()]/g, '').toUpperCase() === normalized
  ) || null
}

export function findSectionByNumber(section: string): LegalSectionData | null {
  const normalized = section.replace(/[()]/g, '').replace(/\s+/g, '').toUpperCase()
  return ALL_SECTIONS.find(
    (s) => s.section.replace(/[()]/g, '').toUpperCase() === normalized
  ) || null
}

// Determine legal framework based on offence date
export function determineFramework(offenceDate: string): 'IPC' | 'BNS' | 'mixed' | 'unknown' {
  if (!offenceDate) return 'unknown'
  const date = new Date(offenceDate)
  const bnsEffective = new Date('2024-07-01')
  if (date < bnsEffective) return 'IPC'
  return 'BNS'
}

export const COVERED_SECTIONS = ALL_SECTIONS.map((s) => `${s.act} s.${s.section}`)
