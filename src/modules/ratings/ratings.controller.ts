import { Request, Response, NextFunction } from 'express';
import { ApiError } from '../../middlewares/errorHandler.js';
import { BookingModel } from '../../models/Booking.js';
import { RatingModel } from '../../models/Rating.js';
import { StatusCodes } from 'http-status-codes';
import { hasProfanity } from '../../utils/profanity.js';
import { BOOKING_STATUS } from '../../constants/statuses.js';

export async function createRating(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { bookingId, estrellas, comentario } = req.body;
    const booking = await BookingModel.findById(bookingId);
    if (!booking) throw new ApiError(StatusCodes.NOT_FOUND, 'Reserva no existe');
    if (booking.clienteId.toString() !== userId) throw new ApiError(StatusCodes.FORBIDDEN, 'No autorizado');
    if (booking.estado !== BOOKING_STATUS.COMPLETED) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Solo puedes calificar reservas finalizadas');
    }
    const exists = await RatingModel.exists({ bookingId });
    if (exists) throw new ApiError(StatusCodes.CONFLICT, 'Ya calificaste esta reserva');

    if (comentario && hasProfanity(comentario)) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'El comentario contiene lenguaje no permitido');
    }

    const rating = await RatingModel.create({
      bookingId, clienteId: booking.clienteId, estilistaId: booking.estilistaId, estrellas, comentario
    });
    res.status(StatusCodes.CREATED).json(rating);
  } catch (err) { next(err); }
}
