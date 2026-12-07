import mongoose, { Schema, type Model } from 'mongoose';

export interface ISubmissionText {
  _id: mongoose.Types.ObjectId;
  submissionId: mongoose.Types.ObjectId;
  position: number;
  content: string;
  wordCount: number;
}

const submissionTextSchema = new Schema<ISubmissionText>(
  {
    submissionId: {
      type: Schema.Types.ObjectId,
      ref: 'Submission',
      required: [true, 'submissionId is required'],
      index: true
    },
    position: {
      type: Number,
      required: [true, 'position is required'],
      min: [1, 'position must be between 1 and 10'],
      max: [10, 'position must be between 1 and 10'],
      validate: {
        validator: Number.isInteger,
        message: 'position must be an integer'
      }
    },
    content: {
      type: String,
      required: [true, 'content is required']
    },
    wordCount: {
      type: Number,
      required: [true, 'wordCount is required'],
      min: [150, 'wordCount must be at least 150'],
      max: [250, 'wordCount cannot exceed 250'],
      validate: {
        validator: Number.isInteger,
        message: 'wordCount must be an integer'
      }
    }
  },
  {
    collection: 'submission_texts'
  }
);

submissionTextSchema.index({ submissionId: 1, position: 1 }, { unique: true });

export const SubmissionText: Model<ISubmissionText> =
  mongoose.models.SubmissionText ??
  mongoose.model<ISubmissionText>('SubmissionText', submissionTextSchema);
