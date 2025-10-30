import { Request, Response, NextFunction } from 'express';
import { UserModel } from '../../models/User.js';
import { ROLES } from '../../constants/roles.js';

export async function listStylists(_req: Request, res: Response, next: NextFunction) {
  try {
    const stylists = await UserModel.find({ role: ROLES.ESTILISTA, isActive: true }).select('-password');
    res.json(stylists);
  } catch (err) { next(err as any); }
}
