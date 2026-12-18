import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'
import AppError from '../exceptions/AppError.js'

const ISSUER = 'capcinku-api'
const AUDIENCE = 'capcinku-client'
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60

function getSigningSecret(secret) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 64) {
    throw new AppError('Authentication is not configured', 500)
  }

  return secret
}

function signAccessToken(userId, secret) {
  return jwt.sign(
    { tokenUse: 'access' },
    getSigningSecret(secret),
    {
      algorithm: 'HS512',
      audience: AUDIENCE,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      issuer: ISSUER,
      subject: String(userId),
    },
  )
}

function signRefreshToken(userId, secret) {
  const token = jwt.sign(
    { tokenUse: 'refresh' },
    getSigningSecret(secret),
    {
      algorithm: 'HS512',
      audience: AUDIENCE,
      expiresIn: REFRESH_TOKEN_TTL_SECONDS,
      issuer: ISSUER,
      jwtid: crypto.randomUUID(),
      subject: String(userId),
    },
  )
  const decoded = jwt.decode(token)

  if (!decoded || typeof decoded.exp !== 'number') {
    throw new AppError('Could not create refresh token', 500)
  }

  return { token, expiresAt: new Date(decoded.exp * 1000) }
}

function verifyToken(token, secret, tokenUse) {
  if (typeof token !== 'string' || token.length === 0) {
    throw new AppError('Invalid or expired token', 401)
  }

  let payload
  try {
    payload = jwt.verify(token, getSigningSecret(secret), {
      algorithms: ['HS512'],
      audience: AUDIENCE,
      issuer: ISSUER,
    })
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw new AppError('Invalid or expired token', 401)
    }

    throw error
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload) ||
    payload.tokenUse !== tokenUse ||
    !/^[1-9]\d*$/.test(payload.sub) ||
    !Number.isSafeInteger(Number(payload.sub))
  ) {
    throw new AppError('Invalid or expired token', 401)
  }

  return {
    id: Number(payload.sub),
    tokenId: payload.jti,
  }
}

function verifyAccessToken(token, secret) {
  return verifyToken(token, secret, 'access')
}

function verifyRefreshToken(token, secret) {
  const claims = verifyToken(token, secret, 'refresh')
  if (typeof claims.tokenId !== 'string' || claims.tokenId.length === 0) {
    throw new AppError('Invalid or expired token', 401)
  }

  return claims
}

function hashRefreshToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashRefreshToken,
}
