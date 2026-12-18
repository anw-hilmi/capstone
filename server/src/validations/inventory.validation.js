import Joi from "joi";

const idParams = (name) =>
  Joi.object({
    [name]: Joi.number().integer().positive().max(2147483647).required(),
  });

const recipeSchema = Joi.object({
  inventoryItemId: Joi.number().integer().positive().max(2147483647).required(),
  quantity: Joi.number().positive().max(9999999999.999).precision(3).required(),
}).required();

const isoDate = Joi.string()
  .isoDate()
  .strict()
  .custom((value, helpers) => {
    const [year, month, day] = value.slice(0, 10).split("-").map(Number);
    const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const daysInMonth = [
      31,
      leapYear ? 29 : 28,
      31,
      30,
      31,
      30,
      31,
      31,
      30,
      31,
      30,
      31,
    ][month - 1];

    if (!daysInMonth || day < 1 || day > daysInMonth) {
      return helpers.error("string.isoDate");
    }

    return value;
  }, "valid ISO calendar date");

const productFields = {
  name: Joi.string().trim().min(1).max(100),
  size: Joi.string().valid("SMALL", "MEDIUM", "LARGE").allow(null),
  price: Joi.number().min(0).max(9999999999.99).precision(2),
  isActive: Joi.boolean(),
  recipes: Joi.array()
    .items(recipeSchema)
    .min(1)
    .max(100)
    .unique("inventoryItemId"),
};

const createProductSchema = Joi.object({
  name: productFields.name.required(),
  size: productFields.size,
  price: productFields.price.required(),
  recipes: productFields.recipes.required(),
}).required();

const updateProductSchema = Joi.object(productFields).min(1).required();

const createInventoryItemSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100).required(),
  unit: Joi.string().trim().min(1).max(30).required(),
  shelfLifeDays: Joi.number().integer().min(1).max(36500).allow(null),
}).required();

const updateInventoryItemSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100),
  unit: Joi.string().trim().min(1).max(30),
  shelfLifeDays: Joi.number().integer().min(1).max(36500).allow(null),
})
  .min(1)
  .required();

const restockSchema = Joi.object({
  quantity: Joi.number().positive().max(9999999999.999).precision(3).required(),
  receivedAt: isoDate,
  expiresAt: isoDate.allow(null),
  notes: Joi.string().trim().max(500).allow(null),
}).required();

const listMovementsSchema = Joi.object({
  inventoryItemId: Joi.number().integer().positive().max(2147483647),
  type: Joi.string().valid("RESTOCK", "SALE", "ADJUSTMENT", "WASTE"),
  limit: Joi.number().integer().min(1).max(200).default(50),
});

const editBatchSchema = Joi.object({
  quantityRemaining: Joi.number().integer().min(1),
  expiresAt: Joi.date().allow(null),
  notes: Joi.string().trim().max(500).allow(null),
}).min(1);

const discardBatchSchema = Joi.object({
  quantity: Joi.number().positive().max(9999999999.999).precision(3).required(),
  notes: Joi.string().trim().max(500).allow(null),
}).required();

const listWasteSchema = Joi.object({
  inventoryItemId: Joi.number().integer().positive().max(2147483647),
  includeRestored: Joi.boolean().default(false),
  limit: Joi.number().integer().min(1).max(200).default(50),
});

const restoreWasteSchema = Joi.object({
  notes: Joi.string().trim().max(500).allow(null),
}).default({});

export {
  createInventoryItemSchema,
  createProductSchema,
  discardBatchSchema,
  idParams,
  listMovementsSchema,
  listWasteSchema,
  restockSchema,
  editBatchSchema,
  restoreWasteSchema,
  updateInventoryItemSchema,
  updateProductSchema,
};
