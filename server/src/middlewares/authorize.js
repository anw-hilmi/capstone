import AppError from '../exceptions/AppError.js'

export const ROLES = Object.freeze({
  USER: 'USER',
  ADMIN: 'ADMIN',
})

const ALLOWED_ROLES = new Set(Object.values(ROLES))

function normalizeRole(role) {
  if (role === 'employee') return ROLES.USER
  if (role === 'admin') return ROLES.ADMIN
  return role
}

function authorize(roles) {
  if (
    !Array.isArray(roles) ||
    roles.length === 0 ||
    roles.some((role) => !ALLOWED_ROLES.has(role))
  ) {
    throw new TypeError('authorize requires one or more valid roles')
  }

  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401))
    }

    if (!roles.includes(normalizeRole(req.user.role))) {
      return next(new AppError('Forbidden', 403))
    }

    return next()
  }
}

export default authorize
