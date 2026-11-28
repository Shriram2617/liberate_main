// Legal retrieval service
//
// Look up exact sections by key first (act + section number).
// Falls back to text search for discovery only.
// Every legal statement shown must link to a stored source.
// If none exists, return null — never invent.

import type { LegalFramework } from '../../types/case'
import {
  ALL_SECTIONS,
  findSection,
  findSectionByNumber,
  COVERED_SECTIONS,
  type LegalSectionData,
} from './sections'

export interface LegalRetrievalResult {
  found: boolean
  section: LegalSectionData | null
  sourceUrl: string | null
  sourceTitle: string | null
  message: string
}

// Exact lookup by act + section number
export function retrieveSection(
  act: string,
  section: string,
): LegalRetrievalResult {
  const data = findSection(act, section)
  if (data) {
    return {
      found: true,
      section: data,
      sourceUrl: data.source_url,
      sourceTitle: data.source,
      message: `${data.act} s.${data.section}: ${data.title}`,
    }
  }
  return {
    found: false,
    section: null,
    sourceUrl: null,
    sourceTitle: null,
    message: 'No verified source available.',
  }
}

// Lookup by section number alone (searches all acts)
export function retrieveBySectionNumber(
  section: string,
): LegalRetrievalResult {
  const data = findSectionByNumber(section)
  if (data) {
    return {
      found: true,
      section: data,
      sourceUrl: data.source_url,
      sourceTitle: data.source,
      message: `${data.act} s.${data.section}: ${data.title}`,
    }
  }
  return {
    found: false,
    section: null,
    sourceUrl: null,
    sourceTitle: null,
    message: 'No verified source available.',
  }
}

// Text search for discovery (returns matching sections, does not invent)
export function searchSections(query: string): LegalSectionData[] {
  if (!query || query.trim().length === 0) return []
  const lower = query.toLowerCase().trim()
  return ALL_SECTIONS.filter(
    (s) =>
      s.title.toLowerCase().includes(lower) ||
      s.description.toLowerCase().includes(lower) ||
      s.section.toLowerCase().includes(lower) ||
      s.act.toLowerCase().includes(lower),
  )
}

// Get the list of all covered sections (for display)
export function getCoveredSections(): string[] {
  return COVERED_SECTIONS
}

// Get the full list of verified sections (for the "what is covered" view)
export function getAllVerifiedSections(): LegalSectionData[] {
  return ALL_SECTIONS
}

// Get bail provisions for a given framework
export function getBailProvisions(framework: 'IPC' | 'BNS' | 'mixed' | 'unknown'): LegalSectionData[] {
  if (framework === 'BNS') {
    return ALL_SECTIONS.filter((s) => s.act === 'BNSS')
  }
  // For IPC/mixed/unknown, return BNSS provisions (since BNSS is current)
  // but note the framework
  return ALL_SECTIONS.filter((s) => s.act === 'BNSS')
}
