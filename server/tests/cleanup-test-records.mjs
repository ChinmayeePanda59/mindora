import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { CheckIn } from '../src/models/CheckIn.js';
import { ActionPlan } from '../src/models/ActionPlan.js';
import { SupportCase } from '../src/models/SupportCase.js';
import { FollowUp } from '../src/models/FollowUp.js';
import { Appointment } from '../src/models/Appointment.js';

async function main() {
  const connected = await connectDB();
  if (!connected) {
    console.log('DB not connected; skipping cleanup.');
    return;
  }

  try {
    const users = await User.find({ email: /@mindora-test\.local$/ })
      .select('_id email role')
      .lean();
    const ids = users.map((u) => u._id);

    if (ids.length > 0) {
      const cases = await SupportCase.find({ studentId: { $in: ids } })
        .select('_id')
        .lean();
      const caseIds = cases.map((c) => c._id);

      await Appointment.deleteMany({ studentId: { $in: ids } });
      await FollowUp.deleteMany({ caseId: { $in: caseIds } });
      await SupportCase.deleteMany({ _id: { $in: caseIds } });
      await ActionPlan.deleteMany({ studentId: { $in: ids } });
      await CheckIn.deleteMany({ studentId: { $in: ids } });
      await User.deleteMany({ _id: { $in: ids } });
    }

    const remainingStaff = await User.find({ role: { $in: ['mentor', 'counsellor'] } })
      .select('role name')
      .lean();
    console.log(
      JSON.stringify({
        cleanedTestUsers: ids.length,
        remainingStaffCount: remainingStaff.length,
        remainingStaffRoles: remainingStaff.map((s) => s.role),
      })
    );
  } finally {
    await disconnectDB();
  }
}

main();
