import AppError from '../exceptions/AppError.js'
import { hashPassword, verifyPassword } from '../security/password.js'
import {
  ACCESS_TOKEN_TTL_SECONDS,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashRefreshToken,
} from '../security/token.js'

function publicRole(role) {
  if (role === 'ADMIN') return 'admin'
  if (role === 'USER') return 'employee'
  throw new AppError('User role is not supported', 500)
}

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: publicRole(user.role),
    advancedModeEnabled: user.advancedModeEnabled,
  }
}

function createAuthService({ getDb, getAccessSecret, getRefreshSecret }) {
  function getAuthSecrets() {
    const access = getAccessSecret()
    const refresh = getRefreshSecret()

    if (
      typeof access !== 'string' ||
      Buffer.byteLength(access) < 64 ||
      typeof refresh !== 'string' ||
      Buffer.byteLength(refresh) < 64
    ) {
      throw new AppError('Authentication is not configured', 500)
    }

    if (access === refresh) {
      throw new AppError('Access and refresh signing keys must be different', 500)
    }

    return { access, refresh }
  }

  async function findByEmail(email) {
    const db = await getDb()
    return db.orm.public.User.where({ email }).first()
  }

  async function loginWithRole({ email, password }, requiredRole) {
    const secrets = getAuthSecrets()
    const db = await getDb()

    return db.transaction(async (tx) => {
      const user = await tx.orm.public.User
        .where({ email })
        .forNoKeyUpdate()
        .first()
      if (!user || !user.isActive) {
        throw new AppError('Invalid email or password', 401)
      }

      const passwordIsValid = await verifyPassword(password, user.password)
      if (!passwordIsValid || user.role !== requiredRole) {
        throw new AppError('Invalid email or password', 401)
      }

      return createSession(user, tx, secrets)
    })
  }

  async function createSession(user, tx, secrets) {
    const accessToken = signAccessToken(user.id, secrets.access)
    const { token: refreshToken, expiresAt } = signRefreshToken(
      user.id,
      secrets.refresh,
    )

    await tx.orm.public.RefreshToken.create({
      tokenHash: hashRefreshToken(refreshToken),
      userId: user.id,
      expiresAt,
    })

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshToken,
      user: publicUser(user),
    }
  }

  function invalidRefreshToken() {
    return new AppError('Invalid or expired refresh token', 401)
  }

  async function registerWithRole({ name, email, password }, role) {
    const secrets = getAuthSecrets()
    if (await findByEmail(email)) {
      throw new AppError('An account with this email already exists', 409)
    }

    const passwordHash = await hashPassword(password)
    const db = await getDb()

    return db.transaction(async (tx) => {
      let user
      try {
        user = await tx.orm.public.User.create({
          email,
          password: passwordHash,
          name: name ?? null,
          role,
          isActive: true,
        })
      } catch (error) {
        if (await findByEmail(email)) {
          throw new AppError('An account with this email already exists', 409)
        }
        throw error
      }

      return createSession(user, tx, secrets)
    })
  }

  return {
    register: (payload) => registerWithRole(payload, 'USER'),

    registerAdmin: (payload) => registerWithRole(payload, 'ADMIN'),

    login: (credentials) => loginWithRole(credentials, 'USER'),

    loginAdmin: (credentials) => loginWithRole(credentials, 'ADMIN'),

    async authenticateAccessToken(token) {
      const secrets = getAuthSecrets()
      const { id } = verifyAccessToken(token, secrets.access)
      const db = await getDb()
      const user = await db.orm.public.User.first({ id })

      if (!user || !user.isActive) {
        throw new AppError('Invalid or expired access token', 401)
      }

      return publicUser(user)
    },

    async refreshSession(token) {
      const secrets = getAuthSecrets()
      const { id } = verifyRefreshToken(token, secrets.refresh)
      const tokenHash = hashRefreshToken(token)
      const db = await getDb()

      const result = await db.transaction(async (tx) => {
        const user = await tx.orm.public.User
          .where({ id })
          .forNoKeyUpdate()
          .first()
        if (!user || !user.isActive) {
          return { invalid: true }
        }

        const storedToken = await tx.orm.public.RefreshToken
          .where({ tokenHash })
          .forUpdate()
          .first()

        if (!storedToken || storedToken.userId !== id) {
          return { invalid: true }
        }

        if (storedToken.revokedAt) {
          await tx.orm.public.RefreshToken
            .where({ userId: id, revokedAt: null })
            .update({ revokedAt: new Date() })
          return { invalid: true }
        }

        if (new Date(storedToken.expiresAt).getTime() <= Date.now()) {
          return { invalid: true }
        }

        await tx.orm.public.RefreshToken
          .where({ id: storedToken.id })
          .update({ revokedAt: new Date() })

        return {
          session: await createSession(user, tx, secrets),
        }
      })

      if (result.invalid) throw invalidRefreshToken()
      return result.session
    },

    async logout(token) {
      if (!token) return

      const tokenHash = hashRefreshToken(token)
      const db = await getDb()

      await db.transaction(async (tx) => {
        const storedToken = await tx.orm.public.RefreshToken
          .where({ tokenHash })
          .forUpdate()
          .first()

        if (storedToken && !storedToken.revokedAt) {
          await tx.orm.public.RefreshToken
            .where({ id: storedToken.id })
            .update({ revokedAt: new Date() })
        }
      })
    },

    async changeUserPassword(userId, newPassword) {
      const passwordHash = await hashPassword(newPassword)
      const db = await getDb()

      await db.transaction(async (tx) => {
        const user = await tx.orm.public.User
          .where({ id: userId, role: 'USER' })
          .forNoKeyUpdate()
          .first()

        if (!user) {
          throw new AppError('Employee account not found', 404)
        }

        await tx.orm.public.User
          .where({ id: userId, role: 'USER' })
          .update({ password: passwordHash })
        await tx.orm.public.RefreshToken
          .where({ userId, revokedAt: null })
          .update({ revokedAt: new Date() })
      })
    },

    async acknowledgePasswordResetRequest() {
      return {
        message:
          'If an account exists for this email, reset instructions will be sent when email delivery is configured.',
      }
    },

    async updateProfile(userId, { name, email }) {
      const db = await getDb()

      return db.transaction(async (tx) => {
        const user = await tx.orm.public.User
          .where({ id: userId })
          .forNoKeyUpdate()
          .first()

        if (!user || !user.isActive) {
          throw new AppError('User account not found', 404)
        }

        if (email !== undefined && email !== user.email) {
          const existing = await tx.orm.public.User.where({ email }).first()
          if (existing && existing.id !== userId) {
            throw new AppError('An account with this email already exists', 409)
          }
        }

        const changes = {}
        if (name !== undefined) changes.name = name
        if (email !== undefined) changes.email = email

        await tx.orm.public.User.where({ id: userId }).update(changes)
        const updatedUser = await tx.orm.public.User
          .where({ id: userId })
          .first()
        return publicUser(updatedUser)
      })
    },
  }
}

export { createAuthService }
