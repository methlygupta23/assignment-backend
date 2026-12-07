import bcrypt from 'bcryptjs';
import { getEnv } from '../config/env';
import { connectDb, disconnectDb } from '../config/db';
import { User } from '../models/User';
import { Submission } from '../models/Submission';
import { SubmissionText } from '../models/SubmissionText';
import { countWords, normalizeWhitespace } from '../utils/wordCount';
import { computeSubmissionHash } from '../utils/hash';

const DEMO_EMAIL = 'demo@lexicon.app';
const DEMO_NAME = 'Demo Reviewer';

function buildSeedTexts(): string[] {
  const topics = [
    'urban architecture and public transit',
    'oceanic conservation and coral reefs',
    'software reliability and observability',
    'independent bookshops and print culture',
    'renewable microgrids in rural communities',
    'culinary fermentation and heirloom grains',
    'remote collaboration and deep focus',
    'acoustic design in concert halls',
    'botanical gardens and seed banking',
    'public libraries as civic infrastructure'
  ];

  return topics.map((topic, index) => {
    const base = `Passage ${index + 1} examines ${topic} through careful observation and measured reflection. Across recent decades, practitioners in this field have balanced practical constraints against long-term stewardship. Small decisions made at the local level compound into resilient systems that serve communities over generations. Rather than chasing rapid novelty, effective stewards study historical precedent, measure real outcomes, and share findings openly with peers. Consistent maintenance often matters more than dramatic reinvention, because durable institutions rely on trust, legible standards, and thoughtful iteration. When people invest steady attention into shared spaces and tools, quality improves quietly without fanfare. Evidence gathered from field studies demonstrates that clear feedback loops reduce waste, strengthen accountability, and encourage broader participation from newcomers. Over time, these grounded habits foster a culture of care where craft and utility reinforce each other. Even modest improvements in accessibility and documentation unlock meaningful progress for everyone involved, turning fragile experiments into dependable everyday resources that endure changing conditions.`;
    const words = normalizeWhitespace(base).split(' ');
    const target = words.slice(0, 175);
    while (target.length < 165) {
      target.push('Stewardship', 'endures', 'through', 'craft.');
    }
    return target.slice(0, 175).join(' ');
  });
}

async function runSeed(): Promise<void> {
  const env = getEnv();
  const demoPassword = env.SEED_DEMO_PASSWORD?.trim();
  if (!demoPassword || demoPassword.length < 8) {
    throw new Error(
      'SEED_DEMO_PASSWORD must be set in server/.env (min 8 chars) before running seed'
    );
  }

  await connectDb(env.MONGODB_URI);

  let user = await User.findOne({ email: DEMO_EMAIL });
  if (!user) {
    const passwordHash = await bcrypt.hash(demoPassword, 12);
    user = await User.create({
      name: DEMO_NAME,
      email: DEMO_EMAIL,
      passwordHash
    });
    console.log(`[seed] Created demo user: ${DEMO_EMAIL}`);
  } else {
    console.log(`[seed] Demo user already exists: ${DEMO_EMAIL}`);
  }

  const existingCount = await Submission.countDocuments({ userId: user._id });
  if (existingCount === 0) {
    const texts = buildSeedTexts();
    const contentHash = computeSubmissionHash(user._id.toString(), texts);
    const analysis =
      'Across all ten passages, a unifying theme of patient stewardship and durable craft emerges over fleeting novelty. The tone remains calm, analytical, and civic-minded, emphasizing maintenance, historical literacy, and transparent feedback loops. Whether examining transit, microgrids, libraries, or software systems, the central takeaway is clear: resilient institutions grow from steady local care, legible standards, and accessible shared knowledge that outlasts short-term cycles.';
    const analysisWordCount = countWords(analysis);

    const submission = await Submission.create({
      userId: user._id,
      analysis,
      analysisWordCount,
      model: env.GEMINI_MODEL,
      contentHash
    });

    await SubmissionText.insertMany(
      texts.map((content, idx) => ({
        submissionId: submission._id,
        position: idx + 1,
        content,
        wordCount: countWords(content)
      }))
    );
    console.log(`[seed] Inserted sample submission (${submission._id.toString()})`);
  } else {
    console.log('[seed] Sample submission already exists, skipping.');
  }

  await disconnectDb();
}

runSeed().catch(async (err: unknown) => {
  console.error('[seed] Failed:', err instanceof Error ? err.message : err);
  await disconnectDb();
  process.exit(1);
});
