import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import { exporterElementEnPdf } from './exportPdf'

vi.mock('html2canvas', () => ({ default: vi.fn() }))
vi.mock('jspdf', () => ({
  jsPDF: vi.fn().mockImplementation(() => ({
    internal: { pageSize: { getWidth: () => 595, getHeight: () => 842 } },
    addImage: vi.fn(),
    setFontSize: vi.fn(),
    text: vi.fn(),
    addPage: vi.fn(),
    save: vi.fn(),
  })),
}))

class ImageChargementReussi {
  set src(_valeur) {
    queueMicrotask(() => this.onload?.())
  }
}
class ImageChargementEchoue {
  set src(_valeur) {
    queueMicrotask(() => this.onerror?.(new Error('logo indisponible')))
  }
}

function elementSource() {
  const div = document.createElement('div')
  div.style.maxHeight = '300px'
  div.style.overflowY = 'auto'
  div.style.height = '400px'
  document.body.appendChild(div)
  return div
}

describe('exporterElementEnPdf', () => {
  beforeEach(() => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() }))
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/png;base64,FAKE')
    vi.clearAllMocks()
  })

  afterEach(() => {
    delete window.Image
  })

  it('genere un PDF sur une seule page avec le logo et restaure les styles', async () => {
    window.Image = ImageChargementReussi
    html2canvas.mockResolvedValueOnce({ width: 1000, height: 100 })
    const element = elementSource()

    await exporterElementEnPdf(element, 'export.pdf')

    const instance = jsPDF.mock.results[0].value
    expect(instance.addImage).toHaveBeenCalled()
    expect(instance.text).toHaveBeenCalledWith('EPILOBE', expect.any(Number), expect.any(Number))
    expect(instance.addPage).not.toHaveBeenCalled()
    expect(instance.save).toHaveBeenCalledWith('export.pdf')
    expect(element.style.maxHeight).toBe('300px')
    expect(element.style.overflowY).toBe('auto')
    expect(element.style.height).toBe('400px')
  })

  it('decoupe le contenu sur plusieurs pages sans logo quand il echoue', async () => {
    window.Image = ImageChargementEchoue
    html2canvas.mockResolvedValueOnce({ width: 1000, height: 3000 })
    const element = elementSource()

    await exporterElementEnPdf(element, 'long.pdf')

    const instance = jsPDF.mock.results[0].value
    expect(instance.text).not.toHaveBeenCalled()
    expect(instance.addPage).toHaveBeenCalled()
    expect(instance.save).toHaveBeenCalledWith('long.pdf')
  })

  it('restaure les styles meme si la capture echoue', async () => {
    window.Image = ImageChargementReussi
    html2canvas.mockRejectedValueOnce(new Error('rendu impossible'))
    const element = elementSource()

    await expect(exporterElementEnPdf(element, 'echec.pdf')).rejects.toThrow('rendu impossible')

    expect(element.style.maxHeight).toBe('300px')
  })
})
