import Joi from 'joi'

const email = Joi.string()
  .trim()
  .lowercase()
  .email({ tlds: { allow: false } })
  .max(254)

const password = Joi.string().min(8).max(128)

const registerSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100).allow(null),
  email: email.required(),
  password: password.required(),
})

const loginSchema = Joi.object({
  email: email.required(),
  password: password.required(),
})

const forgotPasswordSchema = Joi.object({
  email: email.required(),
})

const changeUserPasswordSchema = Joi.object({
  userId: Joi.number().integer().positive().required(),
  newPassword: password.required(),
})

const updateProfileSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100).allow(null),
  email,
})
  .min(1)
  .required()

export {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  changeUserPasswordSchema,
  updateProfileSchema,
}
