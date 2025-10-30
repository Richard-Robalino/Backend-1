import Joi from 'joi';

export const createRatingSchema = Joi.object({
  bookingId: Joi.string().required(),
  estrellas: Joi.number().integer().min(1).max(5).required(),
  comentario: Joi.string().max(70).allow('', null)
});
