import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, USER_ROLES } from '../models/User.js';
import { AppError } from '../middleware/errorMiddleware.js';

function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

function verifyRoleRegistrationAccess(role, inviteCode = '') {
  if (role === 'student') return;

  if (role === 'admin') {
    const mustCheck = !env.allowOpenRoleRegistration || Boolean(env.adminInviteCode);
    if (mustCheck) {
      if (!env.adminInviteCode || inviteCode.trim() !== env.adminInviteCode) {
        throw new AppError(
          'Valid admin invite code is required to register an Admin account.',
          403,
          'INVITE_CODE_REQUIRED'
        );
      }
    }
    return;
  }

  if (role === 'mentor' || role === 'counsellor') {
    const mustCheck = !env.allowOpenRoleRegistration || Boolean(env.staffInviteCode);
    if (mustCheck) {
      if (!env.staffInviteCode || inviteCode.trim() !== env.staffInviteCode) {
        throw new AppError(
          `Valid staff invite code is required to register a ${role} account.`,
          403,
          'INVITE_CODE_REQUIRED'
        );
      }
    }
  }
}

export async function register(req, res, next) {
  try {
    const {
      name,
      email,
      password,
      role = 'student',
      department = '',
      yearOfStudy = '',
      specialization = '',
      inviteCode = '',
    } = req.body;

    if (!name || !email || !password) {
      throw new AppError('Name, email, and password are required.', 400, 'MISSING_FIELDS');
    }

    if (typeof password !== 'string' || password.length < 8) {
      throw new AppError(
        'Password must be at least 8 characters long.',
        400,
        'WEAK_PASSWORD'
      );
    }

    if (!USER_ROLES.includes(role)) {
      throw new AppError(
        `Invalid role. Allowed roles: ${USER_ROLES.join(', ')}.`,
        400,
        'INVALID_ROLE'
      );
    }

    verifyRoleRegistrationAccess(role, inviteCode);

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      throw new AppError(
        'An account with this email already exists.',
        409,
        'EMAIL_IN_USE'
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role,
      department: String(department || '').trim(),
      yearOfStudy: role === 'student' ? String(yearOfStudy || '').trim() : '',
      specialization:
        role === 'mentor' || role === 'counsellor'
          ? String(specialization || '').trim()
          : '',
      lastLoginAt: new Date(),
    });

    const token = signToken(user);

    return res.status(201).json({
      message: 'Account registered successfully.',
      token,
      user: user.toSafeJSON(),
    });
  } catch (error) {
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      throw new AppError('Email and password are required.', 400, 'MISSING_CREDENTIALS');
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

    if (!user) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw new AppError(
        'This account has been deactivated. Contact your campus administrator.',
        403,
        'ACCOUNT_INACTIVE'
      );
    }

    const isMatch = await bcrypt.compare(String(password), user.passwordHash);
    if (!isMatch) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user);

    return res.status(200).json({
      message: 'Signed in successfully.',
      token,
      user: user.toSafeJSON(),
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMe(req, res) {
  return res.status(200).json({
    user: req.user,
  });
}
