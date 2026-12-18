import Joi from 'joi'

const email = Joi.string()
  .trim()
  .lowercase()
  .email({ tlds: { allow: false } })
  .max(254)

const password = Joi.string().min(8).max(128)
const role = Joi.string().valid('admin', 'employee')

const userIdParamsSchema = Joi.object({
  userId: Joi.number().integer().positive().max(2147483647).required(),
})

const listUsersQuerySchema = Joi.object({
  role,
  isActive: Joi.boolean(),
})

const createUserSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100).allow(null),
  email: email.required(),
  password: password.required(),
  role: role.required(),
  advancedModeEnabled: Joi.boolean().default(false),
}).required()

const updateUserSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100).allow(null),
  email,
  password,
  role,
  isActive: Joi.boolean(),
  advancedModeEnabled: Joi.boolean(),
})
  .min(1)
  .required()

export {
  userIdParamsSchema,
  listUsersQuerySchema,
  createUserSchema,
  updateUserSchema,
}
