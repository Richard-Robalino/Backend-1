import { Request, Response, NextFunction } from 'express';
import { BookingModel } from '../../models/Booking.js';
import { RatingModel } from '../../models/Rating.js';
import { PaymentModel } from '../../models/Payment.js';

export async function summaryReports(_req: Request, res: Response, next: NextFunction) {
  try {
    const topServices = await BookingModel.aggregate([
      { $group: { _id: '$servicioId', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    const ratingsByStylist = await RatingModel.aggregate([
      { $group: { _id: '$estilistaId', avg: { $avg: '$estrellas' }, count: { $sum: 1 } } },
      { $sort: { avg: -1 } }
    ]);

    const bookingsByStatus = await BookingModel.aggregate([
      { $group: { _id: '$estado', count: { $sum: 1 } } }
    ]);

    const revenueByMonth = await PaymentModel.aggregate([
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$fecha' } }, total: { $sum: '$monto' } } },
      { $sort: { _id: 1 } }
    ]);

    res.json({ topServices, ratingsByStylist, bookingsByStatus, revenueByMonth });
  } catch (err) { next(err); }
}
