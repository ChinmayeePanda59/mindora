import { getCampusAnalytics } from '../services/analyticsService.js';

export async function getAdminAnalytics(req, res, next) {
  try {
    const months = Number(req.query.months) || 6;
    const analytics = await getCampusAnalytics({ months });
    return res.status(200).json({ analytics });
  } catch (error) {
    return next(error);
  }
}
