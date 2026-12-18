import AppError from '../exceptions/AppError.js'

function authenticate(authenticateToken) {
  return async (req, _res, next) => {
    const authorization = req.get('authorization')
    const match = authorization && /^Bearer ([^\s]+)$/i.exec(authorization)

    if (!match) {
      return next(new AppError('Authentication required', 401))
    }

    req.user = await authenticateToken(match[1])
    return next()
  }
}

export default authenticate
