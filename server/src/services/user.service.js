import AppError from '../exceptions/AppError.js'
import { hashPassword } from '../security/password.js'

function toDbRole(role) {
  if (role === 'admin') return 'ADMIN'
  if (role === 'employee') return 'USER'
  throw new AppError('User role is not supported', 400)
}

function toPublicRole(role) {
  if (role === 'ADMIN') return 'admin'
  if (role === 'USER') return 'employee'
  throw new AppError('User role is not supported', 500)
}

function formatAdminUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: toPublicRole(user.role),
    isActive: user.isActive,
    advancedModeEnabled: user.advancedModeEnabled,
    createdAt: user.createdAt,
  }
}

function createUserService({ getDb }) {
  return {
    async listUsers({ role, isActive } = {}) {
      const db = await getDb()
      let query = db.orm.public.User
      if (role !== undefined) {
        query = query.where({ role: toDbRole(role) })
      }
      if (isActive !== undefined) {
        query = query.where({ isActive })
      }
      const users = await query.orderBy((user) => user.id.asc()).all()
      return users.map(formatAdminUser)
    },

    async createUser({ name, email, password, role, advancedModeEnabled = false }) {
      const db = await getDb()
      const existing = await db.orm.public.User.where({ email }).first()
      if (existing) {
        throw new AppError('An account with this email already exists', 409)
      }

      const passwordHash = await hashPassword(password)
      const user = await db.orm.public.User.create({
        name: name ?? null,
        email,
        password: passwordHash,
        role: toDbRole(role),
        isActive: true,
        advancedModeEnabled: Boolean(advancedModeEnabled),
      })

      return formatAdminUser(user)
    },

    async updateUser({
      userId,
      name,
      email,
      password,
      role,
      isActive,
      advancedModeEnabled,
    }) {
      const db = await getDb()
      const passwordHash = password !== undefined ? await hashPassword(password) : undefined

      return db.transaction(async (tx) => {
        const user = await tx.orm.public.User
          .where({ id: userId })
          .forNoKeyUpdate()
          .first()

        if (!user) {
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
        if (passwordHash !== undefined) changes.password = passwordHash
        if (role !== undefined) changes.role = toDbRole(role)
        if (isActive !== undefined) changes.isActive = isActive
        if (advancedModeEnabled !== undefined) {
          changes.advancedModeEnabled = advancedModeEnabled
        }

        await tx.orm.public.User.where({ id: userId }).update(changes)

        const shouldRevokeTokens =
          isActive === false ||
          passwordHash !== undefined ||
          (changes.role !== undefined && changes.role !== user.role)

        if (shouldRevokeTokens) {
          await tx.orm.public.RefreshToken
            .where({ userId, revokedAt: null })
            .update({ revokedAt: new Date() })
        }

        const updated = await tx.orm.public.User.where({ id: userId }).first()
        return formatAdminUser(updated)
      })
    },

    async deleteUser({ userId, actorUserId }) {
      if (userId === actorUserId) {
        throw new AppError('Cannot delete your own account', 409)
      }

      const db = await getDb()
      await db.transaction(async (tx) => {
        const user = await tx.orm.public.User
          .where({ id: userId })
          .forNoKeyUpdate()
          .first()

        if (!user) {
          throw new AppError('User account not found', 404)
        }

        await tx.orm.public.User
          .where({ id: userId })
          .update({ isActive: false })

        await tx.orm.public.RefreshToken
          .where({ userId, revokedAt: null })
          .update({ revokedAt: new Date() })
      })
    },
  }
}

export { createUserService }
