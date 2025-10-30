import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IService extends Document {
  nombre: string;
  codigo: string;
  descripcion?: string;
  precio: number;
  duracionMin: number;
  activo: boolean;
}

const ServiceSchema = new Schema<IService>({
  nombre: { type: String, required: true },
  codigo: { type: String, required: true, unique: true },
  descripcion: String,
  precio: { type: Number, required: true, min: 0 },
  duracionMin: { type: Number, required: true, min: 5 },
  activo: { type: Boolean, default: true }
}, { timestamps: true });

export const ServiceModel: Model<IService> = mongoose.model<IService>('Service', ServiceSchema);
