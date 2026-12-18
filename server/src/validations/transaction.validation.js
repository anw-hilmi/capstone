import Joi from 'joi'

const money = Joi.number().min(0).max(9999999999.99).precision(2)

const createTransactionSchema = Joi.object({
  items: Joi.array()
    .items(
      Joi.object({
        productId: Joi.number().integer().positive().max(2147483647).required(),
        quantity: Joi.number().integer().positive().max(2147483647).required(),
      }).required(),
    )
    .min(1)
    .max(100)
    .unique('productId')
    .required(),
  amountPaid: money.required(),
  paymentMethod: Joi.string().valid('CASH', 'CASHLESS').required(),
})

const transactionIdParamsSchema = Joi.object({
  transactionId: Joi.number().integer().positive().max(2147483647).required(),
})

const createTransactionRecapSchema = Joi.object({
  actualMoneyInCash: money.required(),
  actualMoneyInCashless: money.required(),
  totalSales: money.required(),
  recordedCashPayment: money.required(),
  recordedCashlessPayment: money.required(),
  totalCincauSold: Joi.number().min(0).max(9999999999.999).precision(3).required(),
  note: Joi.string().trim().max(500).allow(null),
})

const listTransactionsQuerySchema = Joi.object({
  userId: Joi.number().integer().positive().max(2147483647),
  paymentMethod: Joi.string().valid('CASH', 'CASHLESS'),
  startDate: Joi.string().isoDate(),
  endDate: Joi.string().isoDate(),
  limit: Joi.number().integer().min(1).max(200).default(50),
})

const listRecapsQuerySchema = Joi.object({
  userId: Joi.number().integer().positive().max(2147483647),
  startDate: Joi.string().isoDate(),
  endDate: Joi.string().isoDate(),
  limit: Joi.number().integer().min(1).max(200).default(50),
})

export {
  createTransactionSchema,
  transactionIdParamsSchema,
  createTransactionRecapSchema,
  listTransactionsQuerySchema,
  listRecapsQuerySchema,
}
