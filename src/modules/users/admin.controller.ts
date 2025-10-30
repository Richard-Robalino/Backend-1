import { Request, Response, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';
import { UserModel } from '../../models/User.js';
import { hashPassword } from '../../utils/password.js';
import { ApiError } from '../../middlewares/errorHandler.js';

export async function createUser(req: Request, res: Response, next: NextFunction) {
  try {
    const { role, nombre, apellido, cedula, telefono, genero, email, password } = req.body;
    const exists = await UserModel.exists({ email });
    if (exists) throw new ApiError(StatusCodes.CONFLICT, 'Email ya registrado');
    const cedExists = await UserModel.exists({ cedula });
    if (cedExists) throw new ApiError(StatusCodes.CONFLICT, 'Cédula ya registrada');
    const user = await UserModel.create({
      role, nombre, apellido, cedula, telefono, genero, email,
      password: await hashPassword(password),
      provider: 'local'
    });
    res.status(StatusCodes.CREATED).json({ id: user.id });
  } catch (err) { next(err); }
}

export async function listUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 20);
    const users = await UserModel.find().skip((page-1)*limit).limit(limit).select('-password');
    const total = await UserModel.countDocuments();
    res.json({ data: users, meta: { page, limit, total } });
  } catch (err) { next(err); }
}

export async function getUser(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await UserModel.findById(req.params.id).select('-password');
    if (!user) throw new ApiError(StatusCodes.NOT_FOUND, 'No existe');
    res.json(user);
  } catch (err) { next(err); }
}

export async function updateUser(req: Request, res: Response, next: NextFunction) {
  try {
    const updates = req.body;
    const user = await UserModel.findByIdAndUpdate(req.params.id, updates, { new: true }).select('-password');
    if (!user) throw new ApiError(StatusCodes.NOT_FOUND, 'No existe');
    res.json(user);
  } catch (err) { next(err); }
}

export async function deleteUser(req: Request, res: Response, next: NextFunction) {
  try {
    // Regla: no eliminar si tiene citas pendientes
    // (se valida en Booking antes de borrar; aquí simplificamos y desactivamos)
    const user = await UserModel.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
    if (!user) throw new ApiError(StatusCodes.NOT_FOUND, 'No existe');
    res.json({ message: 'Usuario desactivado' });
  } catch (err) { next(err); }
}

export async function updateOwnProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { telefono, genero, password } = req.body;
    const updates: any = { telefono, genero };
    if (password) {
      updates.password = await hashPassword(password);
    }
    const user = await UserModel.findByIdAndUpdate(userId, updates, { new: true }).select('-password');
    res.json(user);
  } catch (err) { next(err); }
}

export async function getOwnProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const user = await UserModel.findById(userId).select('-password');
    res.json(user);
  } catch (err) { next(err); }
}
