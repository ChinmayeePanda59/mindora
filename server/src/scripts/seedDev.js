/**
 * Development-only seed script for MINDORA.
 * - Refuses to run in production (NODE_ENV === 'production').
 * - Non-destructive: inserts clearly fictional demo accounts only if absent.
 */
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';

const DEMO_PASSWORD = 'MindoraDemoUser123!';

const DEMO_USERS = [
  {
    name: 'Demo Student (Fictional)',
    email: 'student.demo@mindora.local',
    role: 'student',
    department: 'Computer Science',
    yearOfStudy: '2nd Year',
  },
  {
    name: 'Prof. Demo Mentor (Fictional)',
    email: 'mentor.demo@mindora.local',
    role: 'mentor',
    department: 'Computer Science',
    specialization: 'Academic Mentoring',
  },
  {
    name: 'Dr. Demo Counsellor (Fictional)',
    email: 'counsellor.demo@mindora.local',
    role: 'counsellor',
    department: 'Student Wellbeing Center',
    specialization: 'Campus Counselling',
  },
  {
    name: 'Demo Campus Admin (Fictional)',
    email: 'admin.demo@mindora.local',
    role: 'admin',
    department: 'Student Affairs',
  },
];

async function runSeed() {
  if (env.isProduction) {
    console.error('[MINDORA SEED] Aborted: seedDev.js cannot run when NODE_ENV=production.');
    process.exit(1);
  }

  const connected = await connectDB();
  if (!connected) {
    console.error('[MINDORA SEED] Could not connect to MongoDB. Configure MONGO_URI in server/.env.');
    process.exit(1);
  }

  try {
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
    let createdCount = 0;

    for (const demo of DEMO_USERS) {
      const existing = await User.findOne({ email: demo.email }).lean();
      if (!existing) {
        await User.create({ ...demo, passwordHash });
        createdCount += 1;
        console.log(`[MINDORA SEED] Created fictional ${demo.role}: ${demo.email}`);
      } else {
        console.log(`[MINDORA SEED] Skipped existing ${demo.role}: ${demo.email}`);
      }
    }

    console.log(
      `\n[MINDORA SEED] Done (${createdCount} created). Dev demo password: ${DEMO_PASSWORD}`
    );
  } finally {
    await disconnectDB();
  }
}

runSeed();
