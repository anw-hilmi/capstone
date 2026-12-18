import {
  setRefreshCookie,
  clearRefreshCookie,
  getRefreshCookie,
} from '../security/refresh-cookie.js'

function createAuthController(authService) {
  function respondWithSession(res, statusCode, session) {
    const { refreshToken, ...response } = session
    setRefreshCookie(res, refreshToken)
    return res.status(statusCode).json(response)
  }

  return {
    register: async (req, res) => {
      const session = await authService.register(req.body)
      return respondWithSession(res, 201, session)
    },

    registerAdmin: async (req, res) => {
      const session = await authService.registerAdmin(req.body)
      return respondWithSession(res, 201, session)
    },

    login: async (req, res) => {
      const session = await authService.login(req.body)
      return respondWithSession(res, 200, session)
    },

    loginAdmin: async (req, res) => {
      const session = await authService.loginAdmin(req.body)
      return respondWithSession(res, 200, session)
    },

    forgotPassword: async (req, res) => {
      const result = await authService.acknowledgePasswordResetRequest(req.body.email)
      return res.status(202).json(result)
    },

    refresh: async (req, res) => {
      const session = await authService.refreshSession(getRefreshCookie(req))
      return respondWithSession(res, 200, session)
    },

    logout: async (req, res) => {
      await authService.logout(getRefreshCookie(req))
      clearRefreshCookie(res)
      return res.status(204).end()
    },

    changeUserPassword: async (req, res) => {
      const { userId, newPassword } = req.body
      await authService.changeUserPassword(userId, newPassword)
      return res.status(204).end()
    },

    me: (req, res) => res.status(200).json({ user: req.user }),

    updateMe: async (req, res) => {
      const user = await authService.updateProfile(req.user.id, req.body)
      return res.status(200).json({ user })
    },
  }
}

export { createAuthController }
