import { Request, Response, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';
import { BookingModel } from '../../models/Booking.js';
import { ServiceModel } from '../../models/Service.js';
import { ApiError } from '../../middlewares/errorHandler.js';
import { dayjs } from '../../utils/time.js';
import { BOOKING_STATUS } from '../../constants/statuses.js';
import { computeAvailability } from './availability.service.js';
import { UserModel } from '../../models/User.js';
import { ROLES } from '../../constants/roles.js';
import { sendEmail } from '../../utils/email.js';

function hoursDiff(a: Date, b: Date) {
  return Math.abs((a.getTime() - b.getTime()) / 36e5);
}

export async function getAvailability(req: Request, res: Response, next: NextFunction) {
  try {
    const { date, serviceId, stylistId } = req.query as any;
    const availability = await computeAvailability(date, serviceId, stylistId);
    res.json(availability);
  } catch (err) { next(err); }
}

export async function createBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { servicioId, estilistaId, inicio, notas } = req.body;
    const service = await ServiceModel.findById(servicioId);
    if (!service || !service.activo) throw new ApiError(StatusCodes.BAD_REQUEST, 'Servicio inválido');

    // Cease if client is frozen
    const client = await UserModel.findById(userId);
    if (client?.frozenUntil && client.frozenUntil > new Date()) {
      throw new ApiError(StatusCodes.FORBIDDEN, 'Cuenta temporalmente bloqueada para reservas');
    }

    const start = new Date(inicio);
    const end = new Date(dayjs(start).add(service.duracionMin, 'minute').toISOString());

    // check overlaps: stylist
    const overlapping = await BookingModel.exists({
      estilistaId, inicio: { $lt: end }, fin: { $gt: start },
      estado: { $in: [BOOKING_STATUS.SCHEDULED, BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS, BOOKING_STATUS.PENDING_STYLIST_CONFIRMATION] }
    });
    if (overlapping) throw new ApiError(StatusCodes.CONFLICT, 'Horario no disponible');

    const doubleClient = await BookingModel.exists({
      clienteId: userId, inicio: { $lt: end }, fin: { $gt: start },
      estado: { $in: [BOOKING_STATUS.SCHEDULED, BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS, BOOKING_STATUS.PENDING_STYLIST_CONFIRMATION] }
    });
    if (doubleClient) throw new ApiError(StatusCodes.CONFLICT, 'Ya tienes una cita en ese horario');

    const booking = await BookingModel.create({
      clienteId: userId,
      estilistaId,
      servicioId,
      inicio: start,
      fin: end,
      estado: BOOKING_STATUS.SCHEDULED,
      notas,
      creadoPor: userId
    });

    // Notificar por correo (simple)
    const stylist = await UserModel.findById(estilistaId);
    if (stylist) {
      await sendEmail(stylist.email, 'Nueva reserva', `Tienes una nueva cita el ${start.toLocaleString()}`);
    }

    res.status(StatusCodes.CREATED).json(booking);
  } catch (err) { next(err); }
}

export async function rescheduleBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const id = req.params.id;
    const booking = await BookingModel.findById(id);
    if (!booking) throw new ApiError(StatusCodes.NOT_FOUND, 'No existe');

    const now = new Date();
    const diff = hoursDiff(now, booking.inicio);

    // Regla: cliente no reprograma < 12h; admin/gerente puede
    if (user.role === ROLES.CLIENTE && diff < 12) {
      throw new ApiError(StatusCodes.FORBIDDEN, 'Reprogramación fuera de plazo. Comuníquese con administración.');
    }

    const start = new Date(req.body.inicio);
    const service = await ServiceModel.findById(booking.servicioId);
    const end = new Date(dayjs(start).add(service!.duracionMin, 'minute').toISOString());

    // Validar disponibilidad estilista
    const overlapping = await BookingModel.exists({
      _id: { $ne: booking.id },
      estilistaId: booking.estilistaId,
      inicio: { $lt: end }, fin: { $gt: start },
      estado: { $in: [BOOKING_STATUS.SCHEDULED, BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS, BOOKING_STATUS.PENDING_STYLIST_CONFIRMATION] }
    });
    if (overlapping) throw new ApiError(StatusCodes.CONFLICT, 'Horario no disponible');

    booking.inicio = start;
    booking.fin = end;
    booking.estado = BOOKING_STATUS.PENDING_STYLIST_CONFIRMATION; // si reprograma el cliente se pide confirmación
    booking.actualizadoPor = user.id as any;
    await booking.save();

    res.json(booking);
  } catch (err) { next(err); }
}

export async function cancelBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const id = req.params.id;
    const { motivo } = req.body;
    const booking = await BookingModel.findById(id);
    if (!booking) throw new ApiError(StatusCodes.NOT_FOUND, 'No existe');

    const now = new Date();
    const diff = hoursDiff(now, booking.inicio);

    if (user.role === ROLES.CLIENTE) {
      if (diff < 12) {
        // Política: penalización 24h
        await UserModel.findByIdAndUpdate(user.id, { frozenUntil: new Date(Date.now() + 24*3600*1000) });
        throw new ApiError(StatusCodes.FORBIDDEN, 'Cancelación fuera de plazo. Cuenta congelada 24h.');
      }
      if (booking.clienteId.toString() !== user.id) throw new ApiError(StatusCodes.FORBIDDEN, 'No autorizado');
    }

    booking.estado = BOOKING_STATUS.CANCELLED;
    booking.notas = (booking.notas ?? '') + `\nCANCELADO: ${motivo}`;
    booking.actualizadoPor = user.id as any;
    await booking.save();

    res.json({ message: 'Cita cancelada' });
  } catch (err) { next(err); }
}

export async function stylistConfirm(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const id = req.params.id;
    const booking = await BookingModel.findById(id);
    if (!booking) throw new ApiError(StatusCodes.NOT_FOUND, 'No existe');
    if (user.role !== ROLES.ESTILISTA || booking.estilistaId.toString() !== user.id) {
      throw new ApiError(StatusCodes.FORBIDDEN, 'No autorizado');
    }
    const now = new Date();
    const startPlus10 = new Date(booking.inicio.getTime() + 10*60*1000);
    if (now > startPlus10) {
      // si ya pasó, el estilista puede marcar no-show
      booking.estado = booking.estado === BOOKING_STATUS.CONFIRMED ? BOOKING_STATUS.CONFIRMED : BOOKING_STATUS.NO_SHOW;
    } else {
      booking.estado = BOOKING_STATUS.CONFIRMED;
    }
    booking.actualizadoPor = user.id as any;
    await booking.save();
    res.json(booking);
  } catch (err) { next(err); }
}

export async function stylistComplete(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const id = req.params.id;
    const { precio, notas } = req.body;
    const booking = await BookingModel.findById(id);
    if (!booking) throw new ApiError(StatusCodes.NOT_FOUND, 'No existe');
    if (user.role !== ROLES.ESTILISTA || booking.estilistaId.toString() !== user.id) {
      throw new ApiError(StatusCodes.FORBIDDEN, 'No autorizado');
    }
    booking.estado = BOOKING_STATUS.COMPLETED;
    if (precio !== undefined) booking.precio = Number(precio);
    if (notas) booking.notas = (booking.notas ?? '') + `\nFINALIZADO: ${notas}`;
    booking.actualizadoPor = user.id as any;
    await booking.save();
    res.json(booking);
  } catch (err) { next(err); }
}
