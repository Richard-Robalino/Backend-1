import Joi from 'joi';

export const businessHoursSchema = Joi.object({
  days: Joi.array().items(Joi.object({
    dayOfWeek: Joi.number().integer().min(0).max(6).required(),
    open: Joi.string().pattern(/^\d{2}:\d{2}$/).required(),
    close: Joi.string().pattern(/^\d{2}:\d{2}$/).required()
  })).min(1).required(),
  exceptions: Joi.array().items(Joi.object({
    date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
    closed: Joi.boolean(),
    open: Joi.string().pattern(/^\d{2}:\d{2}$/),
    close: Joi.string().pattern(/^\d{2}:\d{2}$/)
  })).default([])
});

export const stylistScheduleSchema = Joi.object({
  stylistId: Joi.string().required(),
  dayOfWeek: Joi.number().integer().min(0).max(6).required(),
  slots: Joi.array().items(Joi.object({
    start: Joi.string().pattern(/^\d{2}:\d{2}$/).required(),
    end: Joi.string().pattern(/^\d{2}:\d{2}$/).required()
  })).min(1).required(),
  exceptions: Joi.array().items(Joi.object({
    date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
    closed: Joi.boolean(),
    blocks: Joi.array().items(Joi.object({
      start: Joi.string().pattern(/^\d{2}:\d{2}$/).required(),
      end: Joi.string().pattern(/^\d{2}:\d{2}$/).required()
    }))
  })).default([])
});
