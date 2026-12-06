import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import * as Icons from './Icons'

describe('Icons', () => {
  it('rend chaque icone exportee sans erreur', () => {
    for (const [nom, Icon] of Object.entries(Icons)) {
      if (typeof Icon !== 'function') continue
      const { container, unmount } = render(<Icon aria-label={nom} />)
      expect(container.querySelector('svg')).toBeTruthy()
      unmount()
    }
  })
})
