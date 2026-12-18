import Joi from "joi";

export const createRecapSchema = Joi.object({
  tanggal: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required(),
  is_academic_holiday: Joi.boolean().required(),
  cuaca_prediksi: Joi.string().max(100).allow(null, "").optional(),
  is_hujan: Joi.boolean().optional().default(false),
  bmkg_tp_sum_mm: Joi.number().min(0).optional().default(0),
  predicted_grams_raw: Joi.number().min(0).required(),
  predicted_grams_rounded: Joi.number().integer().min(0).required(),
  actual_grams: Joi.number().min(0).allow(null).optional(),
  insight_ai: Joi.object().allow(null).optional(),
  feedback: Joi.string().allow(null, "").optional(),
});

export const updateActualSchema = Joi.object({
  actual_grams: Joi.number().min(0).required(),
  feedback: Joi.string().allow(null, "").optional(),
});
