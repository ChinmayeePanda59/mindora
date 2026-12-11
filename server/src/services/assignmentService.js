import crypto from 'node:crypto';
import { User } from '../models/User.js';
import { SupportCase } from '../models/SupportCase.js';

export async function generateUniqueCaseCode() {
  const year = new Date().getUTCFullYear();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const candidate = `MND-${year}-${suffix}`;
    const existing = await SupportCase.exists({ caseCode: candidate });
    if (!existing) return candidate;
  }
  return `MND-${year}-${Date.now().toString(36).toUpperCase()}`;
}

/**
 * Finds the active mentor or counsellor with the fewest unresolved cases.
 * Urgent/emergency cases always target 'counsellor'.
 */
export async function findLeastLoadedAssignee(targetRole) {
  const staffMembers = await User.find({
    role: targetRole,
    isActive: true,
  })
    .select('_id name email role department specialization')
    .lean();

  if (staffMembers.length === 0) {
    return null;
  }

  const staffIds = staffMembers.map((u) => u._id);
  const openCounts = await SupportCase.aggregate([
    {
      $match: {
        assignedTo: { $in: staffIds },
        status: { $ne: 'resolved' },
      },
    },
    {
      $group: {
        _id: '$assignedTo',
        activeCount: { $sum: 1 },
      },
    },
  ]);

  const countMap = new Map(
    openCounts.map((row) => [row._id.toString(), row.activeCount])
  );

  let selected = staffMembers[0];
  let minLoad = countMap.get(selected._id.toString()) ?? 0;

  for (const member of staffMembers.slice(1)) {
    const load = countMap.get(member._id.toString()) ?? 0;
    if (load < minLoad) {
      minLoad = load;
      selected = member;
    }
  }

  return selected;
}
