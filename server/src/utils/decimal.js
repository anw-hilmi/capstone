import AppError from '../exceptions/AppError.js'

function parseDecimal(value) {
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(String(value))
  if (!match) {
    throw new AppError('A stored decimal value is invalid', 500)
  }

  const fraction = match[3] || ''
  const sign = match[1] === '-' ? -1n : 1n
  return {
    units: sign * BigInt(`${match[2]}${fraction}`),
    scale: fraction.length,
  }
}

function decimalToString({ units, scale }) {
  const negative = units < 0n
  const digits = (negative ? -units : units).toString().padStart(scale + 1, '0')
  if (scale === 0) return `${negative ? '-' : ''}${digits}`

  const integer = digits.slice(0, -scale)
  const fraction = digits.slice(-scale).replace(/0+$/, '')
  return `${negative ? '-' : ''}${integer}${fraction ? `.${fraction}` : ''}`
}

function alignDecimals(left, right) {
  const scale = Math.max(left.scale, right.scale)
  return {
    left: left.units * 10n ** BigInt(scale - left.scale),
    right: right.units * 10n ** BigInt(scale - right.scale),
    scale,
  }
}

function addDecimals(left, right) {
  const aligned = alignDecimals(left, right)
  return { units: aligned.left + aligned.right, scale: aligned.scale }
}

function subtractDecimals(left, right) {
  const aligned = alignDecimals(left, right)
  return { units: aligned.left - aligned.right, scale: aligned.scale }
}

export {
  addDecimals,
  alignDecimals,
  decimalToString,
  parseDecimal,
  subtractDecimals,
}
