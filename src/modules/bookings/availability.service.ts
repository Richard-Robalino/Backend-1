import { StylistScheduleModel } from '../../models/StylistSchedule.js';
import { BookingModel } from '../../models/Booking.js';
import { ServiceModel } from '../../models/Service.js';
import { dayjs } from '../../utils/time.js';
import mongoose from 'mongoose';

export async function computeAvailability(dateISO: string, serviceId: string, stylistId?: string) {
  const date = dayjs(dateISO).startOf('day');
  const service = await ServiceModel.findById(serviceId);
  if (!service) throw new Error('Servicio no existe');
  const duration = service.duracionMin;

  // Build candidate stylists: either specific or all with schedules that day
  const dayOfWeek = date.day(); // 0..6
  const match: any = { dayOfWeek };
  if (stylistId) match.stylistId = new mongoose.Types.ObjectId(stylistId);
  const schedules = await StylistScheduleModel.find(match);

  const availability: Record<string, string[]> = {}; // stylistId -> ['HH:mm']
  for (const sch of schedules) {
    const slots: string[] = [];
    // Determine base time ranges
    for (const range of sch.slots) {
      let cursor = date.hour(int(range.start.split(':')[0])).minute(int(range.start.split(':')[1])).second(0);
      const end = date.hour(int(range.end.split(':')[0])).minute(int(range.end.split(':')[1]));
      while (cursor.add(duration, 'minute').isBefore(end) || cursor.add(duration, 'minute').isSame(end)) {
        slots.push(cursor.format('HH:mm'));
        cursor = cursor.add(15, 'minute'); // 15-min granularity
      }
    }
    // Remove exceptions (closed or blocks)
    const exception = (sch.exceptions ?? []).find(e => e.date === date.format('YYYY-MM-DD'));
    let candidateTimes = slots;
    if (exception) {
      if (exception.closed) candidateTimes = [];
      else if (exception.blocks && exception.blocks.length) {
        candidateTimes = candidateTimes.filter(t => {
          const start = date.hour(int(t.split(':')[0])).minute(int(t.split(':')[1]));
          return !exception.blocks!.some(b => {
            const bStart = date.hour(int(b.start.split(':')[0])).minute(int(b.start.split(':')[1]));
            const bEnd = date.hour(int(b.end.split(':')[0])).minute(int(b.end.split(':')[1]));
            const end = start.add(duration, 'minute');
            return start.isBefore(bEnd) && end.isAfter(bStart);
          });
        });
      }
    }
    // Remove overlaps with existing bookings
    const bookings = await BookingModel.find({
      estilistaId: sch.stylistId,
      inicio: { $gte: date.toDate(), $lt: date.add(1, 'day').toDate() }
    });
    const free = candidateTimes.filter(t => {
      const start = date.hour(int(t.split(':')[0])).minute(int(t.split(':')[1]));
      const end = start.add(duration, 'minute');
      return !bookings.some(b => {
        const bStart = dayjs(b.inicio);
        const bEnd = dayjs(b.fin);
        return start.isBefore(bEnd) && end.isAfter(bStart);
      });
    });
    availability[sch.stylistId.toString()] = free;
  }
  return availability;
}

function int(s: string) { return parseInt(s, 10); }
