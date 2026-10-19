import { useEffect, useRef } from 'react'
import JsBarcode from 'jsbarcode'

/**
 * Renders an inline SVG barcode using standard CODE128
 */
export function Barcode({
  value,
  format = 'CODE128',
  width = 1.6,
  height = 36,
  displayValue = true,
  fontSize = 11,
  font = 'monospace',
  lineColor = '#000000',
  background = 'transparent',
  margin = 2,
  className = '',
  style = {},
}) {
  const svgRef = useRef(null)

  useEffect(() => {
    if (!svgRef.current) return
    const textVal = String(value || '').trim() || '8850000000000'
    try {
      JsBarcode(svgRef.current, textVal, {
        format,
        width,
        height,
        displayValue,
        fontSize,
        font,
        lineColor,
        background,
        margin,
        valid: () => {},
      })
    } catch {
      // If specific format fails (e.g. invalid EAN digits), fallback to CODE128
      try {
        JsBarcode(svgRef.current, textVal, {
          format: 'CODE128',
          width,
          height,
          displayValue,
          fontSize,
          font,
          lineColor,
          background,
          margin,
        })
      } catch (e) {
        console.warn('JsBarcode render failed:', e)
      }
    }
  }, [value, format, width, height, displayValue, fontSize, font, lineColor, background, margin])

  return <svg ref={svgRef} className={className} style={{ maxWidth: '100%', ...style }} />
}

/**
 * Returns raw SVG string for injecting into printable window/document HTML
 */
export function getBarcodeSvgHtml(value, options = {}) {
  const textVal = String(value || '').trim() || '8850000000000'
  if (typeof document === 'undefined') {
    return `<div style="font-family:monospace;font-size:11px;font-weight:bold;text-align:center;">${textVal}</div>`
  }
  try {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    JsBarcode(svg, textVal, {
      format: options.format || 'CODE128',
      width: options.width ?? 1.5,
      height: options.height ?? 34,
      displayValue: options.displayValue ?? true,
      fontSize: options.fontSize ?? 10,
      font: 'monospace',
      lineColor: options.lineColor || '#000000',
      background: options.background || 'transparent',
      margin: options.margin ?? 2,
      valid: () => {},
    })
    return svg.outerHTML
  } catch {
    try {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      JsBarcode(svg, textVal, {
        format: 'CODE128',
        width: options.width ?? 1.5,
        height: options.height ?? 34,
        displayValue: options.displayValue ?? true,
        fontSize: options.fontSize ?? 10,
        font: 'monospace',
        lineColor: '#000000',
        background: 'transparent',
        margin: options.margin ?? 2,
      })
      return svg.outerHTML
    } catch {
      return `<div style="font-family:monospace;font-size:11px;font-weight:bold;letter-spacing:1px;text-align:center;">${textVal}</div>`
    }
  }
}

export default Barcode
