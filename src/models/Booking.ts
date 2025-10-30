import mongoose, { Schema, Document, Model } from 'mongoose';
import { BookingStatus } from '../constants/statuses.js';

export interface IBooking extends Document {
  clienteId: mongoose.Types.ObjectId;
  estilistaId: mongoose.Types.ObjectId;
  servicioId: mongoose.Types.ObjectId;
  inicio: Date;
  fin: Date;
  estado: BookingStatus;
  notas?: string;
  precio?: number;
  creadoPor: mongoose.Types.ObjectId;
  actualizadoPor?: mongoose.Types.ObjectId;
}

const BookingSchema = new Schema<IBooking>({
  clienteId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  estilistaId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  servicioId: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
  inicio: { type: Date, required: true, index: true },
  fin: { type: Date, required: true, index: true },
  estado: { type: String, required: true },
  notas: String,
  precio: Number,
  creadoPor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  actualizadoPor: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

// Prevent stylist overlapping appointments
BookingSchema.index({ estilistaId: 1, inicio: 1, fin: 1 });
BookingSchema.index({ clienteId: 1, inicio: 1, fin: 1 });

export const BookingModel: Model<IBooking> = mongoose.model<IBooking>('Booking', BookingSchema);
