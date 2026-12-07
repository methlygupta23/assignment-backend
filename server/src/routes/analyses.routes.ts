import { Router } from 'express';
import {
  handleCreateAnalysis,
  handleGetAnalysisById,
  handleListAnalyses
} from '../controllers/analyses.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createAnalysisLimiter } from '../middleware/rateLimit';
import {
  createAnalysisSchema,
  getAnalysisSchema,
  listAnalysesSchema
} from '../schemas/analysis.schema';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();
const analysisLimiter = createAnalysisLimiter();

router.use(requireAuth);

router.post(
  '/',
  analysisLimiter,
  validate(createAnalysisSchema),
  asyncHandler(handleCreateAnalysis)
);
router.get('/', validate(listAnalysesSchema), asyncHandler(handleListAnalyses));
router.get('/:id', validate(getAnalysisSchema), asyncHandler(handleGetAnalysisById));

export default router;
