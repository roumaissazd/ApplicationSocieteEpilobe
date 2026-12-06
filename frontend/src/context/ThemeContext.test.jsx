import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider, useTheme } from './ThemeContext'

function stubMatchMedia(matches) {
  const listeners = []
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches,
    media: query,
    addEventListener: (_event, cb) => listeners.push(cb),
    removeEventListener: vi.fn(),
  }))
  return listeners
}

function Consommateur() {
  const { theme, basculerTheme } = useTheme()
  return (
    <div>
      <div data-testid="theme">{theme}</div>
      <button onClick={basculerTheme}>basculer</button>
    </div>
  )
}

describe('ThemeProvider', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('suit le theme systeme par defaut puis bascule et persiste le choix', async () => {
    stubMatchMedia(false)
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <Consommateur />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('theme')).toHaveTextContent('light')

    await user.click(screen.getByRole('button', { name: 'basculer' }))

    expect(screen.getByTestId('theme')).toHaveTextContent('dark')
    expect(localStorage.getItem('epilobe-theme')).toBe('dark')
  })

  it('utilise le theme sauvegarde au demarrage si present', () => {
    localStorage.setItem('epilobe-theme', 'dark')
    stubMatchMedia(false)
    render(
      <ThemeProvider>
        <Consommateur />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('theme')).toHaveTextContent('dark')
  })

  it('reagit a un changement de preference systeme quand rien n est sauvegarde', () => {
    const listeners = stubMatchMedia(false)
    render(
      <ThemeProvider>
        <Consommateur />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('theme')).toHaveTextContent('light')

    act(() => {
      listeners.forEach((cb) => cb({ matches: true }))
    })

    expect(screen.getByTestId('theme')).toHaveTextContent('dark')

    act(() => {
      listeners.forEach((cb) => cb({ matches: false }))
    })

    expect(screen.getByTestId('theme')).toHaveTextContent('light')
  })

  it('ignore une erreur de lecture du theme sauvegarde', () => {
    stubMatchMedia(false)
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('indisponible')
    })

    render(
      <ThemeProvider>
        <Consommateur />
      </ThemeProvider>,
    )

    expect(screen.getByTestId('theme')).toHaveTextContent('light')
    spy.mockRestore()
  })

  it('bascule malgre une erreur d ecriture du theme', async () => {
    stubMatchMedia(false)
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('indisponible')
    })
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <Consommateur />
      </ThemeProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'basculer' }))

    expect(screen.getByTestId('theme')).toHaveTextContent('dark')
    spy.mockRestore()
  })

  it('suit un systeme sombre par defaut quand rien n est sauvegarde', () => {
    stubMatchMedia(true)
    render(
      <ThemeProvider>
        <Consommateur />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('theme')).toHaveTextContent('dark')
  })

  it('ignore un changement systeme quand un theme est deja sauvegarde', () => {
    localStorage.setItem('epilobe-theme', 'dark')
    const listeners = stubMatchMedia(false)
    render(
      <ThemeProvider>
        <Consommateur />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('theme')).toHaveTextContent('dark')

    act(() => {
      listeners.forEach((cb) => cb({ matches: false }))
    })

    expect(screen.getByTestId('theme')).toHaveTextContent('dark')
  })

  it('bascule de sombre vers clair', async () => {
    localStorage.setItem('epilobe-theme', 'dark')
    stubMatchMedia(false)
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <Consommateur />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('theme')).toHaveTextContent('dark')

    await user.click(screen.getByRole('button', { name: 'basculer' }))

    expect(screen.getByTestId('theme')).toHaveTextContent('light')
    expect(localStorage.getItem('epilobe-theme')).toBe('light')
  })

  it('useTheme hors ThemeProvider leve une erreur explicite', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(() => render(<Consommateur />)).toThrow('useTheme doit être utilisé dans un ThemeProvider')

    spy.mockRestore()
  })
})
