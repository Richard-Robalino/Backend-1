import { Request, Response, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';
import { UserModel } from '../../models/User.js';
import { comparePassword, hashPassword } from '../../utils/password.js';
import { SessionModel } from '../../models/Session.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/tokens.js';
import { ApiError } from '../../middlewares/errorHandler.js';
import { ROLES } from '../../constants/roles.js';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../../config/env.js';
import crypto from 'crypto';
import { PasswordResetTokenModel } from '../../models/PasswordResetToken.js';
import { sendEmail } from '../../utils/email.js';

const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID);

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_TIME_MIN = 15;

function nowPlusMinutes(min: number) {
  return new Date(Date.now() + min * 60000);
}

export async function registerClient(req: Request, res: Response, next: NextFunction) {
  try {
    const { nombre, apellido, cedula, telefono, genero, email, password } = req.body;
    const exists = await UserModel.exists({ email });
    if (exists) throw new ApiError(StatusCodes.CONFLICT, 'Email ya registrado');
    const cedExists = await UserModel.exists({ cedula });
    if (cedExists) throw new ApiError(StatusCodes.CONFLICT, 'Cédula ya registrada');

    const user = await UserModel.create({
      role: ROLES.CLIENTE,
      nombre, apellido, cedula, telefono, genero, email,
      password: await hashPassword(password),
      provider: 'local'
    });
    res.status(StatusCodes.CREATED).json({ id: user.id, email: user.email });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body;
    const user = await UserModel.findOne({ email });
    if (!user || user.provider !== 'local') throw new ApiError(StatusCodes.UNAUTHORIZED, 'Credenciales inválidas');

    if (user.lockUntil && user.lockUntil > new Date()) {
      throw new ApiError(StatusCodes.LOCKED, 'Cuenta bloqueada temporalmente. Intenta más tarde.');
    }

    const ok = await comparePassword(password, user.password || '');
    if (!ok) {
      user.loginAttempts += 1;
      if (user.loginAttempts >= MAX_LOGIN_ATTEMPTS) {
        user.lockUntil = nowPlusMinutes(LOCK_TIME_MIN);
        user.loginAttempts = 0;
      }
      await user.save();
      throw new ApiError(StatusCodes.UNAUTHORIZED, 'Credenciales inválidas');
    }

    user.loginAttempts = 0;
    user.lockUntil = null;
    user.lastLoginAt = new Date();
    await user.save();

    const session = await SessionModel.create({ userId: user._id });
    const accessToken = signAccessToken(user.id, session.id, user.role);
    const refreshToken = signRefreshToken(user.id, session.id, user.role);

    res
      .status(StatusCodes.OK)
      .json({ accessToken, refreshToken, user: { id: user.id, role: user.role, nombre: user.nombre, apellido: user.apellido, email: user.email } });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const { refreshToken } = req.body;
    const decoded = verifyRefreshToken(refreshToken);
    const session = await SessionModel.findById(decoded.sid);
    if (!session || session.revoked) throw new ApiError(StatusCodes.UNAUTHORIZED, 'Refresh inválido');

    session.lastActivityAt = new Date();
    await session.save();

    const user = await UserModel.findById(decoded.sub);
    if (!user) throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no encontrado');

    const accessToken = signAccessToken(user.id, session.id, user.role);
    const newRefreshToken = signRefreshToken(user.id, session.id, user.role);
    res.status(StatusCodes.OK).json({ accessToken, refreshToken: newRefreshToken });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const sessionId = req.user?.sessionId;
    if (sessionId) {
      await SessionModel.findByIdAndUpdate(sessionId, { revoked: true });
    }
    res.status(StatusCodes.OK).json({ message: 'Sesión cerrada' });
  } catch (err) {
    next(err);
  }
}

export async function googleSignIn(req: Request, res: Response, next: NextFunction) {
  try {
    const { idToken } = req.body;
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.GOOGLE_CLIENT_ID
    });
    const payload = ticket.getPayload();
    if (!payload || !payload.email) throw new ApiError(StatusCodes.UNAUTHORIZED, 'Token de Google inválido');
    const googleId = payload.sub!;
    const email = payload.email.toLowerCase();
    const nombre = payload.given_name ?? 'Cliente';
    const apellido = payload.family_name ?? 'Google';

    let user = await UserModel.findOne({ $or: [ { googleId }, { email } ] });
    if (!user) {
      // Crear solo cliente
      user = await UserModel.create({
        role: ROLES.CLIENTE,
        nombre, apellido,
        cedula: `G-${googleId}`,
        email,
        provider: 'google',
        googleId,
        isActive: true
      });
    } else {
      // Si existe y no es cliente, no permitir crear acceso por Google
      if (user.provider !== 'google' && user.role !== ROLES.CLIENTE) {
        throw new ApiError(StatusCodes.FORBIDDEN, 'El inicio con Google solo está permitido para clientes');
      }
      if (!user.googleId) {
        user.googleId = googleId;
        user.provider = 'google';
        await user.save();
      }
    }

    const session = await SessionModel.create({ userId: user._id });
    const accessToken = signAccessToken(user.id, session.id, user.role);
    const refreshToken = signRefreshToken(user.id, session.id, user.role);

    res.status(StatusCodes.OK).json({ accessToken, refreshToken, user: { id: user.id, role: user.role, nombre: user.nombre, apellido: user.apellido, email: user.email } });
  } catch (err) {
    next(err);
  }
}

// --- Password recovery (OTP) ---
function generateCode(): string {
  // 6 digits
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = req.body;
    const user = await UserModel.findOne({ email });
    if (!user) throw new ApiError(StatusCodes.NOT_FOUND, 'Usuario no encontrado');

    let tokenDoc = await PasswordResetTokenModel.findOne({ userId: user._id });
    const now = new Date();
    if (tokenDoc && tokenDoc.lastSentAt && (now.getTime() - tokenDoc.lastSentAt.getTime()) < 90_000) {
      throw new ApiError(StatusCodes.TOO_MANY_REQUESTS, 'Debes esperar 90 segundos para reenviar el código');
    }
    const code = generateCode();
    const hash = crypto.createHash('sha256').update(code).digest('hex');
    const expiresAt = new Date(Date.now() + 15 * 60_000);

    if (!tokenDoc) {
      tokenDoc = await PasswordResetTokenModel.create({ userId: user._id, tokenHash: hash, expiresAt, lastSentAt: now });
    } else {
      tokenDoc.tokenHash = hash;
      tokenDoc.expiresAt = expiresAt;
      tokenDoc.lastSentAt = now;
      await tokenDoc.save();
    }

    await sendEmail(user.email, 'Código de recuperación', `<p>Tu código es: <b>${code}</b>. Expira en 15 minutos.</p>`);

    res.status(StatusCodes.OK).json({ message: 'Código enviado al correo' });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, code, newPassword } = req.body;
    const user = await UserModel.findOne({ email });
    if (!user) throw new ApiError(StatusCodes.NOT_FOUND, 'Usuario no encontrado');

    const tokenDoc = await PasswordResetTokenModel.findOne({ userId: user._id });
    if (!tokenDoc || tokenDoc.expiresAt < new Date()) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Código expirado. Solicita uno nuevo.');
    }
    const hash = crypto.createHash('sha256').update(code).digest('hex');
    if (hash !== tokenDoc.tokenHash) throw new ApiError(StatusCodes.BAD_REQUEST, 'Código incorrecto');

    user.password = await hashPassword(newPassword);
    await user.save();
    await tokenDoc.deleteOne();

    res.status(StatusCodes.OK).json({ message: 'Contraseña actualizada' });
  } catch (err) {
    next(err);
  }
}
