import Joi from 'joi';

export const createBookingSchema = Joi.object({
  servicioId: Joi.string().required(),
  estilistaId: Joi.string().required(),
  inicio: Joi.string().isoDate().required(), // ISO datetime
  notas: Joi.string().max(200).allow('', null)
});

export const rescheduleSchema = Joi.object({
  inicio: Joi.string().isoDate().required()
});

export const cancelSchema = Joi.object({
  motivo: Joi.string().max(100).required()
});

export const availabilityQuerySchema = Joi.object({
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
  serviceId: Joi.string().required(),
  stylistId: Joi.string().optional()
});
