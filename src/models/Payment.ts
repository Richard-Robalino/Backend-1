import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IPayment extends Document {
  bookingId: mongoose.Types.ObjectId;
  monto: number;
  metodo: 'EFECTIVO'|'TARJETA'|'TRANSFERENCIA'|'OTRO';
  fecha: Date;
}

const PaymentSchema = new Schema<IPayment>({
  bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
  monto: { type: Number, required: true, min: 0 },
  metodo: { type: String, enum: ['EFECTIVO','TARJETA','TRANSFERENCIA','OTRO'], default: 'EFECTIVO' },
  fecha: { type: Date, default: () => new Date() }
}, { timestamps: true });

export const PaymentModel: Model<IPayment> = mongoose.model<IPayment>('Payment', PaymentSchema);
