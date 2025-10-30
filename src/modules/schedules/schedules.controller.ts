import { Request, Response, NextFunction } from 'express';
import { BusinessHoursModel } from '../../models/BusinessHours.js';
import { StylistScheduleModel } from '../../models/StylistSchedule.js';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../middlewares/errorHandler.js';

export async function upsertBusinessHours(req: Request, res: Response, next: NextFunction) {
  try {
    const doc = await BusinessHoursModel.findOne();
    if (doc) {
      doc.days = req.body.days;
      doc.exceptions = req.body.exceptions ?? [];
      await doc.save();
      return res.json(doc);
    }
    const created = await BusinessHoursModel.create(req.body);
    res.status(StatusCodes.CREATED).json(created);
  } catch (err) { next(err); }
}

export async function getBusinessHours(_req: Request, res: Response, next: NextFunction) {
  try {
    const doc = await BusinessHoursModel.findOne();
    res.json(doc);
  } catch (err) { next(err); }
}

export async function upsertStylistSchedule(req: Request, res: Response, next: NextFunction) {
  try {
    const { stylistId, dayOfWeek, slots, exceptions } = req.body;
    const doc = await StylistScheduleModel.findOneAndUpdate(
      { stylistId, dayOfWeek },
      { $set: { slots, exceptions } },
      { upsert: true, new: true }
    );
    res.json(doc);
  } catch (err) { next(err); }
}

export async function getStylistSchedules(req: Request, res: Response, next: NextFunction) {
  try {
    const stylistId = req.params.stylistId;
    const docs = await StylistScheduleModel.find({ stylistId });
    res.json(docs);
  } catch (err) { next(err); }
}
