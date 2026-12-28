import * as authService from '../services/auth.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * Registers a new CMS account and returns its 16-character GUID and tokens.
 */
export async function register(req, res, next) {
  try {
    const result = await authService.registerAccount(req.body);
    return sendSuccess(res, 201, result);
  } catch (err) {
    return next(err);
  }
}

/**
 * Authenticates an account user and issues JWT + refresh token.
 */
export async function login(req, res, next) {
  try {
    const result = await authService.loginUser(req.body);
    return sendSuccess(res, 200, result);
  } catch (err) {
    return next(err);
  }
}

/**
 * Rotates a refresh token for a fresh access/refresh token pair.
 */
export async function refresh(req, res, next) {
  try {
    const result = await authService.rotateRefreshToken(req.body.refreshToken);
    return sendSuccess(res, 200, result);
  } catch (err) {
    return next(err);
  }
}

/**
 * Logs out a user session by revoking refresh and access tokens.
 */
export async function logout(req, res, next) {
  try {
    const result = await authService.logoutUser(req.body.refreshToken, req.auth || null);
    return sendSuccess(res, 200, result);
  } catch (err) {
    return next(err);
  }
}
