import { create } from 'zustand'

type OpenSaludStore = {
  /** Empty means the first registered section. */
  activeSectionId: string
  setActiveSectionId: (id: string) => void
}

export const useOpenSaludStore = create<OpenSaludStore>((set) => ({
  activeSectionId: '',
  setActiveSectionId: (id) => set({ activeSectionId: id })
}))
